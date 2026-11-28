//! “Three stages”. Go back restores the single line the person edited,
//! with its original spelling and agreement, without reverting other lines.
use super::*;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
struct Saved {
    id: ProposalId,
    previous: Option<(PlanElement, String)>,
    previous_seal: Option<String>,
    written: String,
    written_seal: Option<String>,
}

impl Plan {
    fn vision_path(&self, key: &str, rev: Option<Rev>) -> Result<PathBuf, Error> {
        let root = self.draft_root.as_ref().ok_or_else(conflict)?;
        let digest = agreement::digest(key.as_bytes());
        let name = rev.map_or("current".to_owned(), |r| r.get().to_string());
        files::path(root, &format!("{DIR}/vision-history/{digest}/{name}"))
    }

    pub(super) fn remember_vision(
        &self,
        key: &str,
        docs: &[Doc],
        writes: &[files::Replacement],
    ) -> Result<Option<files::Replacement>, Error> {
        if self.draft_root.is_none() {
            return Ok(None);
        }
        let Some(block) = docs
            .iter()
            .flat_map(|d| &d.blocks)
            .find(|b| b.element.key == key)
        else {
            return Err(conflict());
        };
        let path = self.vision_path(key, None)?;
        let previous = self
            .blocks()
            .find(|b| b.element.key == key)
            .map(|b| (b.element.clone(), b.raw.clone()));
        let mut seals = self.seals.clone();
        if let Some(raw) = writes
            .iter()
            .find(|w| w.path.ends_with("agreements.json"))
            .and_then(|w| w.after.as_ref())
        {
            seals = serde_json::from_str(raw).map_err(files::read_err)?;
        }
        let entry = Saved {
            id: ProposalId::mint(),
            previous,
            previous_seal: self.seals.get(key).cloned(),
            written: block.raw.clone(),
            written_seal: seals.get(key).cloned(),
        };
        Ok(Some(files::Replacement {
            before: files::optional(&path)?,
            path,
            after: Some(serde_json::to_string(&entry).map_err(files::write_err)?),
        }))
    }

    pub(super) fn bind_vision_revision(&self, key: &str) -> Result<(), Error> {
        let saved: Saved = serde_json::from_slice(
            &fs::read(self.vision_path(key, None)?).map_err(files::read_err)?,
        )
        .map_err(files::read_err)?;
        files::atomic(
            &self.vision_path(key, Some(self.rev))?,
            saved.id.uuid().to_string().as_bytes(),
        )
    }

    pub(super) fn restore_vision(&self, args: &RestoreLine) -> Result<(), Error> {
        let key = &args.at;
        let path = self.vision_path(key, None)?;
        let raw = files::optional(&path)?.ok_or_else(conflict)?;
        let saved: Saved = serde_json::from_str(&raw).map_err(files::read_err)?;
        let revision = self.vision_path(key, Some(args.change_rev))?;
        let id = saved.id.uuid().to_string();
        let block = self
            .blocks()
            .find(|b| &b.element.key == key)
            .ok_or_else(conflict)?;
        if files::optional(&revision)?.as_ref() != Some(&id)
            || block.raw != saved.written
            || self.seals.get(key) != saved.written_seal.as_ref()
            || self.hashes.get(key) != saved.written_seal.as_ref()
        {
            return Err(conflict());
        }
        let edit = saved.previous.as_ref().map_or_else(
            || PlanEdit::Remove { at: key.clone() },
            |(element, _)| PlanEdit::Write {
                element: element.clone(),
                after: None,
            },
        );
        let (mut docs, _) = self.prepare(&edit)?;
        if let Some((_, raw)) = saved.previous
            && let Some(prior) = docs
                .iter_mut()
                .flat_map(|d| &mut d.blocks)
                .find(|b| &b.element.key == key)
        {
            prior.raw = raw;
        }
        let mut writes = self.replacements(&docs)?;
        let mut seals = self.seals.clone();
        match saved.previous_seal {
            Some(s) => {
                seals.insert(key.clone(), s);
            }
            None => {
                seals.remove(key);
            }
        }
        writes.push(self.seal_file(&seals)?);
        writes.push(files::Replacement {
            path,
            before: Some(raw),
            after: None,
        });
        writes.push(files::Replacement {
            path: revision,
            before: Some(id),
            after: None,
        });
        self.record_changes(
            writes,
            vec![self.edit_line("you", &edit, Some("restored"))?],
        )
    }
}
