//! “Document”: the plan read from the first part to the last, in one order that every window and device reads
//! alike. Nobody keeps this order: it follows the plan's files, the part's canvas and the project record.
//!
//! What belongs to the whole project comes first, then each part in the order `parts.md` lists them. Inside each,
//! the sections stand in the order of `DocumentSection`. Entries kept in a shared plan file read in that file's
//! order; packages and pins, which have no shared file, read in the order they were added, and one the person put
//! after another (or at the top, after its part) stands there. What it looks like follows the part's canvas: its
//! groups in their order, in each group its boards in the canvas's order, on each board its entries in plan order
//! and the pins docked under it. A place on a canvas reorders nothing: the window lays out the boards nobody moved.
use super::board::Canvases;
use super::*;
use std::collections::{BTreeSet, HashMap};

impl Plan {
    /// The plan in reading order, given the canvases the page carries.
    pub(crate) fn as_document(&self, canvases: &[PartCanvas]) -> Vec<DocumentPart> {
        let within = Canvases::of(&self.docs);
        let elements: Vec<&PlanElement> = self.blocks().map(|b| &b.element).collect();
        // Index 0 is the whole project; each part follows at the place `parts.md` gives it.
        let mut parts: Vec<Option<&str>> = vec![None];
        parts.extend(
            elements
                .iter()
                .filter(|e| e.body == ElementBody::Part)
                .map(|e| Some(e.key.as_str())),
        );
        let index: HashMap<&str, usize> = parts
            .iter()
            .enumerate()
            .filter_map(|(i, p)| Some(((*p)?, i)))
            .collect();
        let part_of = |key: &str| -> usize {
            index
                .get(key)
                .or_else(|| within.part_of(key).and_then(|p| index.get(p.as_str())))
                .copied()
                .unwrap_or(0)
        };
        let sections = DocumentSection::ALL.len();
        let mut out: Vec<Vec<Vec<DocumentEntry>>> = vec![vec![vec![]; sections]; parts.len()];
        let mut listed: BTreeSet<&str> = BTreeSet::new();
        let push = |out: &mut Vec<Vec<Vec<DocumentEntry>>>,
                    part: usize,
                    key: &str,
                    section: DocumentSection,
                    board: Option<(&str, &str)>| {
            let at = DocumentSection::ALL
                .iter()
                .position(|s| *s == section)
                .expect("every section is listed");
            out[part][at].push(DocumentEntry {
                key: key.to_owned(),
                section,
                group: board.map(|(group, _)| group.to_owned()),
                board: board.map(|(_, board)| board.to_owned()),
            });
        };

        // What the part looks like: its canvas, group by group.
        for canvas in canvases {
            let part = part_of(&canvas.part);
            for group in &canvas.groups {
                for board in canvas.boards.iter().filter(|b| b.group == *group) {
                    let on = Some((group.as_str(), board.key.as_str()));
                    let drawn = board.drawing.as_ref().map(|d| {
                        d.nodes
                            .iter()
                            .filter(|n| n.role == NodeRole::Entry)
                            .map(|n| n.key.as_str())
                            .collect::<Vec<_>>()
                    });
                    for key in drawn.unwrap_or_else(|| vec![board.key.as_str()]) {
                        listed.insert(key);
                        push(&mut out, part, key, DocumentSection::Looks, on);
                    }
                    let docked = self.board.items.values().filter(|i| {
                        i.scope.as_deref() == Some(canvas.part.as_str())
                            && i.part.as_deref() == Some(board.key.as_str())
                            && pinned(i)
                    });
                    let docked = docked.map(|i| (i.key.as_str(), None));
                    for key in added_order(&self.born, &board.key, docked) {
                        listed.insert(key);
                        push(&mut out, part, key, DocumentSection::Looks, on);
                    }
                }
            }
        }

        // The plan's entries in file order; a package by when it was added.
        let mut packages: Vec<Vec<(&str, Option<&str>)>> = vec![vec![]; parts.len()];
        let mut questions: Vec<(usize, &str)> = vec![];
        for e in &elements {
            let part = part_of(&e.key);
            let section = match &e.body {
                ElementBody::Purpose | ElementBody::Vision | ElementBody::Part => {
                    DocumentSection::About
                }
                ElementBody::Package { follows, .. } => {
                    packages[part].push((e.key.as_str(), follows.as_deref()));
                    continue;
                }
                ElementBody::Question { .. } => {
                    questions.push((part, e.key.as_str()));
                    continue;
                }
                // A canvas entry the canvas did not draw, as an entry whose part is gone.
                ElementBody::Step { .. }
                | ElementBody::State { .. }
                | ElementBody::Component { .. }
                | ElementBody::Proof { .. }
                | ElementBody::Choice { .. }
                    if listed.contains(e.key.as_str()) =>
                {
                    continue;
                }
                ElementBody::Step { .. }
                | ElementBody::State { .. }
                | ElementBody::Component { .. }
                | ElementBody::Proof { .. }
                | ElementBody::Choice { .. }
                | ElementBody::Look { .. } => DocumentSection::Looks,
                ElementBody::Decision { .. } => DocumentSection::Rules,
                ElementBody::Assumption { .. } => DocumentSection::Assumed,
                ElementBody::Other => DocumentSection::Other,
                ElementBody::Group { .. } => continue,
            };
            push(&mut out, part, &e.key, section, None);
        }
        for (part, entries) in packages.into_iter().enumerate() {
            let head = parts[part].unwrap_or("purpose");
            for key in added_order(&self.born, head, entries.into_iter()) {
                push(&mut out, part, key, DocumentSection::Built, None);
            }
        }

        // Pins at a part, or on its canvas without a board to dock under.
        let mut pins: Vec<Vec<(&str, Option<&str>)>> = vec![vec![]; parts.len()];
        for i in self.board.items.values() {
            if !pinned(i) || listed.contains(i.key.as_str()) {
                continue;
            }
            let part = i.scope.as_deref().or(i.part.as_deref()).map_or(0, part_of);
            let follows = i.pin.as_ref().and_then(|p| p.follows.as_deref());
            pins[part].push((i.key.as_str(), follows));
        }
        for (part, entries) in pins.into_iter().enumerate() {
            let head = parts[part].unwrap_or("purpose");
            for key in added_order(&self.born, head, entries.into_iter()) {
                push(&mut out, part, key, DocumentSection::Pinned, None);
            }
        }

        // What is still open: the open points as they were raised, then the questions.
        let mut points: Vec<&ChallengePoint> = self
            .challenges
            .points()
            .filter(|p| p.resolution == ChallengeState::Open)
            .collect();
        points.sort_by_key(|p| p.id.uuid());
        for p in points {
            let key = format!("challenge/{}", p.id.uuid());
            push(
                &mut out,
                part_of(&p.part),
                &key,
                DocumentSection::Open,
                None,
            );
        }
        for (part, key) in questions {
            push(&mut out, part, key, DocumentSection::Open, None);
        }

        parts
            .iter()
            .zip(out)
            .filter(|(part, sections)| part.is_some() || sections.iter().any(|s| !s.is_empty()))
            .map(|(part, sections)| DocumentPart {
                part: part.map(str::to_owned),
                entries: sections.into_iter().flatten().collect(),
            })
            .collect()
    }
}

