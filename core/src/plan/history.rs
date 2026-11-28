//! “Hands on the board”: a window names its action. Only the core keeps the
//! before and after values. Each reversal consumes its ticket and issues another.
use super::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Serialize, Deserialize)]
struct Ticket {
    direction: BoardDirection,
    thing: String,
    place: String,
    changes: Vec<files::Replacement>,
    // Remember which action last changed each touched file or board position.
    markers: Vec<files::Replacement>,
}

impl Plan {
    fn ticket(&self, id: ProposalId) -> Result<PathBuf, Error> {
        let root = self.draft_root.as_ref().ok_or_else(conflict)?;
        files::path(root, &format!("{DIR}/board-history/{}.json", id.uuid()))
    }

    pub(super) fn issue_ticket(
        &self,
        writes: &mut Vec<files::Replacement>,
        row: &ProjectRecord,
        direction: BoardDirection,
    ) -> Result<Option<ProposalId>, Error> {
        if self.draft_root.is_none() {
            return Ok(None);
        }
        let base = self.root.join(DIR);
        let changes: Vec<_> = writes
            .iter()
            .filter_map(|w| {
                let path = w.path.strip_prefix(&base).ok()?;
                // First-draft promotion is permanent. Only reverse the actual board edit.
                if path.starts_with("record") || path.starts_with("proposals") {
                    return None;
                }
                Some(files::Replacement {
                    path: path.into(),
                    before: w.after.clone(),
                    after: w.before.clone(),
                })
            })
            .collect();
        if changes.is_empty() {
            return Ok(None);
        }
        let id = ProposalId::mint();
        let root = self.draft_root.as_ref().ok_or_else(conflict)?;
        let mut markers = Vec::new();
        for edit in &changes {
            let names = if edit.path == Path::new("board/places.jsonl") {
                let old = rows(edit.before.as_deref())?;
                let new = rows(edit.after.as_deref())?;
                old.keys()
                    .chain(new.keys())
                    .filter(|k| old.get(*k) != new.get(*k))
                    .map(|k| format!("place/{k}"))
                    .collect::<BTreeSet<_>>()
            } else {
                BTreeSet::from([edit.path.to_string_lossy().into_owned()])
            };
            for name in names {
                let relative = format!(
                    "board-history/current/{}",
                    agreement::digest(name.as_bytes())
                );
                let path = files::path(root, &format!("{DIR}/{relative}"))?;
                let previous = files::optional(&path)?;
                let current = Some(id.uuid().to_string());
                markers.push(files::Replacement {
                    path: relative.into(),
                    before: current.clone(),
                    after: previous.clone(),
                });
                writes.push(files::Replacement {
                    path,
                    before: previous,
                    after: current,
                });
            }
        }
        self.save_ticket(
            writes,
            id,
            Ticket {
                direction,
                thing: row.thing.clone(),
                place: row.place.clone(),
                changes,
                markers,
            },
        )?;
        Ok(Some(id))
    }

    fn save_ticket(
        &self,
        writes: &mut Vec<files::Replacement>,
        id: ProposalId,
        ticket: Ticket,
    ) -> Result<(), Error> {
        writes.push(files::Replacement {
            path: self.ticket(id)?,
            before: None,
            after: Some(serde_json::to_string(&ticket).map_err(files::write_err)?),
        });
        Ok(())
    }

