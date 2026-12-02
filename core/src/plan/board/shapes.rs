//! Shapes in words. An agent reads `a diamond "Signed in?" with an arrow to
//! the box "Home"`, never a list of points. An end of a line or arrow touches
//! a thing when it lies inside that thing's box grown by `REACH` on every side.
use tasktap_proto::ShapeKind;

const REACH: i64 = 24;

/// One drawn shape in some frame of coordinates (the board or a pad).
pub(super) struct Piece {
    pub key: String,
    pub kind: ShapeKind,
    pub words: String,
    pub x: i64,
    pub y: i64,
    pub w: i64,
    pub h: i64,
}

/// Anything an arrow can point at, with the words that name it.
pub(super) struct Thing {
    pub key: String,
    pub bbox: [i64; 4],
    pub phrase: String,
}

/// A connection pin between two things, in words an arrow would carry.
pub(super) struct Link {
    pub from: String,
    pub to: String,
    pub noun: &'static str,
    pub words: String,
}

pub(super) fn is_stroke(kind: ShapeKind) -> bool {
    matches!(kind, ShapeKind::Line | ShapeKind::Arrow)
}

fn bare(kind: ShapeKind) -> &'static str {
    match kind {
        ShapeKind::Line => "line",
        ShapeKind::Arrow => "arrow",
        ShapeKind::Box => "box",
        ShapeKind::Ellipse => "ellipse",
        ShapeKind::Diamond => "diamond",
        ShapeKind::Text => "text",
    }
}

/// The noun a shape kind capitalised, for the record's thing.
pub(super) fn noun_title(kind: ShapeKind) -> String {
    let word = bare(kind);
    word[..1].to_uppercase() + &word[1..]
}

pub(super) fn bounds(p: &Piece) -> [i64; 4] {
    let (x2, y2) = (p.x + p.w, p.y + p.h);
    if is_stroke(p.kind) {
        [p.x.min(x2), p.y.min(y2), p.x.max(x2), p.y.max(y2)]
    } else {
        [p.x, p.y, x2, y2]
    }
}

fn with_words(head: String, words: &str) -> String {
    if words.is_empty() {
        head
    } else {
        format!("{head} \"{words}\"")
    }
}

/// `a diamond "Signed in?"`, `an arrow`, `the words "Hello"`.
pub(super) fn a_phrase(p: &Piece) -> String {
    let head = match p.kind {
        ShapeKind::Text => return format!("the words \"{}\"", p.words),
        ShapeKind::Line => "a line",
        ShapeKind::Arrow => "an arrow",
        ShapeKind::Box => "a box",
        ShapeKind::Ellipse => "an ellipse",
        ShapeKind::Diamond => "a diamond",
    };
    with_words(head.into(), &p.words)
}

/// `the diamond "Signed in?"`, `the box`, `the words "Hello"`.
pub(super) fn the_phrase(p: &Piece) -> String {
    match p.kind {
        ShapeKind::Text if p.words.is_empty() => "the text".into(),
        ShapeKind::Text => format!("the words \"{}\"", p.words),
        kind => with_words(format!("the {}", bare(kind)), &p.words),
    }
}

fn touching<'a>(things: &'a [Thing], at: (i64, i64), skip: &str) -> Option<&'a Thing> {
    things
        .iter()
        .filter(|t| t.key != skip)
        .filter(|t| {
            let [x1, y1, x2, y2] = t.bbox;
            (x1 - REACH..=x2 + REACH).contains(&at.0) && (y1 - REACH..=y2 + REACH).contains(&at.1)
        })
        .min_by_key(|t| (t.bbox[2] - t.bbox[0]).max(0) * (t.bbox[3] - t.bbox[1]).max(0))
}

fn ends<'a>(p: &Piece, things: &'a [Thing]) -> (Option<&'a Thing>, Option<&'a Thing>) {
    (
        touching(things, (p.x, p.y), &p.key),
        touching(things, (p.x + p.w, p.y + p.h), &p.key),
    )
}

