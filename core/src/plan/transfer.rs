//! Assemble a board transfer or a draft in memory. The original Markdown blocks move once.
//! Links preserve file order when a cut is restored between surviving entries.
use super::*;
use std::collections::BTreeSet;
use std::ops::Bound::{Excluded, Unbounded};

struct Entry {
    block: Option<Block>,
    file: usize,
    previous: Option<usize>,
    next: Option<usize>,
}

struct FileOrder {
    doc: Doc,
    first: Option<usize>,
    last: Option<usize>,
    // Original positions supplied by Undo, restricted to entries still in this file.
    positions: BTreeMap<usize, usize>,
}

pub(super) struct Transfer {
    files: Vec<FileOrder>,
    names: BTreeMap<String, usize>,
    entries: Vec<Entry>,
    keys: BTreeMap<String, usize>,
    order: BTreeMap<String, usize>,
    changed: BTreeSet<String>,
}

impl Transfer {
    pub(super) fn new(docs: Vec<Doc>, order: &[String]) -> Self {
        let mut transfer = Self {
            files: vec![],
            names: BTreeMap::new(),
            entries: vec![],
            keys: BTreeMap::new(),
            order: order.iter().cloned().zip(0..).collect(),
            changed: BTreeSet::new(),
        };
        for mut doc in docs {
            let blocks = std::mem::take(&mut doc.blocks);
            let index = transfer.add_file(doc);
            for block in blocks {
                transfer.insert(index, block, None);
            }
        }
        transfer
    }

    fn add_file(&mut self, doc: Doc) -> usize {
        let index = self.files.len();
        self.names.insert(doc.file.clone(), index);
        self.files.push(FileOrder {
            doc,
            first: None,
            last: None,
            positions: BTreeMap::new(),
        });
        index
    }

    fn insert(&mut self, file: usize, block: Block, next: Option<usize>) {
        let sheet = &mut self.files[file];
        let index = self.entries.len();
        let previous = match next {
            Some(i) => self.entries[i].previous,
            None => sheet.last,
        };
        if let Some(i) = previous {
            self.entries[i].next = Some(index);
        } else {
            sheet.first = Some(index);
        }
        if let Some(i) = next {
            self.entries[i].previous = Some(index);
        } else {
            sheet.last = Some(index);
        }
        if let Some(pos) = self.order.get(&block.element.key) {
            sheet.positions.insert(*pos, index);
        }
        self.keys.insert(block.element.key.clone(), index);
        self.entries.push(Entry {
            file,
            previous,
            next,
            block: Some(block),
        });
    }

    fn remove(&mut self, key: &str) -> Result<(), Error> {
        let index = self.keys.remove(key).ok_or_else(|| missing(key))?;
        let Entry {
            file,
            previous,
            next,
            ..
        } = self.entries[index];
        let sheet = &mut self.files[file];
        self.changed.insert(sheet.doc.file.clone());
        self.entries[index].block.take();
        if let Some(pos) = self.order.get(key) {
            sheet.positions.remove(pos);
        }
        if let Some(i) = previous {
            self.entries[i].next = next;
        } else {
            sheet.first = next;
        }
        if let Some(i) = next {
            self.entries[i].previous = previous;
        } else {
            sheet.last = previous;
        }
        Ok(())
    }

    fn element(&self, key: &str) -> Option<&PlanElement> {
        self.entries[*self.keys.get(key)?]
            .block
            .as_ref()
            .map(|block| &block.element)
    }

    pub(super) fn apply(&mut self, plan: &Plan, edit: &PlanEdit) -> Result<ProjectRecord, Error> {
        match edit {
            PlanEdit::Remove { at } if at != "purpose" => {
                let row = Plan::edit_line_with_previous("you", edit, None, self.element(at))?;
                self.remove(at)?;
                Ok(row)
            }
            PlanEdit::Write { element, after }
                if element.body != ElementBody::Purpose
                    && !self.keys.contains_key(&element.key) =>
            {
                let row = Plan::edit_line_with_previous("you", edit, None, None)?;
                self.write(plan, edit, element, after.as_deref())?;
                Ok(row)
            }
            _ => Err(invalid(
                "A board transfer can only add or remove its own plan entries.",
            )),
        }
    }

    pub(super) fn write(
        &mut self,
        plan: &Plan,
        edit: &PlanEdit,
        element: &PlanElement,
        after: Option<&str>,
    ) -> Result<&Block, Error> {
        let (mut name, title) = files::location(element)?;
        let mut original_next = None;
        if let Some(index) = self.keys.get(&element.key) {
            let old = &self.entries[*index];
            let block = old.block.as_ref().expect("indexed entry");
            if files::location(&block.element)?.0 == name {
                name = self.files[old.file].doc.file.clone();
                original_next = old.next;
            }
        }
        let mut raw = plan.validated_raw(&name, element, edit, |key| self.element(key))?;
        if self.keys.contains_key(&element.key) {
            self.remove(&element.key)?;
        }
        let file = if let Some(file) = self.names.get(&name) {
            *file
        } else {
            let head = if name == "purpose.md" || name.starts_with("packages/") {
                String::new()
            } else {
                format!("# {title}\n\n")
            };
            self.add_file(Doc {
                file: name.clone(),
                head,
                blocks: vec![],
            })
        };
        let sheet = &self.files[file];
        let next = if let Some(anchor) = after {
            let index = self
                .keys
                .get(anchor)
                .filter(|i| self.entries[**i].file == file)
                .ok_or_else(|| {
                    invalid(format!("{anchor} is not a preceding element in {name}."))
                })?;
            self.entries[*index].next
        } else {
            self.order
                .get(&element.key)
                .and_then(|rank| {
                    sheet
                        .positions
                        .range((Excluded(rank), Unbounded))
                        .next()
                        .map(|(_, i)| *i)
                })
                .or(original_next)
        };
        let previous = match next {
            Some(i) => self.entries[i].previous,
            None => sheet.last,
        };
        if let Some(block) = previous.and_then(|i| self.entries[i].block.as_mut())
            && !block.raw.ends_with("\n\n")
        {
            block.raw.push('\n');
        }
        if next.is_some() {
            raw.push('\n');
        }
        self.insert(
            file,
            Block {
                element: element.clone(),
                raw,
            },
            next,
        );
        self.changed.insert(name);
        Ok(self
            .entries
            .last()
            .and_then(|e| e.block.as_ref())
            .expect("inserted plan entry"))
    }

    pub(super) fn finish(mut self) -> (Vec<Doc>, BTreeSet<String>) {
        let mut docs = Vec::with_capacity(self.files.len());
        for mut sheet in self.files {
            let mut next = sheet.first;
            while let Some(i) = next {
                let entry = &mut self.entries[i];
                sheet
                    .doc
                    .blocks
                    .push(entry.block.take().expect("linked plan entry"));
                next = entry.next;
            }
            docs.push(sheet.doc);
        }
        (docs, self.changed)
    }
}