    pub(super) fn reverse_board(&self, args: BoardHistory) -> Result<Option<ProposalId>, Error> {
        let path = self.ticket(args.action_id)?;
        let raw = files::optional(&path)?.ok_or_else(conflict)?;
        let ticket: Ticket = serde_json::from_str(&raw).map_err(files::read_err)?;
        if ticket.direction != args.direction {
            return Err(conflict());
        }
        let mut writes = Vec::new();
        let mut inverse = Vec::new();
        let mut markers = Vec::new();
        let mut removed = BTreeSet::new();
        let mut changed_docs = BTreeSet::new();
        for mut edit in ticket.changes {
            let relative = edit.path.clone();
            let name = edit
                .path
                .to_str()
                .ok_or_else(conflict)?
                .replace(std::path::MAIN_SEPARATOR, "/");
            edit.path = self.document(&name)?;
            let current = files::optional(&edit.path)?;
            if name == "board/places.jsonl" {
                edit.after = merge_places(
                    edit.before.as_deref(),
                    edit.after.as_deref(),
                    current.as_deref(),
                )?;
            } else if current != edit.before {
                return Err(conflict());
            }
            if name.starts_with("board/pins/") && edit.after.is_none() {
                let leaf = relative
                    .file_stem()
                    .and_then(|v| v.to_str())
                    .ok_or_else(conflict)?;
                removed.insert(format!("pin/{leaf}"));
            } else if name.ends_with(".md") {
                changed_docs.insert(name.clone());
                let keys = |raw: &Option<String>| -> Result<BTreeSet<String>, Error> {
                    Ok(Doc::parse(name.clone(), raw.as_deref().unwrap_or(""))?
                        .blocks
                        .into_iter()
                        .map(|b| b.element.key)
                        .collect())
                };
                let before = if current.is_some() {
                    keys(&current)?
                } else {
                    BTreeSet::new()
                };
                let after = if edit.after.is_some() {
                    keys(&edit.after)?
                } else {
                    BTreeSet::new()
                };
                removed.extend(before.difference(&after).cloned());
            }
            inverse.push(files::Replacement {
                path: relative,
                before: edit.after.clone(),
                after: current.clone(),
            });
            edit.before = current;
            writes.push(edit);
        }
        // A later action may have attached a child, connection or challenge to the
        // original item. Leave both in place until the person resolves that change.
        let dependent = self.board.items.values().any(|i| !removed.contains(&i.key) &&
            (i.part.as_ref().is_some_and(|p| removed.contains(p)) ||
            matches!(i.pin.as_ref().map(|p| &p.body), Some(PinBody::Line { from, to, .. }) if removed.contains(from) || removed.contains(to))));
        let child = self
            .docs
            .iter()
            .filter(|d| !changed_docs.contains(&d.file))
            .flat_map(|d| &d.blocks)
            .any(|b| challenge::parent(&b.element.body).is_some_and(|p| removed.contains(p)));
        let touches = |name: &str| {
            writes
                .iter()
                .any(|w| w.path == self.root.join(DIR).join(name))
        };
        let new_seal =
            !touches("agreements.json") && removed.iter().any(|key| self.seals.contains_key(key));
        let new_reading = !touches("challenges.json")
            && self
                .challenges
                .points()
                .any(|p| removed.contains(&p.part) || removed.contains(&p.at));
        let new_mapping = !removed.is_empty()
            && !touches("code.json")
            && crate::registry::forget(&self.root, &removed)?.is_some();
        if dependent || child || new_seal || new_reading || new_mapping {
            return Err(conflict());
        }
        let root = self.draft_root.as_ref().ok_or_else(conflict)?;
        for mut marker in ticket.markers {
            let path = files::path(root, &format!("{DIR}/{}", marker.path.display()))?;
            if files::optional(&path)? != marker.before {
                return Err(conflict());
            }
            markers.push(files::Replacement {
                path: marker.path,
                before: marker.after.clone(),
                after: marker.before.clone(),
            });
            marker.path = path;
            writes.push(marker);
        }
        let (verb, next) = match args.direction {
            BoardDirection::Undo => ("undid", BoardDirection::Redo),
            BoardDirection::Redo => ("redid", BoardDirection::Undo),
        };
        let row = record::line("you", "Board", verb, &ticket.thing, &ticket.place);
        let id = ProposalId::mint();
        self.save_ticket(
            &mut writes,
            id,
            Ticket {
                direction: next,
                thing: ticket.thing,
                place: ticket.place,
                changes: inverse,
                markers,
            },
        )?;
        writes.push(files::Replacement {
            path,
            before: Some(raw),
            after: None,
        });
        self.record_changes(writes, vec![row])?;
        Ok(Some(id))
    }
}

// Board positions share one portable file. Reversing a move of one card
// preserves later moves of other cards and refuses changes to the same card.
fn merge_places(
    before: Option<&str>,
    after: Option<&str>,
    current: Option<&str>,
) -> Result<Option<String>, Error> {
    let before = rows(before)?;
    let after = rows(after)?;
    let mut current = rows(current)?;
    for key in before
        .keys()
        .chain(after.keys())
        .collect::<std::collections::BTreeSet<_>>()
    {
        if before.get(key) == after.get(key) {
            continue;
        }
        if current.get(key) != before.get(key) {
            return Err(conflict());
        }
        match after.get(key) {
            Some(line) => {
                current.insert(key.clone(), line.clone());
            }
            None => {
                current.remove(key);
            }
        }
    }
    Ok((!current.is_empty()).then(|| current.into_values().collect::<Vec<_>>().join("\n") + "\n"))
}

fn rows(text: Option<&str>) -> Result<BTreeMap<String, String>, Error> {
    text.unwrap_or("")
        .lines()
        .map(|line| {
            let row: serde_json::Value = serde_json::from_str(line).map_err(files::read_err)?;
            Ok((
                row["key"].as_str().ok_or_else(conflict)?.into(),
                line.into(),
            ))
        })
        .collect()
}