fn list(items: &[String]) -> String {
    match items {
        [] => String::new(),
        [one] => one.clone(),
        [init @ .., last] => format!("{} and {last}", init.join(", ")),
    }
}

/// A line or arrow whose start rests on a shape and whose end rests on a thing
/// is told by that shape's sentence, not again on its own.
pub(super) fn told_by_its_start(p: &Piece, pieces: &[Piece], things: &[Thing]) -> bool {
    let (from, to) = ends(p, things);
    is_stroke(p.kind)
        && to.is_some()
        && from.is_some_and(|f| pieces.iter().any(|o| o.key == f.key && !is_stroke(o.kind)))
}

/// The sentence for one shape among the others.
pub(super) fn sentence(p: &Piece, pieces: &[Piece], things: &[Thing], links: &[Link]) -> String {
    if is_stroke(p.kind) {
        let (from, to) = ends(p, things);
        let mut out = a_phrase(p);
        if let Some(from) = from {
            out.push_str(&format!(" from {}", from.phrase));
        }
        if let Some(to) = to {
            out.push_str(&format!(" to {}", to.phrase));
        }
        return out;
    }
    let mut with = vec![];
    for o in pieces.iter().filter(|o| is_stroke(o.kind)) {
        let (from, to) = ends(o, things);
        if let (Some(from), Some(to)) = (from, to)
            && from.key == p.key
        {
            with.push(format!(
                "{} to {}",
                with_words(
                    if o.kind == ShapeKind::Arrow {
                        "an arrow"
                    } else {
                        "a line"
                    }
                    .into(),
                    &o.words
                ),
                to.phrase
            ));
        }
    }
    for link in links.iter().filter(|l| l.from == p.key) {
        let to = things
            .iter()
            .find(|t| t.key == link.to)
            .map_or(link.to.as_str(), |t| t.phrase.as_str());
        with.push(format!(
            "{} to {to}",
            with_words(link.noun.into(), &link.words)
        ));
    }
    if with.is_empty() {
        a_phrase(p)
    } else {
        format!("{} with {}", a_phrase(p), list(&with))
    }
}

#[cfg(test)]
mod tests {
    use super::is_stroke;
    use crate::plan::*;
    use tasktap_proto::*;

    fn pin(key: &str, x: i32, y: i32, says: &str, body: PinBody) -> BoardItem {
        BoardItem {
            key: key.into(),
            x,
            y,
            part: None,
            by_person: None,
            scope: None,
            group: None,
            title: None,
            pin: Some(BoardPin {
                author: None,
                placed_by_person: None,
                says: says.into(),
                agent: None,
                body,
                follows: None,
            }),
        }
    }
    fn shape(
        key: &str,
        kind: ShapeKind,
        at: (i32, i32),
        size: (i32, i32),
        says: &str,
    ) -> BoardItem {
        pin(
            key,
            at.0,
            at.1,
            says,
            PinBody::Shape {
                shape: kind,
                w: size.0,
                h: size.1,
                color: "violet".into(),
                weight: 2,
            },
        )
    }
    fn folder() -> (crate::plan::review_tests::Folder, Plan) {
        let root = crate::plan::review_tests::Folder::new();
        std::fs::write(
            root.0.join(files::DIR).join("parts.md"),
            "## Clock\nKey: part/clock\n\nClock.\n",
        )
        .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        (root, plan)
    }
    fn put(root: &std::path::Path, items: Vec<BoardItem>) -> Plan {
        Plan::load(root)
            .unwrap()
            .edit_board_plan(None, items, vec![], vec![], &[])
            .unwrap();
        Plan::load(root).unwrap()
    }
    fn line(plan: &Plan, key: &str) -> String {
        plan.pins_text(key).unwrap()
    }
    fn flow() -> Vec<BoardItem> {
        vec![
            shape(
                "pin/diamond",
                ShapeKind::Diamond,
                (0, 0),
                (120, 80),
                "Signed in?",
            ),
            shape("pin/home", ShapeKind::Box, (300, 0), (120, 80), "Home"),
            shape("pin/arrow", ShapeKind::Arrow, (125, 40), (170, 0), ""),
        ]
    }

