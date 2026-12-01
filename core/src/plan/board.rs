//! Board positions use sorted JSON lines. A pin's words and strokes have their
//! own file; moving a pin never rewrites its drawing or its image.
use super::*;
use std::cell::OnceCell;
use std::collections::BTreeSet;

mod shapes;
use shapes::{Link, Piece, Thing};

const PLACES: &str = "board/places.jsonl";

fn sketch_color(color: &str) -> bool {
    matches!(color, "violet" | "green" | "pink" | "blue")
        || color.strip_prefix('#').is_some_and(|hex| {
            hex.len() == 6 && hex.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
        })
}

/// “Board order”, D2: a pin or note with a part, not dragged out by the person, is drawn as a row docked under the
/// part's card. Drawings and shapes keep the place they were drawn at.
fn docked(item: &BoardItem) -> bool {
    item.part.is_some()
        && item.by_person != Some(true)
        && matches!(
            item.pin.as_ref().map(|p| &p.body),
            Some(PinBody::Note { .. } | PinBody::Picture { .. } | PinBody::Other)
        )
}

/// The height a part's dock takes under its card: up to three rows and the counted row, each one line high.
fn dock_height(pins: i32) -> i32 {
    if pins == 0 {
        0
    } else {
        5 + 37 * (pins.min(3) + i32::from(pins > 3))
    }
}

fn position(x: i64, y: i64) -> Option<(i32, i32)> {
    Some((x.try_into().ok()?, y.try_into().ok()?))
}

fn position_error(key: &str) -> Error {
    Error::new(
        Code::Failed,
        format!("Move {key} closer to the centre in {PLACES} and read the plan again."),
    )
}

#[derive(Clone, Default)]
pub(super) struct Board {
    pub items: BTreeMap<String, BoardItem>,
    card_sizes: BTreeMap<String, (i32, i32)>,
    pub(super) places: Option<String>,
    pub(super) pins: BTreeMap<String, String>,
}

#[derive(Default)]
struct Scene {
    pieces: Vec<Piece>,
    things: Vec<Thing>,
    links: Vec<Link>,
}

/// The sentences of a drawing's shapes, in the pad's own coordinates.
fn pad_shapes(pad: &ScratchPad) -> Vec<String> {
    let pieces: Vec<Piece> = pad
        .shapes
        .iter()
        .enumerate()
        .map(|(n, s)| Piece {
            key: format!("shape/{n}"),
            kind: s.kind,
            words: s.text.clone(),
            x: s.x.into(),
            y: s.y.into(),
            w: s.w.into(),
            h: s.h.into(),
        })
        .collect();
    let mut things: Vec<Thing> = pieces
        .iter()
        .map(|p| Thing {
            key: p.key.clone(),
            bbox: shapes::bounds(p),
            phrase: shapes::the_phrase(p),
        })
        .collect();
    for (n, label) in pad.labels.iter().enumerate() {
        let (x, y) = (i64::from(label.x), i64::from(label.y));
        things.push(Thing {
            key: format!("label/{n}"),
            bbox: [x, y - 16, x + 8 * label.text.chars().count() as i64, y + 4],
            phrase: format!("the label \"{}\"", label.text),
        });
    }
    pieces
        .iter()
        .filter(|p| !shapes::told_by_its_start(p, &pieces, &things))
        .map(|p| shapes::sentence(p, &pieces, &things, &[]))
        .collect()
}

#[derive(serde::Serialize, serde::Deserialize)]
struct Place {
    key: String,
    x: i32,
    y: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    part: Option<String>,
    /// The person dragged the entry here (`BoardItem::by_person`).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    by_person: bool,
}