/// Entries without a shared file in the order they were added (`born`: the record line that added each; then by
/// key, for one the record does not know); one that follows another of the same list stands right after it, and
/// one that follows `head` at the top, as each was put there in its turn.
fn added_order<'a>(
    born: &BTreeMap<String, String>,
    head: &str,
    entries: impl Iterator<Item = (&'a str, Option<&'a str>)>,
) -> Vec<&'a str> {
    let mut by_time: Vec<_> = entries.collect();
    by_time.sort_by(|(a, _), (b, _)| {
        match (born.get(*a), born.get(*b)) {
            (Some(x), Some(y)) => x.cmp(y),
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => std::cmp::Ordering::Equal,
        }
        .then(a.cmp(b))
    });
    let mut out: Vec<&str> = Vec::with_capacity(by_time.len());
    for (key, follows) in by_time {
        match follows {
            Some(f) if f == head => out.insert(0, key),
            Some(f) => match out.iter().position(|k| *k == f) {
                Some(i) => out.insert(i + 1, key),
                None => out.push(key),
            },
            None => out.push(key),
        }
    }
    out
}

/// A pin is a paragraph unless it is a line between two cards.
fn pinned(i: &BoardItem) -> bool {
    i.pin
        .as_ref()
        .is_some_and(|p| !matches!(p.body, PinBody::Line { .. }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn born(keys: &[&str]) -> BTreeMap<String, String> {
        keys.iter()
            .enumerate()
            .map(|(i, k)| ((*k).to_owned(), format!("{:016}-record", i + 1)))
            .collect()
    }

    #[test]
    fn entries_read_as_they_were_added_and_stand_where_the_person_put_them() {
        // Added a, b, c, d, e in that order; the file names sort the other way.
        let born = born(&[
            "package/e",
            "package/d",
            "package/c",
            "package/b",
            "package/a",
        ]);
        let plain = [
            ("package/a", None),
            ("package/b", None),
            ("package/c", None),
            ("package/d", None),
            ("package/e", None),
        ];
        assert_eq!(
            added_order(&born, "part/clock", plain.into_iter()),
            [
                "package/e",
                "package/d",
                "package/c",
                "package/b",
                "package/a"
            ]
        );
        // b was put after e, c at the top, a after e as well (later than b, so it stands right after e).
        let placed = [
            ("package/a", Some("package/e")),
            ("package/b", Some("package/e")),
            ("package/c", Some("part/clock")),
            ("package/d", None),
            ("package/e", None),
        ];
        assert_eq!(
            added_order(&born, "part/clock", placed.into_iter()),
            [
                "package/c",
                "package/e",
                "package/a",
                "package/b",
                "package/d"
            ]
        );
    }

    #[test]
    fn an_entry_whose_place_is_gone_or_unknown_to_the_record_reads_last() {
        let born = born(&["pin/b", "pin/a"]);
        // The pin a followed was taken away: a reads where it was added. Two pins the record does not know read
        // after the known ones, by key.
        let entries = [
            ("pin/z", None),
            ("pin/a", Some("pin/gone")),
            ("pin/y", None),
            ("pin/b", None),
        ];
        assert_eq!(
            added_order(&born, "part/clock", entries.into_iter()),
            ["pin/b", "pin/a", "pin/y", "pin/z"]
        );
    }
}
