//! “Hands on the board”: a window names its action. Only the core keeps the
//! before and after values. Each reversal consumes its ticket and issues another.
use super::*;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
struct Ticket {
    direction: BoardDirection,
    thing: String,
    place: String,
    changes: Vec<files::Replacement>,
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
        let ticket = Ticket {
            direction,
            thing: row.thing.clone(),
            place: row.place.clone(),
            changes,
        };
        writes.push(files::Replacement {
            path: self.ticket(id)?,
            before: None,
            after: Some(serde_json::to_string(&ticket).map_err(files::write_err)?),
        });
        Ok(Some(id))
    }

    pub(super) fn reverse_board(&self, args: BoardHistory) -> Result<Option<ProposalId>, Error> {
        let path = self.ticket(args.action_id)?;
        let raw = files::optional(&path)?.ok_or_else(conflict)?;
        let ticket: Ticket = serde_json::from_str(&raw).map_err(files::read_err)?;
        if ticket.direction != args.direction {
            return Err(conflict());
        }
        let mut writes = Vec::new();
        for mut edit in ticket.changes {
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
            edit.before = current;
            writes.push(edit);
        }
        let (verb, next) = match args.direction {
            BoardDirection::Undo => ("undid", BoardDirection::Redo),
            BoardDirection::Redo => ("redid", BoardDirection::Undo),
        };
        let row = record::line("you", "Board", verb, &ticket.thing, &ticket.place);
        let id = self.issue_ticket(&mut writes, &row, next)?;
        writes.push(files::Replacement {
            path,
            before: Some(raw),
            after: None,
        });
        self.record_changes(writes, vec![row])?;
        Ok(id)
    }
}

// Board positions share one portable file. Reversing a move of one card
// preserves later moves of other cards and refuses changes to the same card.
fn merge_places(
    before: Option<&str>,
    after: Option<&str>,
    current: Option<&str>,
) -> Result<Option<String>, Error> {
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