    #[test]
    fn every_shape_kind_round_trips_through_the_files() {
        let (root, _) = folder();
        let items: Vec<_> = ShapeKind::ALL
            .iter()
            .enumerate()
            .map(|(n, kind)| {
                let size = if is_stroke(*kind) { (-40, 0) } else { (50, 30) };
                shape(
                    &format!("pin/s{n}"),
                    *kind,
                    (n as i32 * 100, 10),
                    size,
                    "Words",
                )
            })
            .collect();
        let plan = put(&root.0, items.clone());
        for mut item in items {
            item.pin.as_mut().unwrap().author = Some(PlanAuthor::Person);
            assert_eq!(plan.board.items[&item.key], item);
        }
        let raw =
            std::fs::read_to_string(root.0.join(".tasktap/project/board/pins/s0.json")).unwrap();
        let raw: String = raw.split_whitespace().collect();
        assert!(raw.contains("\"kind\":\"shape\"") && raw.contains("\"shape\":\"line\""));
    }

    #[test]
    fn a_shape_the_board_cannot_draw_is_refused() {
        let (root, _) = folder();
        let plan = Plan::load(&root.0).unwrap();
        let mut bad = vec![
            shape("pin/a", ShapeKind::Box, (0, 0), (0, 10), ""),
            shape("pin/a", ShapeKind::Diamond, (0, 0), (10, -3), ""),
            shape("pin/a", ShapeKind::Arrow, (0, 0), (0, 0), ""),
            shape("pin/a", ShapeKind::Line, (0, 0), (100_001, 5), ""),
            shape("pin/a", ShapeKind::Box, (0, 0), (5, 5), &"x".repeat(2001)),
        ];
        for (color, weight) in [
            ("red", 2),
            ("#ABCDEF", 2),
            ("#abc", 2),
            ("blue", 0),
            ("blue", 4),
        ] {
            let mut item = shape("pin/a", ShapeKind::Box, (0, 0), (5, 5), "");
            if let Some(BoardPin {
                body:
                    PinBody::Shape {
                        color: c,
                        weight: w,
                        ..
                    },
                ..
            }) = item.pin.as_mut()
            {
                (*c, *w) = (color.into(), weight);
            }
            bad.push(item);
        }
        for item in bad {
            let err = plan
                .edit_board_plan(None, vec![item.clone()], vec![], vec![], &[])
                .unwrap_err();
            assert_eq!(err.code, Code::Invalid, "{item:?}");
        }
        let err = plan
            .edit_board_plan(
                None,
                vec![shape("pin/a", ShapeKind::Box, (0, 0), (0, 10), "")],
                vec![],
                vec![],
                &[],
            )
            .unwrap_err();
        assert_eq!(err.message, "A shape needs a size on the board.");
        assert!(
            plan.edit_board_plan(
                None,
                vec![shape("pin/b", ShapeKind::Line, (0, 0), (-5, 0), "")],
                vec![],
                vec![],
                &[]
            )
            .is_ok()
        );
    }

    #[test]
    fn a_free_arrow_between_two_shapes_is_read_as_words() {
        let (root, _) = folder();
        let plan = put(&root.0, flow());
        let diamond = line(&plan, "pin/diamond");
        assert!(
            diamond.contains("pin/diamond — a diamond \"Signed in?\" with an arrow to the box \"Home\" (.tasktap/project/board/pins/diamond.json)"),
            "{diamond}"
        );
        let arrow = line(&plan, "pin/arrow");
        assert!(
            arrow.contains("an arrow from the diamond \"Signed in?\" to the box \"Home\""),
            "{arrow}"
        );
        let home = line(&plan, "pin/home");
        assert!(
            home.contains("a box \"Home\"") && !home.contains(" with "),
            "{home}"
        );
        let all: Vec<_> = plan.board_notes().collect();
        assert!(
            all.iter()
                .any(|l| l.contains("a diamond \"Signed in?\" with an arrow"))
        );
    }

