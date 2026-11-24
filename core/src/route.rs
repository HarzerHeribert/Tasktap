//! “Routing”: a project name is matched on this machine among the open sidebar folders.
pub mod names;
use crate::{calls::Cx, effects};
use tasktap_proto::{Error, Hint, Place, Project, ProjectId, ProjectKind, Route};

pub fn named(projects: &[Project], text: &str) -> Option<ProjectId> {
    let words = names::words(text);
    let mut matches = Vec::new();
    for project in projects
        .iter()
        .filter(|p| p.open && p.available && p.kind == ProjectKind::Folder)
    {
        for name in std::iter::once(&project.name).chain(&project.aliases) {
            for hit in names::said(&words, name) {
                if hit.how >= names::How::Sounds {
                    matches.push((project.id, hit));
                }
            }
        }
    }
    // A shorter name inside a longer name refers to the longer one. Separate names are ambiguous.
    let mut unique = matches
        .iter()
        .filter(|(_, h)| {
            !matches.iter().any(|(_, other)| {
                other.how >= h.how
                    && other.at.start <= h.at.start
                    && other.at.end >= h.at.end
                    && (other.at != h.at || other.how > h.how)
            })
        })
        .map(|(id, _)| *id);
    let first = unique.next()?;
    unique.all(|id| id == first).then_some(first)
}

pub fn alone(project: &Project, text: &str) -> bool {
    let words = names::words(text);
    std::iter::once(&project.name)
        .chain(&project.aliases)
        .any(|n| {
            names::said(&words, n)
                .iter()
                .any(|h| h.how >= names::How::Sounds && h.at == (0..words.words.len()))
        })
}
pub fn hint(cx: &mut Cx, args: Hint) -> Result<Route, Error> {
    let projects = effects::read(cx.core, |tx| tx.projects())?;
    Ok(match named(&projects, &args.text) {
        Some(id) => Route::Clear {
            to: Place::Project(id),
            brief: if projects.iter().any(|p| p.id == id && alone(p, &args.text)) {
                String::new()
            } else {
                args.text
            },
            said: None,
        },
        None => Route::Unknown,
    })
}