pub(super) fn pin_file(key: &str) -> Result<String, Error> {
    let leaf = key
        .strip_prefix("pin/")
        .filter(|k| files::slug(k) == *k)
        .ok_or_else(|| invalid("A pin needs a pin key."))?;
    Ok(format!("board/pins/{leaf}.json"))
}
// “Tools”. Picture keeps the original image, mock or recording in the project.
fn extension(s: &str) -> Result<&str, Error> {
    match s {
        "png" | "jpeg" | "jpg" | "webp" | "gif" | "svg" | "avif" | "html" | "htm" | "mp4"
        | "m4v" | "webm" | "mov" => Ok(s),
        _ => Err(invalid(
            "Choose an image, a self-contained mock or a recording.",
        )),
    }
}
/// A pin made from a file that is not a picture holds the file's text.
fn text_file(src: &Path) -> Result<String, Error> {
    let refused = || {
        invalid(
            "Choose an image, a self-contained mock, a recording or a text file such as Markdown.",
        )
    };
    let mut bytes = Vec::new();
    {
        use std::io::Read;
        fs::File::open(src)
            .map_err(files::read_err)?
            .take(MAX_TEXT as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(files::read_err)?;
    }
    if bytes.len() > MAX_TEXT {
        return Err(invalid(format!(
            "The text file is longer than {} KB.",
            MAX_TEXT >> 10
        )));
    }
    let text = String::from_utf8(bytes).map_err(|_| refused())?;
    if text.contains('\0') || nonblank("text file", &text).is_err() {
        return Err(refused());
    }
    Ok(text)
}
pub(super) fn keep_image(root: &Path, source: &Path, ext: &str) -> Result<String, Error> {
    let ext = extension(ext)?;
    let dir = files::path(root, &format!("{DIR}/board/files"))?;
    files::directories(&dir)?;
    let staged = files::Staged::copy(source, &dir).map_err(files::read_err)?;
    let file = format!("{DIR}/board/files/{}.{ext}", staged.digest);
    let dest = files::path(root, &file)?;
    if !dest.is_file() {
        staged.keep(&dest)?;
    }
    Ok(file)
}

// “Hands on the board”. A copied look can name a token file, and a picture's
// filename can select its renderer. Keep the original leaf under its digest.
pub(super) fn keep_plan_asset(root: &Path, source: &Path, name: &str) -> Result<String, Error> {
    if name.is_empty() || name == "." || name == ".." || name.contains(['/', '\\', ':', '\0']) {
        return Err(invalid("The asset needs a filename."));
    }
    let dir = files::path(root, &format!("{DIR}/scratch"))?;
    files::directories(&dir)?;
    let staged = files::Staged::copy(source, &dir).map_err(files::read_err)?;
    let file = format!("{DIR}/scratch/{}/{name}", staged.digest);
    let dest = files::path(root, &file)?;
    if !dest.is_file() {
        staged.keep(&dest)?;
    }
    Ok(file)
}

// Reserve space for wrapped text even when the window that accepts the draft
// has not rendered the cards. Existing places never require another layout.
fn text_height(text: &str, columns: usize) -> i32 {
    text.lines()
        .map(|line| (line.chars().count().max(1).div_ceil(columns) as i32) * 22)
        .sum()
}

// New parts land in three columns. Keep the occupied vertical intervals of
// each column so placing the next part need not inspect every earlier card.
#[derive(Default)]
struct Columns([BTreeMap<i64, i64>; 3]);

impl Columns {
    fn occupy(&mut self, origin: i32, item: &BoardItem, size: (i32, i32)) {
        let (w, h) = size;
        if w == 0 {
            return;
        }
        for (index, column) in self.0.iter_mut().enumerate() {
            let x = i64::from(origin) + index as i64 * 290;
            let left = i64::from(item.x);
            if x >= left + i64::from(w) + 16 || left >= x + 254 + 16 {
                continue;
            }
            let mut start = i64::from(item.y);
            let mut end = start + i64::from(h) + 16;
            if let Some((&old, &bottom)) = column.range(..=start).next_back()
                && bottom >= start
            {
                start = old;
                end = end.max(bottom);
                column.remove(&old);
            }
            while let Some((&old, &bottom)) = column.range(start..=end).next() {
                end = end.max(bottom);
                column.remove(&old);
            }
            column.insert(start, end);
        }
    }

    fn free(&self, index: usize, y: i32, height: i32) -> bool {
        self.0[index]
            .range(..i64::from(y) + i64::from(height) + 16)
            .next_back()
            .is_none_or(|(_, bottom)| *bottom <= i64::from(y))
    }
}

impl Board {
    pub fn load(root: &Path, docs: &[Doc]) -> Result<Self, Error> {
        let places = files::document(root, PLACES)?;
        let mut board = Self {
            places,
            ..Self::default()
        };
        for (number, line) in board
            .places
            .as_deref()
            .unwrap_or_default()
            .lines()
            .enumerate()
        {
            let p: Place = serde_json::from_str(line)
                .map_err(|e| files::damaged(&format!("{PLACES} line {}", number + 1), e))?;
            let pin = if p.key.starts_with("pin/") {
                let file = pin_file(&p.key)?;
                let raw = files::document(root, &file)?
                    .ok_or_else(|| files::damaged(&file, "missing board pin"))?;
                let body: BoardPin =
                    serde_json::from_str(&raw).map_err(|e| files::damaged(&file, e))?;
                if let PinBody::Drawing { width, .. } = &body.body
                    && !(1..=10_000_000).contains(width)
                {
                    return Err(files::damaged(&file, "drawing width is out of range"));
                }
                board.pins.insert(p.key.clone(), raw);
                Some(body)
            } else {
                None
            };
            let item = BoardItem {
                key: p.key.clone(),
                x: p.x,
                y: p.y,
                part: p.part,
                by_person: p.by_person.then_some(true),
                pin,
            };
            if board.items.insert(p.key, item).is_some() {
                return Err(files::damaged(
                    &format!("{PLACES} line {}", number + 1),
                    "duplicate board place",
                ));
            }
        }
        let cards: BTreeMap<_, _> = board
            .items
            .values()
            .filter(|i| i.pin.is_none())
            .map(|i| (i.key.clone(), (i.x, i.y)))
            .collect();
        for pin in board.items.values_mut() {
            if let Some((x, y)) = pin.part.as_ref().and_then(|part| cards.get(part)) {
                (pin.x, pin.y) = position(
                    i64::from(pin.x) + i64::from(*x),
                    i64::from(pin.y) + i64::from(*y),
                )
                .ok_or_else(|| position_error(&pin.key))?;
            }
        }
        board.sync_cards(docs)?;
        Ok(board)
    }

    fn size(&self, item: &BoardItem) -> (i32, i32) {
        // A docked pin stands in its part's dock, which the part's card size includes.
        if docked(item) {
            return (0, 0);
        }
        if let Some(pin) = &item.pin {
            let credit = if pin.agent.is_some() { 24 } else { 0 };
            return match &pin.body {
                PinBody::Other => (216, 38 + credit + text_height(&pin.says, 17)),
                PinBody::Note { words, .. } => (
                    216,
                    38 + credit
                        + text_height(words, 17)
                        + if *words != pin.says {
                            text_height(&pin.says, 17)
                        } else {
                            0
                        },
                ),
                PinBody::Picture { .. } => (216, 132 + credit + text_height(&pin.says, 17)),
                PinBody::Drawing { width, .. } => {
                    let w = *width as i32;
                    (w, w.saturating_mul(5) / 8)
                }
                PinBody::Line { .. } => (0, 0),
                PinBody::Shape { w, h, .. } => (
                    w.unsigned_abs().max(1) as i32,
                    h.unsigned_abs().max(1) as i32,
                ),
            };
        }
        self.card_sizes
            .get(&item.key)
            .copied()
            .unwrap_or((254, 128))
    }
    fn free(&self, x: i32, y: i32, width: i32, height: i32) -> bool {
        let (x, y, width, height) = (
            i64::from(x),
            i64::from(y),
            i64::from(width),
            i64::from(height),
        );
        self.items.values().all(|item| {
            let (w, h) = self.size(item);
            let (left, top) = (i64::from(item.x), i64::from(item.y));
            w == 0
                || x >= left + i64::from(w) + 16
                || y >= top + i64::from(h) + 16
                || left >= x + width + 16
                || top >= y + height + 16
        })
    }
    pub fn beside(&self, at: &BoardItem) -> Result<(i32, i32), Error> {
        let (w, h) = self.size(at);
        let (x, y) = (i64::from(at.x), i64::from(at.y));
        let below = y + i64::from(h) + 26;
        for (x, y) in [
            (x + i64::from(w) + 26, y),
            (x, below),
            (x - 242, y),
            (x, y - 210),
        ] {
            if let Some((x, y)) = position(x, y)
                && self.free(x, y, 216, 180)
            {
                return Ok((x, y));
            }
        }
        for n in 0_i64.. {
            let place = position(x + (n / 3) * 290, below + (n % 3) * 225)
                .ok_or_else(|| position_error(&at.key))?;
            if self.free(place.0, place.1, 216, 180) {
                return Ok(place);
            }
        }
        unreachable!()
    }
    pub fn sync_cards<'a>(&mut self, docs: impl IntoIterator<Item = &'a Doc>) -> Result<(), Error> {
        let keys: Vec<_> = docs
            .into_iter()
            .flat_map(|d| &d.blocks)
            .filter(|b| {
                matches!(
                    b.element.body,
                    ElementBody::Purpose | ElementBody::Part | ElementBody::Other
                )
            })
            .map(|b| {
                let e = &b.element;
                let size = if e.body == ElementBody::Purpose {
                    // “Vision and Build”. Four single-line fields share the purpose card.
                    (398, 164)
                } else {
                    (
                        254,
                        40 + text_height(&e.name, 18)
                            + text_height(&e.text, 19)
                            + if e.pictures.is_empty() { 0 } else { 108 },
                    )
                };
                self.card_sizes.insert(e.key.clone(), size);
                e.key.clone()
            })
            .collect();
        let mut pins = BTreeMap::<String, i32>::new();
        for part in self
            .items
            .values()
            .filter(|i| docked(i))
            .flat_map(|i| &i.part)
        {
            *pins.entry(part.clone()).or_default() += 1;
        }
        for (part, n) in pins {
            if let Some(size) = self.card_sizes.get_mut(&part) {
                size.1 += dock_height(n);
            }
        }
        let current: HashSet<_> = keys.iter().collect();
        let old: BTreeSet<_> = self
            .items
            .keys()
            .filter(|k| !k.starts_with("pin/") && !current.contains(k))
            .cloned()
            .collect();
        self.items.retain(|k,i| !old.contains(k) && !matches!(i.pin.as_ref().map(|p| &p.body),Some(PinBody::Line{from,to,..}) if old.contains(from)||old.contains(to)));
        for i in self.items.values_mut() {
            if i.part.as_ref().is_some_and(|p| old.contains(p)) {
                i.part = None;
            }
        }
        if keys.iter().all(|k| self.items.contains_key(k)) {
            return Ok(());
        }
        let origin = if let Some(part) = keys
            .iter()
            .filter(|k| k.starts_with("part/"))
            .find_map(|key| self.items.get(key))
        {
            (part.x, part.y)
        } else if let Some(p) = self.items.get("purpose") {
            (
                p.x,
                p.y.checked_add(225).ok_or_else(|| position_error(&p.key))?,
            )
        } else {
            (0, 0)
        };
        let mut columns = Columns::default();
        for item in self.items.values() {
            columns.occupy(origin.0, item, self.size(item));
        }
        let mut next_slot = BTreeMap::new();
        for key in keys {
            if self.items.contains_key(&key) {
                continue;
            }
            let (w, h) = self.card_sizes[&key];
            let (x, y) = if key == "purpose" {
                let mut y = i64::from(origin.1) - 225;
                loop {
                    let place =
                        position(i64::from(origin.0), y).ok_or_else(|| position_error(&key))?;
                    if self.free(place.0, place.1, w, h) {
                        break place;
                    }
                    y -= 265;
                }
            } else {
                // A slot already rejected for this size stays occupied while we add cards.
                let slot = next_slot.entry((w, h)).or_insert(0);
                loop {
                    let n = *slot;
                    *slot += 1;
                    let place = position(
                        i64::from(origin.0) + (n % 3) * 290,
                        i64::from(origin.1) + (n / 3) * 265,
                    )
                    .ok_or_else(|| position_error(&key))?;
                    if columns.free((n % 3) as usize, place.1, h) {
                        break place;
                    }
                }
            };
            let item = BoardItem {
                key: key.clone(),
                x,
                y,
                part: None,
                by_person: None,
                pin: None,
            };
            columns.occupy(origin.0, &item, (w, h));
            self.items.insert(key, item);
        }
        Ok(())
    }
    pub fn replacements(
        &self,
        root: &Path,
        next: &Self,
        writes: &mut Vec<files::Replacement>,
    ) -> Result<(), Error> {
        let mut places = String::new();
        for i in next.items.values() {
            let parent = i.part.as_ref().and_then(|key| next.items.get(key));
            let (x, y) = position(
                i64::from(i.x) - i64::from(parent.map_or(0, |p| p.x)),
                i64::from(i.y) - i64::from(parent.map_or(0, |p| p.y)),
            )
            .ok_or_else(|| position_error(&i.key))?;
            places.push_str(
                &serde_json::to_string(&Place {
                    key: i.key.clone(),
                    x,
                    y,
                    part: i.part.clone(),
                    by_person: i.by_person == Some(true),
                })
                .map_err(files::write_err)?,
            );
            places.push('\n');
        }
        let after = (!places.is_empty()).then_some(places);
        if after != self.places {
            writes.push(files::Replacement {
                path: files::path(root, &format!("{DIR}/{PLACES}"))?,
                before: self.places.clone(),
                after,
            });
        }
        for key in self
            .pins
            .keys()
            .chain(next.items.keys())
            .filter(|k| k.starts_with("pin/"))
            .collect::<BTreeSet<_>>()
        {
            let pin = next.items.get(key).and_then(|i| i.pin.as_ref());
            if self.items.get(key).and_then(|i| i.pin.as_ref()) == pin
                && (pin.is_some() || !self.pins.contains_key(key))
            {
                continue;
            }
            if self
                .items
                .get(key)
                .and_then(|i| i.pin.as_ref())
                .is_some_and(|p| p.body == PinBody::Other)
            {
                return Err(invalid("This pin uses a newer plan format."));
            }
            let after = pin
                .map(|p| serde_json::to_string_pretty(p).map(|s| s + "\n"))
                .transpose()
                .map_err(files::write_err)?;
            writes.push(files::Replacement {
                path: files::path(root, &format!("{DIR}/{}", pin_file(key)?))?,
                before: self.pins.get(key).cloned(),
                after,
            });
        }
        Ok(())
    }
}