    #[test]
    fn shapes_name_one_touching_end_and_a_dangling_arrow_is_left_out() {
        let (root, _) = folder();
        let mut items = flow();
        items.push(shape(
            "pin/guest",
            ShapeKind::Ellipse,
            (0, 300),
            (100, 60),
            "Guest",
        ));
        items.push(shape("pin/out", ShapeKind::Line, (60, 85), (0, 200), ""));
        items.push(shape(
            "pin/loose",
            ShapeKind::Arrow,
            (600, 600),
            (50, 50),
            "Yes",
        ));
        items.push(shape(
            "pin/start",
            ShapeKind::Arrow,
            (40, 380),
            (0, 300),
            "Yes",
        ));
        let plan = put(&root.0, items);
        let diamond = line(&plan, "pin/diamond");
        assert!(
            diamond
                .contains("with an arrow to the box \"Home\" and a line to the ellipse \"Guest\""),
            "{diamond}"
        );
        assert!(line(&plan, "pin/loose").contains("— an arrow \"Yes\" ("));
        assert!(line(&plan, "pin/start").contains("an arrow \"Yes\" from the ellipse \"Guest\" ("));
        assert!(!line(&plan, "pin/guest").contains("loose"));
    }

    #[test]
    fn a_connection_between_two_shapes_reads_the_same_sentence() {
        let (root, _) = folder();
        let mut items = flow();
        items.pop();
        items.push(pin(
            "pin/link",
            0,
            0,
            "",
            PinBody::Line {
                from: "pin/diamond".into(),
                to: "pin/home".into(),
                relation: ConnectionKind::LeadsTo,
            },
        ));
        let plan = put(&root.0, items);
        let diamond = line(&plan, "pin/diamond");
        assert!(
            diamond.contains("a diamond \"Signed in?\" with an arrow to the box \"Home\""),
            "{diamond}"
        );
        let link = line(&plan, "pin/link");
        assert!(
            link.contains("the diamond \"Signed in?\" leads to the box \"Home\""),
            "{link}"
        );
        let mut more = vec![pin(
            "pin/yes",
            0,
            0,
            "Yes",
            PinBody::Line {
                from: "pin/home".into(),
                to: "pin/diamond".into(),
                relation: ConnectionKind::RefersTo,
            },
        )];
        more.extend(
            plan.board
                .items
                .values()
                .filter(|i| i.key != "pin/yes")
                .cloned(),
        );
        let plan = put(&root.0, more);
        assert!(
            line(&plan, "pin/home").contains(
                "a box \"Home\" with a dashed arrow \"Yes\" to the diamond \"Signed in?\""
            )
        );
    }

    #[test]
    fn a_drawing_with_shapes_tells_them_in_pad_coordinates() {
        let (root, _) = folder();
        let s = |kind, at: (i32, i32), size: (i32, i32), text: &str| ScratchShape {
            kind,
            color: 0,
            weight: 2,
            x: at.0,
            y: at.1,
            w: size.0,
            h: size.1,
            text: text.into(),
        };
        let pad = ScratchPad {
            drawing: BoardId::mint(),
            part: String::new(),
            caption: String::new(),
            names: vec![],
            colors: vec![],
            strokes: vec![],
            labels: vec![],
            shapes: vec![
                s(ShapeKind::Diamond, (10, 10), (100, 60), "Signed in?"),
                s(ShapeKind::Box, (300, 10), (100, 60), "Home"),
                s(ShapeKind::Arrow, (115, 40), (180, 0), ""),
            ],
            version: 0,
        };
        let plan = put(
            &root.0,
            vec![pin(
                "pin/sketch",
                0,
                0,
                "",
                PinBody::Drawing { pad, width: 200 },
            )],
        );
        let text = line(&plan, "pin/sketch");
        assert!(
            text.contains("Drawing: a diamond \"Signed in?\" with an arrow to the box \"Home\", a box \"Home\" ("),
            "{text}"
        );
    }
}