impl Plan {
    pub(crate) fn board_place(&self, at: &str) -> Result<&BoardItem, Error> {
        if let Some(item) = self.board.items.get(at) {
            return Ok(item);
        }
        let elements = self.elements();
        let part = resolve(&elements, at)?;
        self.board.items.get(&part.key).ok_or_else(|| missing(at))
    }
    pub(crate) fn board_notes(&self) -> impl Iterator<Item = String> + '_ {
        let scene = OnceCell::new();
        self.board
            .items
            .values()
            .filter_map(move |i| self.pin_text_in(i, &scene).ok())
    }
    pub(super) fn pin_text(&self, item: &BoardItem) -> Result<String, Error> {
        self.pin_text_in(item, &OnceCell::new())
    }
    /// What the board holds, in words: shapes, the things an arrow can touch and
    /// the connection pins. Built once, and only when a shape or connection asks.
    fn scene(&self) -> Scene {
        let names: BTreeMap<_, _> = self
            .blocks()
            .map(|b| (b.element.key.as_str(), b.element.name.as_str()))
            .collect();
        let mut scene = Scene::default();
        for item in self.board.items.values() {
            let size = self.board.size(item);
            let mut bbox = [
                i64::from(item.x),
                i64::from(item.y),
                i64::from(item.x) + i64::from(size.0),
                i64::from(item.y) + i64::from(size.1),
            ];
            let phrase = match item.pin.as_ref().map(|p| (&p.body, p)) {
                Some((PinBody::Line { from, to, relation }, pin)) => {
                    scene.links.push(Link {
                        from: from.clone(),
                        to: to.clone(),
                        noun: match relation {
                            ConnectionKind::LeadsTo => "an arrow",
                            ConnectionKind::Joins => "a line",
                            ConnectionKind::RefersTo => "a dashed arrow",
                            ConnectionKind::KindOf => "a hollow arrow",
                        },
                        words: pin.says.clone(),
                    });
                    continue;
                }
                Some((PinBody::Shape { shape, w, h, .. }, pin)) => {
                    let piece = Piece {
                        key: item.key.clone(),
                        kind: *shape,
                        words: pin.says.clone(),
                        x: item.x.into(),
                        y: item.y.into(),
                        w: (*w).into(),
                        h: (*h).into(),
                    };
                    bbox = shapes::bounds(&piece);
                    let phrase = shapes::the_phrase(&piece);
                    scene.pieces.push(piece);
                    phrase
                }
                Some((PinBody::Note { words, .. }, pin)) => [&pin.says, words, &item.key]
                    .into_iter()
                    .find(|s| !s.is_empty())
                    .cloned()
                    .unwrap_or_default(),
                Some((_, pin)) if !pin.says.is_empty() => pin.says.clone(),
                _ => names
                    .get(item.key.as_str())
                    .map_or(item.key.as_str(), |n| *n)
                    .into(),
            };
            scene.things.push(Thing {
                key: item.key.clone(),
                bbox,
                phrase,
            });
        }
        scene
    }
    fn pin_text_in(&self, item: &BoardItem, scene: &OnceCell<Scene>) -> Result<String, Error> {
        let pin = item.pin.as_ref().ok_or_else(|| missing(&item.key))?;
        let mut says = pin.says.clone();
        let detail = match &pin.body {
            PinBody::Picture { file } => file.clone(),
            PinBody::Note {
                words,
                file: Some(file),
            } => format!("{file}\n{words}"),
            PinBody::Note { words, .. } if words != &pin.says => words.clone(),
            PinBody::Drawing { pad, .. } => {
                let mut words = std::iter::once(&pad.caption)
                    .filter(|caption| **caption != pin.says)
                    .chain(&pad.names)
                    .chain(pad.labels.iter().map(|label| &label.text))
                    .filter(|s| !s.is_empty())
                    .cloned()
                    .collect::<Vec<_>>();
                words.extend(pad_shapes(pad));
                if words.is_empty() {
                    "Drawing".into()
                } else {
                    format!("Drawing: {}", words.join(", "))
                }
            }
            PinBody::Line { from, to, relation } => {
                let scene = scene.get_or_init(|| self.scene());
                let end = |key: &String| {
                    scene
                        .pieces
                        .iter()
                        .any(|p| p.key == *key)
                        .then(|| scene.things.iter().find(|t| t.key == *key))
                        .flatten()
                        .map_or(key.clone(), |t| t.phrase.clone())
                };
                format!("{} {} {}", end(from), relation.words(), end(to))
            }
            PinBody::Shape { .. } => {
                let scene = scene.get_or_init(|| self.scene());
                says = scene
                    .pieces
                    .iter()
                    .find(|p| p.key == item.key)
                    .map(|p| shapes::sentence(p, &scene.pieces, &scene.things, &scene.links))
                    .unwrap_or_default();
                String::new()
            }
            _ => String::new(),
        };
        let mut words = vec![item.key.clone(), says, detail];
        if let Some(agent) = &pin.agent {
            words.push(format!("From {agent}"));
        }
        words.retain(|s| !s.is_empty());
        Ok(format!(
            "{} ({DIR}/{})",
            words.join(" — "),
            pin_file(&item.key)?
        ))
    }
    pub(crate) fn pins_text(&self, at: &str) -> Result<String, Error> {
        let place = self.board_place(at)?;
        if place.pin.is_some() {
            return self.pin_text(place);
        }
        let scene = OnceCell::new();
        let element = self.element(&place.key)?;
        let mut lines = vec![format!("{} — {}", place.key, element.text)];
        if let Some(who) = &element.author {
            let name = match who {
                PlanAuthor::Person => "person",
                PlanAuthor::Helper => "helper",
                PlanAuthor::Agent { agent } => agent,
            };
            lines.push(format!("By: {name}"));
        }
        for item in self
            .board
            .items
            .values()
            .filter(|i| i.part.as_deref() == Some(&place.key))
        {
            if item.pin.is_some() {
                lines.push(self.pin_text_in(item, &scene)?);
            }
        }
        for block in self
            .part_blocks(&place.key)
            .filter(|b| b.element.key != place.key)
        {
            lines.push(block.raw.trim_end().to_owned());
        }
        for pic in &self.element(&place.key)?.pictures {
            lines.push(format!("{} ({})", pic.sentence, pic.file));
        }
        let belongs = |key: &str| {
            key == place.key
                || self.board.items.get(key).and_then(|i| i.part.as_deref()) == Some(&place.key)
        };
        let name = |key: &str| {
            let shape = scene
                .get_or_init(|| self.scene())
                .pieces
                .iter()
                .find(|p| p.key == key)
                .map(shapes::the_phrase);
            shape
                .or_else(|| {
                    self.board
                        .items
                        .get(key)
                        .and_then(|i| i.pin.as_ref())
                        .map(|p| p.says.clone())
                })
                .or_else(|| self.element(key).ok().map(|e| e.name.clone()))
                .unwrap_or_else(|| key.into())
        };
        for pin in self.board.items.values().filter_map(|i| i.pin.as_ref()) {
            if let PinBody::Line { from, to, relation } = &pin.body
                && (belongs(from) || belongs(to))
            {
                let mut sentence = format!("{} {} {}", name(from), relation.words(), name(to));
                if !pin.says.is_empty() {
                    sentence.push_str(": ");
                    sentence.push_str(&pin.says);
                }
                lines.push(sentence);
            }
        }
        Ok(lines.join("\n"))
    }
    pub(crate) fn join(&self, args: JoinBoard, who: PlanAuthor) -> Result<String, Error> {
        self.check(Some(args.if_rev))?;
        let body = PinBody::Line {
            from: self.board_place(&args.from)?.key.clone(),
            to: self.board_place(&args.to)?.key.clone(),
            relation: args.relation,
        };
        self.add_pin(body, args.says, who, (0, 0), None)
    }
    /// Take a pin or a note off the board with its file and its place.
    pub(super) fn remove_pin(&self, key: &str, who: &PlanAuthor) -> Result<WriteReceipt, Error> {
        let joined = |i: &&BoardItem| {
            i.part.as_deref() == Some(key)
                || matches!(i.pin.as_ref().map(|p| &p.body),
                    Some(PinBody::Line { from, to, .. }) if from == key || to == key)
        };
        if let Some(other) = self.board.items.values().find(joined) {
            return Err(Error::new(
                Code::Conflict,
                format!("{} still belongs to {key}. Remove it first.", other.key),
            ));
        }
        self.edit_board_by(vec![], vec![key.into()], record::actor(who), None)
            .map(|(_, receipt)| receipt)
    }
    pub(crate) fn pin_at(&self, args: PinAt, who: PlanAuthor) -> Result<String, Error> {
        self.check(Some(args.if_rev))?;
        nonblank("sentence", &args.says)?;
        let at = self.board_place(&args.at)?;
        let (x, y) = self.board.beside(at)?;
        let body = if let Some(file) = args.file {
            let src = Path::new(&file);
            let ext = src
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_lowercase();
            if extension(&ext).is_ok() {
                let private = match &self.draft_root {
                    Some(draft) => draft.join("uploads"),
                    None => assets::standalone(&self.root, true)?.ok_or_else(conflict)?,
                };
                PinBody::Picture {
                    file: keep_image(&private, src, &ext)?,
                }
            } else {
                PinBody::Note {
                    words: text_file(src)?,
                    file: src.file_name().and_then(|n| n.to_str()).map(str::to_owned),
                }
            }
        } else {
            PinBody::Note {
                words: nonblank("note", &args.words)?.into(),
                file: None,
            }
        };
        let part = if at.key.starts_with("part/") {
            Some(at.key.clone())
        } else {
            at.part.clone()
        };
        let picture = match &body {
            PinBody::Picture { file } => Some(file.clone()),
            _ => None,
        };
        let key = self.add_pin(body, args.says, who, (x, y), part)?;
        if let Some(file) = picture {
            load_asset(&self.root, self.draft_root.as_deref(), &file)?;
        }
        Ok(key)
    }
    fn add_pin(
        &self,
        body: PinBody,
        says: String,
        who: PlanAuthor,
        (x, y): (i32, i32),
        part: Option<String>,
    ) -> Result<String, Error> {
        let key = format!("pin/{}", BoardId::mint().uuid());
        let actor = record::actor(&who).to_owned();
        let agent = match &who {
            PlanAuthor::Agent { agent } => Some(agent.clone()),
            _ => None,
        };
        self.edit_board_by(
            vec![BoardItem {
                key: key.clone(),
                x,
                y,
                part,
                by_person: None,
                pin: Some(BoardPin {
                    author: Some(who),
                    placed_by_person: None,
                    says,
                    agent,
                    body,
                }),
            }],
            vec![],
            &actor,
            None,
        )?;
        Ok(key)
    }
    #[cfg(test)]
    pub(super) fn edit_board_plan(
        &self,
        action: Option<BoardAction>,
        put: Vec<BoardItem>,
        remove: Vec<String>,
        edits: Vec<PlanEdit>,
        order: &[String],
    ) -> Result<Option<BoardId>, Error> {
        self.board_action(action, put, remove, edits, order, &PlanAuthor::Person)
            .map(|pair| pair.0)
    }

    pub(crate) fn write_board(
        &self,
        a: EditBoard,
        author: &PlanAuthor,
    ) -> Result<WriteReceipt, Error> {
        self.check(Some(a.if_rev))?;
        self.board_action(
            a.action,
            a.put,
            a.remove,
            a.plan.unwrap_or_default(),
            a.restore_order.as_deref().unwrap_or_default(),
            author,
        )
        .map(|(action_id, mut receipt)| {
            receipt.action_id = action_id;
            receipt
        })
    }

    fn board_action(
        &self,
        action: Option<BoardAction>,
        mut put: Vec<BoardItem>,
        remove: Vec<String>,
        mut edits: Vec<PlanEdit>,
        order: &[String],
        author: &PlanAuthor,
    ) -> Result<(Option<BoardId>, WriteReceipt), Error> {
        for item in &mut put {
            if let Some(pin) = &mut item.pin {
                pin.author = Some(author.clone());
            }
            // Only the person's own drag frees an entry from its part's card.
            if *author != PlanAuthor::Person || item.by_person != Some(true) {
                item.by_person = None;
            }
        }
        for edit in &mut edits {
            if let PlanEdit::Write { element, .. } = edit {
                element.author = Some(author.clone());
            }
        }
        let who = record::actor(author);
        if edits.is_empty() {
            return self.edit_board_by(put, remove, who, action);
        }
        // Prepare every plan file and board position against the same revision.
        // A refusal on the last pin must leave the first part in place.
        let mut plan = self.clone();
        let removed: BTreeSet<_> = edits
            .iter()
            .filter_map(|e| match e {
                PlanEdit::Remove { at } => Some(at.clone()),
                _ => None,
            })
            .collect();
        // Refuse an undo if a later edit attached new work to the copied part.
        for e in plan
            .blocks()
            .map(|b| &b.element)
            .filter(|e| !removed.contains(&e.key))
        {
            let owner = match &e.body {
                ElementBody::Step { part }
                | ElementBody::State { part }
                | ElementBody::Package { part, .. } => Some(part),
                ElementBody::Look { at, .. } | ElementBody::Decision { at } => at.as_ref(),
                ElementBody::Question { at, .. } => Some(at),
                _ => None,
            };
            if owner.is_some_and(|k| removed.contains(k)) {
                return Err(conflict());
            }
        }
        let deleted: BTreeSet<_> = removed.iter().chain(&remove).collect();
        for i in plan
            .board
            .items
            .values()
            .filter(|i| !deleted.contains(&i.key))
        {
            if i.part.as_ref().is_some_and(|k| deleted.contains(k))
                || matches!(i.pin.as_ref().map(|p| &p.body),Some(PinBody::Line {from,to,..}) if deleted.contains(from) || deleted.contains(to))
            {
                return Err(conflict());
            }
        }
        let mut transfer = transfer::Transfer::new(std::mem::take(&mut plan.docs), order);
        let mut plan_rows = Vec::new();
        for edit in &edits {
            plan_rows.push(transfer.apply(self, edit)?);
        }
        let (docs, changed) = transfer.finish();
        plan.docs = docs;
        let originals: BTreeMap<_, _> = self
            .docs
            .iter()
            .map(|doc| (doc.file.as_str(), doc))
            .collect();
        let mut writes = vec![];
        for doc in plan.docs.iter().filter(|doc| changed.contains(&doc.file)) {
            writes.push(files::Replacement {
                path: self.document(&doc.file)?,
                before: originals.get(doc.file.as_str()).map(|old| old.raw()),
                after: (!doc.blocks.is_empty() || !doc.head.is_empty()).then(|| doc.raw()),
            });
        }
        let mut history = self.challenges.clone();
        let mut seals = self.seals.clone();
        for edit in &edits {
            if let PlanEdit::Write { element, .. } = edit {
                history.accept(element, author);
            }
        }
        for key in &removed {
            history.forget(key);
            seals.remove(key);
        }
        self.challenges.replacement(self, &history, &mut writes)?;
        if seals != self.seals {
            writes.push(self.seal_file(&seals)?);
        }
        writes.extend(crate::registry::written_entries(
            &self.root, &self.root, &edits, None,
        )?);
        plan.board.sync_cards(&plan.docs)?;
        let (next, mut rows) = plan.board_with(put, remove, who)?;
        for row in &mut plan_rows {
            row.who = who.into();
        }
        rows.extend(plan_rows);
        self.board.replacements(&self.root, &next, &mut writes)?;
        self.promote_record(&mut writes)?;
        self.record_board(writes, rows, action)
    }

    fn edit_board_by(
        &self,
        put: Vec<BoardItem>,
        remove: Vec<String>,
        who: &str,
        action: Option<BoardAction>,
    ) -> Result<(Option<BoardId>, WriteReceipt), Error> {
        let (next, rows) = self.board_with(put, remove, who)?;
        let mut writes = Vec::new();
        self.board.replacements(&self.root, &next, &mut writes)?;
        if !writes.is_empty() {
            self.promote_record(&mut writes)?;
        }
        self.record_board(writes, rows, action)
    }

    fn record_board(
        &self,
        mut writes: Vec<files::Replacement>,
        mut rows: Vec<ProjectRecord>,
        action: Option<BoardAction>,
    ) -> Result<(Option<BoardId>, WriteReceipt), Error> {
        if let Some(action) = action {
            let count = rows.iter().map(|r| &r.place).collect::<BTreeSet<_>>().len();
            if let Some(first) = rows.first_mut() {
                first.action = match action {
                    BoardAction::Paste => "pasted",
                    BoardAction::Drop => "dropped",
                    BoardAction::Cut => "cut",
                    BoardAction::Duplicate => "duplicated",
                }
                .into();
                if count > 1 {
                    first.thing = format!("{} and {} more", first.thing, count - 1);
                }
                first.decision = false;
                rows.truncate(1);
            }
        }
        let id = if let Some(row) = rows.first().filter(|row| row.who == "you") {
            self.issue_ticket(&mut writes, row, BoardDirection::Undo)?
        } else {
            None
        };
        let row = rows
            .into_iter()
            .next()
            .unwrap_or_else(|| record::line("you", "Select", "wrote", "Board", "board"));
        let receipt = self.commit_written(writes, row)?;
        Ok((id, receipt))
    }

    fn board_with(
        &self,
        put: Vec<BoardItem>,
        remove: Vec<String>,
        who: &str,
    ) -> Result<(Board, Vec<ProjectRecord>), Error> {
        let elements: BTreeMap<_, _> = self
            .blocks()
            .map(|b| (b.element.key.as_str(), &b.element))
            .collect();
        let element = |key: &str| elements.get(key).copied().ok_or_else(|| missing(key));
        let mut rows = vec![];
        let describe = |i: &BoardItem, verb| {
            let kind_noun = match i.pin.as_ref() {
                Some(BoardPin {
                    says,
                    body: PinBody::Shape { shape, .. },
                    ..
                }) if says.is_empty() => shapes::noun_title(*shape),
                _ => String::new(),
            };
            let (tool, thing) = if let Some(pin) = &i.pin {
                (
                    match pin.body {
                        PinBody::Line { .. } => "Connection",
                        PinBody::Other => "Pin",
                        PinBody::Note { .. } => "Note",
                        PinBody::Picture { .. } => "Picture",
                        PinBody::Drawing { .. } | PinBody::Shape { .. } => "Pen",
                    },
                    if kind_noun.is_empty() {
                        pin.says.as_str()
                    } else {
                        kind_noun.as_str()
                    },
                )
            } else {
                (
                    "Select",
                    element(&i.key).map_or(i.key.as_str(), |e| e.name.as_str()),
                )
            };
            let mut row = record::line(
                who,
                tool,
                verb,
                if thing.is_empty() { tool } else { thing },
                &i.key,
            );
            if let Some(pin) = &i.pin
                && pin.placed_by_person == Some(true)
                && let Some(speaker) = &pin.agent
            {
                row.thing = format!("{} (from {speaker})", row.thing);
            }
            row
        };
        let mut next = self.board.clone();
        for key in remove {
            pin_file(&key)?;
            if let Some(old) = next.items.remove(&key) {
                rows.push(describe(&old, "removed"));
            }
        }
        let explicit: BTreeSet<_> = put.iter().map(|i| i.key.clone()).collect();
        let moves: BTreeMap<_, _> = put
            .iter()
            .filter(|i| i.pin.is_none())
            .filter_map(|card| {
                let old = self.board.items.get(&card.key)?;
                Some((
                    &card.key,
                    (
                        i64::from(card.x) - i64::from(old.x),
                        i64::from(card.y) - i64::from(old.y),
                    ),
                ))
            })
            .collect();
        for child in next
            .items
            .values_mut()
            .filter(|i| !explicit.contains(&i.key))
        {
            if let Some((dx, dy)) = child.part.as_ref().and_then(|part| moves.get(part)) {
                (child.x, child.y) = position(i64::from(child.x) + dx, i64::from(child.y) + dy)
                    .ok_or_else(|| position_error(&child.key))?;
            }
        }
        for i in put {
            if i.x.unsigned_abs() > 10_000_000 || i.y.unsigned_abs() > 10_000_000 {
                return Err(invalid("Board position is out of range."));
            }
            if let Some(p) = &i.pin {
                pin_file(&i.key)?;
                if let PinBody::Picture { file } = &p.body {
                    let path = files::path(&self.root, file)?;
                    if !path.is_file()
                        && pending_asset(&self.root, self.draft_root.as_deref(), file)?.is_none()
                    {
                        return Err(missing(file));
                    }
                }
                if let PinBody::Drawing { width, .. } = &p.body
                    && !(1..=10_000_000).contains(width)
                {
                    return Err(invalid("The drawing needs a board width."));
                }
                if let PinBody::Note { words, .. } = &p.body {
                    nonblank("note", words)?;
                }
                if let PinBody::Shape {
                    shape,
                    w,
                    h,
                    color,
                    weight,
                } = &p.body
                {
                    let stroke = shapes::is_stroke(*shape);
                    if (stroke && *w == 0 && *h == 0)
                        || (!stroke && (*w < 1 || *h < 1))
                        || w.unsigned_abs() > 100_000
                        || h.unsigned_abs() > 100_000
                    {
                        return Err(invalid("A shape needs a size on the board."));
                    }
                    if !sketch_color(color) {
                        return Err(invalid("A shape's colour is a sketch colour or #rrggbb."));
                    }
                    if !(1..=3).contains(weight) {
                        return Err(invalid("A shape's weight is 1, 2 or 3."));
                    }
                    if p.says.chars().count() > 2000 {
                        return Err(invalid("A shape's words are at most 2000 characters."));
                    }
                }
            } else if !matches!(
                element(&i.key)?.body,
                ElementBody::Purpose | ElementBody::Part
            ) || i.part.is_some()
            {
                return Err(invalid("Only a part or purpose has a board card."));
            }
            if let Some(part) = &i.part
                && element(part)?.body != ElementBody::Part
            {
                return Err(invalid("Attach a pin to a part."));
            }
            let old = self.board.items.get(&i.key);
            if old != Some(&i) {
                let verb = match old {
                    None => "added",
                    Some(old)
                        if (old.x, old.y, &old.part, old.by_person)
                            != (i.x, i.y, &i.part, i.by_person) =>
                    {
                        "moved"
                    }
                    _ => "changed",
                };
                rows.push(describe(&i, verb));
            }
            next.items.insert(i.key.clone(), i);
        }
        let ends: BTreeSet<_> = next
            .items
            .values()
            .filter(|i| !matches!(i.pin.as_ref().map(|p| &p.body), Some(PinBody::Line { .. })))
            .map(|i| i.key.clone())
            .collect();
        for key in &explicit {
            if let Some(PinBody::Line { from, to, .. }) = next
                .items
                .get(key)
                .and_then(|i| i.pin.as_ref())
                .map(|p| &p.body)
                && (!ends.contains(from) || !ends.contains(to) || from == to)
            {
                return Err(invalid(
                    "A connection needs two different things on the board.",
                ));
            }
        }
        next.items.retain(|_,i|!matches!(i.pin.as_ref().map(|p|&p.body),Some(PinBody::Line{from,to,..}) if !ends.contains(from)||!ends.contains(to)||from==to));
        Ok((next, rows))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn transferring_three_hundred_parts_copies_each_markdown_block_a_bounded_number_of_times() {
        let root = crate::plan::review_tests::Folder::new();
        let keys: Vec<_> = (0..300).map(|i| format!("part/clock-{i}")).collect();
        let write = |key: &String| PlanEdit::Write {
            element: PlanElement {
                author: None,
                key: key.clone(),
                name: key.clone(),
                text: "Read time.".into(),
                body: ElementBody::Part,
                pictures: vec![],
            },
            after: None,
        };
        for action in [BoardAction::Paste, BoardAction::Cut, BoardAction::Drop] {
            let plan = Plan::load(&root.0).unwrap();
            let edits = if action == BoardAction::Cut {
                keys.iter()
                    .rev()
                    .map(|at| PlanEdit::Remove { at: at.clone() })
                    .collect()
            } else {
                keys.iter().map(write).collect()
            };
            files::BLOCK_COPIES.set(0);
            let order = if action == BoardAction::Drop {
                keys.as_slice()
            } else {
                &[]
            };
            plan.edit_board_plan(Some(action), vec![], vec![], edits, order)
                .unwrap();
            assert!(
                files::BLOCK_COPIES.get() <= 4 * (keys.len() + 1),
                "{action:?} copied {} blocks",
                files::BLOCK_COPIES.get()
            );
            let saved = Plan::load(&root.0).unwrap();
            let actual: Vec<_> = saved
                .blocks()
                .filter(|b| b.element.body == ElementBody::Part)
                .map(|b| b.element.key.clone())
                .collect();
            if action == BoardAction::Cut {
                assert!(actual.is_empty());
            } else {
                assert_eq!(actual, keys);
            }
        }
    }

    #[test]
    fn restoring_between_survivors_preserves_file_order_anchors_and_unrelated_words() {
        let root = crate::plan::review_tests::Folder::new();
        let path = root.0.join(DIR).join("parts.md");
        let untouched = "## D\nKey: part/d\n\nKeep my exact wording.  \n";
        fs::write(
            &path,
            format!("# Parts\n\n## A\nKey: part/a\n\nStart.\n\n{untouched}"),
        )
        .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        let add = |key: &str, after: Option<&str>| PlanEdit::Write {
            element: PlanElement {
                author: None,
                key: key.into(),
                name: key.into(),
                text: "Added.".into(),
                body: ElementBody::Part,
                pictures: vec![],
            },
            after: after.map(str::to_owned),
        };
        let order = ["part/a", "part/b", "part/c", "part/d"].map(str::to_owned);
        let edits = vec![
            add("part/c", None),
            add("part/b", None),
            add("part/e", Some("part/b")),
        ];
        plan.edit_board_plan(Some(BoardAction::Drop), vec![], vec![], edits, &order)
            .unwrap();
        let saved = Plan::load(&root.0).unwrap();
        assert_eq!(
            saved
                .blocks()
                .filter(|b| b.element.body == ElementBody::Part)
                .map(|b| b.element.key.as_str())
                .collect::<Vec<_>>(),
            ["part/a", "part/b", "part/e", "part/c", "part/d"]
        );
        assert!(fs::read_to_string(&path).unwrap().ends_with(untouched));
        let before = saved.rev;
        let edits = vec![add("part/f", None), add("part/g", Some("part/missing"))];
        assert!(
            saved
                .edit_board_plan(Some(BoardAction::Paste), vec![], vec![], edits, &[])
                .is_err()
        );
        assert_eq!(Plan::load(&root.0).unwrap().rev, before);
    }

    #[test]
    fn three_column_layout_leaves_the_same_clearance_around_moved_and_overlapping_cards() {
        let mut board = Board::default();
        let mut cols = Columns::default();
        for (n, (x, y, w, h)) in [
            (-50, -70, 216, 150),
            (275, 10, 254, 230),
            (285, 210, 200, 99),
            (610, 600, 216, 366),
            (0, 300, 900, 25),
        ]
        .into_iter()
        .enumerate()
        {
            let key = format!("part/p{n}");
            let item = BoardItem {
                key: key.clone(),
                x,
                y,
                part: None,
                by_person: None,
                pin: None,
            };
            board.card_sizes.insert(key.clone(), (w, h));
            cols.occupy(0, &item, (w, h));
            board.items.insert(key, item);
        }
        for i in 0..3 {
            for y in -100..1100 {
                for h in [40, 84, 238] {
                    assert_eq!(cols.free(i, y, h), board.free(i as i32 * 290, y, 254, h));
                }
            }
        }
    }
    #[test]
    fn a_pin_at_the_edge_can_still_move_with_its_part_and_reopen() {
        let root = crate::plan::review_tests::Folder::new();
        let dir = root.0.join(DIR);
        fs::write(
            dir.join("parts.md"),
            "## Clock\nKey: part/clock\n\nClock.\n",
        )
        .unwrap();
        fs::create_dir_all(dir.join("board/pins")).unwrap();
        fs::write(dir.join("board/places.jsonl"), "{\"key\":\"part/clock\",\"x\":0,\"y\":0}\n{\"key\":\"pin/edge\",\"part\":\"part/clock\",\"x\":9999999,\"y\":0}\n").unwrap();
        fs::write(
            dir.join("board/pins/edge.json"),
            r#"{"says":"Edge","body":{"kind":"note","words":"Edge"}}"#,
        )
        .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        let mut card = plan.board.items["part/clock"].clone();
        card.x = 10;
        plan.edit_board_plan(None, vec![card], vec![], vec![], &[])
            .unwrap();
        assert_eq!(
            Plan::load(&root.0).unwrap().board.items["pin/edge"].x,
            10_000_009
        );
    }
    #[test]
    fn only_the_persons_drag_frees_an_entry_from_its_part() {
        let root = crate::plan::review_tests::Folder::new();
        let dir = root.0.join(DIR);
        fs::write(
            dir.join("parts.md"),
            "## Clock\nKey: part/clock\n\nClock.\n",
        )
        .unwrap();
        fs::create_dir_all(dir.join("board/pins")).unwrap();
        fs::write(dir.join("board/places.jsonl"), "{\"key\":\"part/clock\",\"x\":0,\"y\":0}\n{\"key\":\"pin/note\",\"part\":\"part/clock\",\"x\":0,\"y\":200}\n").unwrap();
        fs::write(
            dir.join("board/pins/note.json"),
            r#"{"says":"Keep the clock in view.","body":{"kind":"note","words":"Keep the clock in view."}}"#,
        )
        .unwrap();
        let places = || fs::read_to_string(dir.join("board/places.jsonl")).unwrap();
        let plan = Plan::load(&root.0).unwrap();
        assert_eq!(plan.board.items["pin/note"].by_person, None);
        let mut note = plan.board.items["pin/note"].clone();
        (note.x, note.by_person) = (400, Some(true));
        plan.edit_board_plan(None, vec![note], vec![], vec![], &[])
            .unwrap();
        assert!(
            places().contains(
                r#"{"key":"pin/note","x":400,"y":200,"part":"part/clock","by_person":true}"#
            ),
            "{}",
            places()
        );
        let plan = Plan::load(&root.0).unwrap();
        let free = plan.board.items["pin/note"].clone();
        assert_eq!((free.x, free.by_person), (400, Some(true)));
        // An agent's write of the same entry docks it under its part again.
        plan.board_action(
            None,
            vec![free],
            vec![],
            vec![],
            &[],
            &PlanAuthor::Agent {
                agent: "codex".into(),
            },
        )
        .unwrap();
        assert_eq!(
            Plan::load(&root.0).unwrap().board.items["pin/note"].by_person,
            None
        );
        assert!(!places().contains("by_person"), "{}", places());
    }
}
