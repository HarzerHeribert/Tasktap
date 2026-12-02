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

/// “Same page”: what stands on each part's canvas besides its pins, by key, each with its part's key.
#[derive(Default)]
pub(super) struct Canvases {
    /// Every part's key.
    pub parts: BTreeSet<String>,
    /// The boards inside parts that are no pin: the boards the app draws (`flow/<part>`, `flow/<part>/<flow>`,
    /// `states/<part>`, `architecture/<part>`), each proof by its key, and each picture as `picture/<file>`.
    pub boards: BTreeMap<String, String>,
    /// The entries that belong to a part through their part or `At`: one may stand on the part's canvas as a
    /// title, or as a node the person dragged.
    pub entries: BTreeMap<String, String>,
    /// Every element's key, also of entries that belong to no part.
    elements: BTreeSet<String>,
}

/// The part a board item belongs to: the part whose canvas holds it, or the part its pin docks under.
pub(crate) fn owner(item: &BoardItem) -> Option<&str> {
    item.scope.as_deref().or(item.part.as_deref())
}

fn owner_string(item: &BoardItem) -> Option<&String> {
    item.scope.as_ref().or(item.part.as_ref())
}

/// The kinds of entry that may stand as a title: a decision and an assumption.
pub(super) fn title_kind(body: &ElementBody) -> bool {
    matches!(
        body,
        ElementBody::Decision { .. } | ElementBody::Assumption { .. }
    )
}

/// The key of the board the app draws for a kind of entries of a part (`flow`, `states`, `architecture`):
/// `<kind>/<part's slug>`.
pub(super) fn drawn_key(kind: &str, part: &str) -> String {
    format!("{kind}/{}", part.strip_prefix("part/").unwrap_or(part))
}
/// The key of a named flow's board: `flow/<part's slug>/<flow's slug>`.
pub(super) fn flow_key(part: &str, flow: &str) -> String {
    format!("{}/{}", drawn_key("flow", part), files::slug(flow))
}

impl Canvases {
    pub fn of<'a>(docs: impl IntoIterator<Item = &'a Doc>) -> Self {
        let elements: BTreeMap<&str, &PlanElement> = docs
            .into_iter()
            .flat_map(|d| &d.blocks)
            .map(|b| (b.element.key.as_str(), &b.element))
            .collect();
        let mut canvases = Self::default();
        for (key, e) in &elements {
            canvases.elements.insert((*key).to_owned());
            if e.body == ElementBody::Part {
                canvases.parts.insert((*key).to_owned());
            }
            // The chain of parents ends at a part, at an entry without one, or at a cycle an outside edit left.
            let mut chain = BTreeSet::new();
            let mut at = *e;
            let part = loop {
                if at.body == ElementBody::Part {
                    break Some(at.key.clone());
                }
                if !chain.insert(at.key.as_str()) {
                    break None;
                }
                match challenge::parent(&at.body).and_then(|p| elements.get(p)) {
                    Some(parent) => at = parent,
                    None => break None,
                }
            };
            let Some(part) = part else {
                continue;
            };
            // A picture on the part or on one of its entries is a mock board on the part's canvas.
            for pic in &e.pictures {
                canvases
                    .boards
                    .entry(format!("picture/{}", pic.file))
                    .or_insert_with(|| part.clone());
            }
            if part == *key {
                continue;
            }
            canvases.entries.insert((*key).to_owned(), part.clone());
            let board = match &e.body {
                ElementBody::Step {
                    part, flow: None, ..
                } => drawn_key("flow", part),
                ElementBody::Step {
                    part,
                    flow: Some(flow),
                    ..
                } => flow_key(part, flow),
                ElementBody::State { part, .. } => drawn_key("states", part),
                ElementBody::Component { part, .. } => drawn_key("architecture", part),
                ElementBody::Proof { .. } | ElementBody::Choice { .. } => (*key).to_owned(),
                _ => continue,
            };
            canvases.boards.insert(board, part);
        }
        canvases
    }
    /// Whether the key names an element of the plan.
    pub fn entry(&self, key: &str) -> bool {
        self.elements.contains(key)
    }
    /// The part whose canvas holds a key: a board inside a part, or an entry of a part.
    pub fn part_of(&self, key: &str) -> Option<&String> {
        self.boards.get(key).or_else(|| self.entries.get(key))
    }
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
    /// “Same page”: the part whose canvas holds the item (`BoardItem::scope`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    scope: Option<String>,
    /// The group the item stands in on its part's canvas (`BoardItem::group`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    group: Option<String>,
    /// The entry stands as a large sentence (`BoardItem::title`).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    title: bool,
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
                scope: p.scope,
                group: p.group,
                title: p.title.then_some(true),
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
            .filter(|i| i.pin.is_none() && i.scope.is_none())
            .map(|i| (i.key.clone(), (i.x, i.y)))
            .collect();
        // A pin on the project board stores its place relative to its part's card. A scoped item's place is its own.
        for pin in board.items.values_mut().filter(|i| i.scope.is_none()) {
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
        // A docked pin stands in its part's dock, which the part's card size includes. A scoped item stands on
        // its part's canvas, which the window lays out: it takes no room on the project board.
        if docked(item) || item.scope.is_some() {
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
        let docs: Vec<&Doc> = docs.into_iter().collect();
        let canvases = Canvases::of(docs.iter().copied());
        let keys: Vec<_> = docs
            .iter()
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
        // Only the docks under the project board's cards take room on it.
        let mut pins = BTreeMap::<String, i32>::new();
        for part in self
            .items
            .values()
            .filter(|i| docked(i) && i.scope.is_none())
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
        // “Same page”: a board the app draws, a proof, a picture and an entry of a part keep the place the person
        // gave them inside that part while they exist. A title on the project board stays while its entry does.
        let kept = |key: &String, item: &BoardItem| {
            key.starts_with("pin/")
                || match &item.scope {
                    None => {
                        current.contains(key)
                            || (item.title == Some(true)
                                && (canvases.entry(key) || key.starts_with("challenge/")))
                    }
                    Some(part) => {
                        canvases.parts.contains(part)
                            && (canvases.boards.get(key) == Some(part)
                                || canvases.entries.get(key) == Some(part)
                                || key.starts_with("challenge/"))
                    }
                }
        };
        let old: BTreeSet<_> = self
            .items
            .iter()
            .filter(|(k, i)| !kept(k, i))
            .map(|(k, _)| k.clone())
            .collect();
        self.items.retain(|k,i| !old.contains(k) && !matches!(i.pin.as_ref().map(|p| &p.body),Some(PinBody::Line{from,to,..}) if old.contains(from)||old.contains(to)));
        // A tie to a board the app no longer draws goes with it.
        let ends: BTreeSet<String> = self.items.keys().cloned().collect();
        let end = |key: &String| {
            ends.contains(key) || current.contains(key) || canvases.boards.contains_key(key)
        };
        self.items.retain(|_, i| !matches!(i.pin.as_ref().map(|p| &p.body), Some(PinBody::Line { from, to, .. }) if !end(from) || !end(to)));
        for i in self.items.values_mut() {
            if i.part.as_ref().is_some_and(|p| old.contains(p)) {
                i.part = None;
            }
            // A part that went leaves its canvas's pins on the project board, where they were.
            if i.scope
                .as_ref()
                .is_some_and(|p| !canvases.parts.contains(p))
            {
                (i.scope, i.group) = (None, None);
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
                scope: None,
                group: None,
                title: None,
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
            let parent = i
                .part
                .as_ref()
                .filter(|_| i.scope.is_none())
                .and_then(|key| next.items.get(key))
                .filter(|p| p.scope.is_none());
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
                    scope: i.scope.clone(),
                    group: i.group.clone(),
                    title: i.title == Some(true),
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
        // A part's pins: those docked under its card and those on its canvas.
        for item in self
            .board
            .items
            .values()
            .filter(|i| owner(i) == Some(place.key.as_str()))
        {
            if item.pin.is_some()
                && !matches!(
                    item.pin.as_ref().map(|p| &p.body),
                    Some(PinBody::Line { .. })
                )
            {
                lines.push(self.pin_text_in(item, &scene)?);
            }
        }
        // “Same page”: the boards on the part's canvas, each in its group.
        let canvases = Canvases::of(&self.docs);
        if let Some(canvas) = self.canvases().into_iter().find(|c| c.part == place.key) {
            for board in &canvas.boards {
                lines.push(format!(
                    "Board {} ({}) in group {}",
                    board.name, board.key, board.group
                ));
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
                || self.board.items.get(key).and_then(owner) == Some(place.key.as_str())
                || canvases.boards.get(key) == Some(&place.key)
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
        // “Same page”: states, steps and components of a part are tied as entries, not as board pins.
        let elements = self.elements();
        let entry = |at: &str| {
            resolve(&elements, at).ok().filter(|e| {
                matches!(
                    e.body,
                    ElementBody::Step { .. }
                        | ElementBody::State { .. }
                        | ElementBody::Component { .. }
                )
            })
        };
        match (entry(&args.from), entry(&args.to)) {
            (Some(from), Some(to)) => return self.tie_entries(from, to, &args, &who),
            (None, None) => {}
            _ => return Err(invalid(super::canvas::KINDS)),
        }
        let canvases = Canvases::of(&self.docs);
        let (from, a) = self.tie_end(&args.from, &canvases)?;
        let (to, b) = self.tie_end(&args.to, &canvases)?;
        if a != b {
            return Err(self.across(&from, a.as_deref(), &to, b.as_deref()));
        }
        let body = PinBody::Line {
            from,
            to,
            relation: args.relation,
        };
        self.add_pin(body, args.says, who, (0, 0), None, (a, None))
    }
    /// An end of a tie between boards and its canvas: a card or pin on the board, or a board the app draws.
    fn tie_end(&self, at: &str, canvases: &Canvases) -> Result<(String, Option<String>), Error> {
        if let Some(item) = self.board.items.get(at) {
            return Ok((item.key.clone(), item.scope.clone()));
        }
        if let Some(part) = canvases.boards.get(at) {
            return Ok((at.to_owned(), Some(part.clone())));
        }
        let item = self.board_place(at)?;
        Ok((item.key.clone(), item.scope.clone()))
    }
    /// “Same page”: the plain refusal of a tie between two canvases.
    pub(super) fn across(&self, from: &str, a: Option<&str>, to: &str, b: Option<&str>) -> Error {
        let canvas = |scope: Option<&str>| match scope {
            None => "the project board".to_owned(),
            Some(part) => format!(
                "the canvas of {}",
                self.element(part).map_or(part, |e| e.name.as_str())
            ),
        };
        invalid(format!(
            "A tie stays on one canvas: {from} is on {} and {to} is on {}.",
            canvas(a),
            canvas(b)
        ))
    }
    /// “Same page”: the part a key belongs to: a part itself, an entry of a part, a board inside one, a pin at
    /// one, or a point raised at one. None for the whole project's entries.
    pub(super) fn part_of(&self, key: &str, canvases: &Canvases) -> Option<String> {
        if canvases.parts.contains(key) {
            return Some(key.to_owned());
        }
        canvases
            .part_of(key)
            .or_else(|| self.board.items.get(key).and_then(owner_string))
            .or_else(|| self.point_part(key))
            .cloned()
    }
    /// The part of a challenge point by its board key (`challenge/<uuid>`).
    fn point_part(&self, key: &str) -> Option<&String> {
        let id = key.strip_prefix("challenge/")?;
        self.challenges
            .points()
            .find(|p| p.id.uuid().to_string() == id)
            .map(|p| &p.part)
    }
    /// A group's name on an item the service writes itself.
    pub(super) fn check_group(&self, i: &BoardItem) -> Result<(), Error> {
        self.check_canvas_fields(i, &Canvases::default())
    }
    /// “Same page”: a group stands on a part's canvas and is one line; a title is a decision, an assumption, a
    /// point or a note.
    fn check_canvas_fields(&self, i: &BoardItem, canvases: &Canvases) -> Result<(), Error> {
        if let Some(group) = &i.group {
            if i.scope.is_none() {
                return Err(invalid("A group stands on a part's canvas."));
            }
            if nonblank("group", group)?.contains(['\n', '\r']) || group.trim() != group {
                return Err(invalid("A group's name is one line."));
            }
        }
        if i.title == Some(false) {
            return Err(invalid("A title is marked with true or left out."));
        }
        if i.title == Some(true) {
            let entry = match &i.pin {
                Some(pin) => matches!(pin.body, PinBody::Note { .. }),
                None => {
                    self.point_part(&i.key).is_some()
                        || (canvases.entry(&i.key)
                            && self.element(&i.key).is_ok_and(|e| title_kind(&e.body)))
                }
            };
            if !entry {
                return Err(invalid(
                    "Only a decision, an assumption, a point or a note stands as a title.",
                ));
            }
        }
        Ok(())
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
        // “Same page”: a pin at a board inside a part docks under that board; a pin at a part with a group
        // stands on the part's canvas in that group.
        let canvases = Canvases::of(&self.docs);
        let inside = canvases.boards.get(&args.at).cloned().or_else(|| {
            self.board
                .items
                .get(&args.at)
                .filter(|i| i.pin.is_some())
                .and_then(|i| i.scope.clone())
        });
        let place = match (inside, &args.group) {
            (Some(_), Some(_)) => {
                return Err(invalid(
                    "A pin docked under a board stands in that board's group: leave out --in.",
                ));
            }
            (Some(scope), None) => Some((Some(args.at.clone()), scope)),
            (None, Some(_)) => {
                let at = self.board_place(&args.at)?;
                if !canvases.parts.contains(&at.key) {
                    return Err(invalid("A group stands on a part's canvas."));
                }
                Some((None, at.key.clone()))
            }
            (None, None) => None,
        };
        let at = match &place {
            Some(_) => None,
            None => Some(self.board_place(&args.at)?),
        };
        let (x, y) = match at {
            Some(at) => self.board.beside(at)?,
            None => (0, 0),
        };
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
        let (part, scope) = match (place, at) {
            (Some((holder, scope)), _) => (holder, Some(scope)),
            (None, Some(at)) if at.key.starts_with("part/") => (Some(at.key.clone()), None),
            (None, Some(at)) => (at.part.clone(), None),
            (None, None) => (None, None),
        };
        let picture = match &body {
            PinBody::Picture { file } => Some(file.clone()),
            _ => None,
        };
        let group = args.group.filter(|_| scope.is_some() && part.is_none());
        let key = self.add_pin(body, args.says, who, (x, y), part, (scope, group))?;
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
        (scope, group): (Option<String>, Option<String>),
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
                scope,
                group,
                title: None,
                pin: Some(BoardPin {
                    author: Some(who),
                    placed_by_person: None,
                    says,
                    agent,
                    body,
                    follows: None,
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
                self.check_ground(element, author)?;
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
            if challenge::parent(&e.body).is_some_and(|k| removed.contains(k)) {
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
        let canvases = Canvases::of(&self.docs);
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
            // “Same page”: a title or a place inside a part leaves the board like a pin; a card stays.
            match self.board.items.get(&key) {
                Some(item) if item.pin.is_none() => {
                    if item.title != Some(true) && item.scope.is_none() {
                        return Err(invalid(
                            "Only a pin, a title or a place inside a part leaves the board.",
                        ));
                    }
                }
                _ => {
                    pin_file(&key)?;
                }
            }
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
            .filter(|i| !explicit.contains(&i.key) && i.scope.is_none())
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
            } else if i.part.is_some() {
                return Err(invalid("Only a part or purpose has a board card."));
            } else if let Some(scope) = &i.scope {
                if canvases.part_of(&i.key) != Some(scope) && self.point_part(&i.key) != Some(scope)
                {
                    return Err(invalid(format!(
                        "Only a board or an entry of {} stands on its canvas.",
                        element(scope)?.name
                    )));
                }
            } else if i.title != Some(true)
                && !matches!(
                    element(&i.key)?.body,
                    ElementBody::Purpose | ElementBody::Part
                )
            {
                return Err(invalid("Only a part or purpose has a board card."));
            }
            self.check_canvas_fields(&i, &canvases)?;
            if let Some(part) = &i.part
                && i.scope.is_none()
                && element(part)?.body != ElementBody::Part
            {
                return Err(invalid("Attach a pin to a part."));
            }
            let old = self.board.items.get(&i.key);
            // “Document”: a pin put among its part's pins follows the part or another pin of it.
            let follows = |i: &BoardItem| i.pin.as_ref().and_then(|p| p.follows.clone());
            if let Some(f) = follows(&i)
                && old.and_then(follows).as_ref() != Some(&f)
                && !(i.scope.is_none()
                    && i.part.as_ref().is_some_and(|part| {
                        *part == f
                            || (f != i.key
                                && next.items.get(&f).is_some_and(|o| {
                                    o.scope.is_none()
                                        && o.part.as_ref() == Some(part)
                                        && o.pin.is_some()
                                }))
                    }))
            {
                return Err(invalid(
                    "A pin follows its part or another pin of its part.",
                ));
            }
            if old != Some(&i) {
                let verb = match old {
                    None => "added",
                    Some(old)
                        if (
                            old.x,
                            old.y,
                            &old.part,
                            old.by_person,
                            &old.scope,
                            &old.group,
                        ) != (i.x, i.y, &i.part, i.by_person, &i.scope, &i.group) =>
                    {
                        "moved"
                    }
                    _ => "changed",
                };
                rows.push(describe(&i, verb));
            }
            next.items.insert(i.key.clone(), i);
        }
        // A scoped pin docks under a board of its own part: one the app draws, or another of its pins.
        for key in &explicit {
            let Some(i) = next.items.get(key) else {
                continue;
            };
            if let (Some(scope), Some(holder)) = (&i.scope, &i.part)
                && canvases.boards.get(holder) != Some(scope)
                && next.items.get(holder).and_then(|h| h.scope.as_ref()) != Some(scope)
            {
                return Err(invalid(format!(
                    "Dock a pin under a board of {}.",
                    element(scope)?.name
                )));
            }
        }
        // An end of a connection is a thing on a canvas: a card, a pin, or a board the app draws inside a part.
        let ends: BTreeMap<String, Option<String>> = next
            .items
            .values()
            .filter(|i| !matches!(i.pin.as_ref().map(|p| &p.body), Some(PinBody::Line { .. })))
            .map(|i| (i.key.clone(), i.scope.clone()))
            .chain(
                canvases
                    .boards
                    .iter()
                    .map(|(k, part)| (k.clone(), Some(part.clone()))),
            )
            .collect();
        for key in &explicit {
            let Some(item) = next.items.get(key) else {
                continue;
            };
            if let Some(PinBody::Line { from, to, .. }) = item.pin.as_ref().map(|p| &p.body) {
                let (Some(a), Some(b)) = (ends.get(from), ends.get(to)) else {
                    return Err(invalid(
                        "A connection needs two different things on the board.",
                    ));
                };
                if from == to {
                    return Err(invalid(
                        "A connection needs two different things on the board.",
                    ));
                }
                if a != b || *a != item.scope {
                    return Err(self.across(from, a.as_deref(), to, b.as_deref()));
                }
            }
        }
        next.items.retain(|_,i|!matches!(i.pin.as_ref().map(|p|&p.body),Some(PinBody::Line{from,to,..}) if !ends.contains_key(from)||!ends.contains_key(to)||from==to));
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
                scope: None,
                group: None,
                title: None,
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
    /// “Same page”: a part with two steps and two states, its card on the board.
    fn clock(root: &Path) {
        let dir = root.join(DIR);
        fs::write(dir.join("parts.md"), "# Parts\n\n## Clock\nKey: part/clock\n\nClock.\n\n## Alarm\nKey: part/alarm\n\nAlarm.\n").unwrap();
        fs::create_dir_all(dir.join("flow")).unwrap();
        fs::create_dir_all(dir.join("states")).unwrap();
        fs::write(dir.join("flow/clock.md"), "# Flow\n\n## Wind\nKey: flow/clock/wind\n\nWind it.\n\n## Read\nKey: flow/clock/read\n\nRead it.\n").unwrap();
        fs::write(dir.join("states/clock.md"), "# States\n\n## Still\nKey: states/clock/still\n\nStill.\n\n## Ticking\nKey: states/clock/ticking\n\nTicking.\n").unwrap();
        fs::create_dir_all(dir.join("board/pins")).unwrap();
        fs::write(
            dir.join("board/places.jsonl"),
            "{\"key\":\"part/clock\",\"x\":0,\"y\":0}\n",
        )
        .unwrap();
    }
    fn item(key: &str, scope: Option<&str>) -> BoardItem {
        BoardItem {
            key: key.into(),
            x: 0,
            y: 0,
            part: None,
            by_person: None,
            scope: scope.map(str::to_owned),
            group: None,
            title: None,
            pin: None,
        }
    }
    fn note(key: &str, scope: Option<&str>, part: Option<&str>) -> BoardItem {
        BoardItem {
            part: part.map(str::to_owned),
            pin: Some(BoardPin {
                author: None,
                placed_by_person: None,
                says: "Wind it daily.".into(),
                agent: None,
                body: PinBody::Note {
                    words: "Wind it daily.".into(),
                    file: None,
                },
                follows: None,
            }),
            ..item(key, scope)
        }
    }

    #[test]
    fn a_scoped_item_keeps_its_scope_group_and_title_and_takes_no_room_on_the_project_board() {
        let root = crate::plan::review_tests::Folder::new();
        clock(&root.0);
        let plan = Plan::load(&root.0).unwrap();
        // A docked pin inside the clock's canvas, under the flow the app draws, in a group, and a title.
        let mut docked = note("pin/inside", Some("part/clock"), Some("flow/clock"));
        docked.group = Some("Errors".into());
        let mut titled = note("pin/title", Some("part/clock"), None);
        titled.title = Some(true);
        let mut moved = item("flow/clock", Some("part/clock"));
        (moved.x, moved.y, moved.by_person, moved.group) =
            (900, 40, Some(true), Some("Steps".into()));
        plan.edit_board_plan(None, vec![docked, titled, moved], vec![], vec![], &[])
            .unwrap();
        let places = fs::read_to_string(root.0.join(DIR).join("board/places.jsonl")).unwrap();
        assert!(places.contains(r#"{"key":"flow/clock","x":900,"y":40,"by_person":true,"scope":"part/clock","group":"Steps"}"#), "{places}");
        assert!(places.contains(r#"{"key":"pin/inside","x":0,"y":0,"part":"flow/clock","scope":"part/clock","group":"Errors"}"#), "{places}");
        assert!(
            places.contains(r#"{"key":"pin/title","x":0,"y":0,"scope":"part/clock","title":true}"#),
            "{places}"
        );
        let plan = Plan::load(&root.0).unwrap();
        let saved = &plan.board.items["pin/inside"];
        assert_eq!(
            (
                saved.scope.as_deref(),
                saved.group.as_deref(),
                saved.part.as_deref()
            ),
            (Some("part/clock"), Some("Errors"), Some("flow/clock"))
        );
        assert_eq!(plan.board.items["pin/title"].title, Some(true));
        // The clock's card is as high as without the pin inside its canvas: scoped docks take no room above.
        assert_eq!(plan.board.card_sizes["part/clock"], (254, 40 + 22 + 22));
        // A new part is placed on the project board without regard to anything inside a canvas at (0, 0).
        assert_eq!(plan.board.size(&plan.board.items["pin/title"]), (0, 0));
        let flow = &plan.board.items["flow/clock"];
        assert_eq!((flow.x, flow.y), (900, 40));
    }

    #[test]
    fn a_board_the_app_draws_keeps_the_persons_place_while_its_entries_exist() {
        let root = crate::plan::review_tests::Folder::new();
        clock(&root.0);
        let plan = Plan::load(&root.0).unwrap();
        let mut moved = item("states/clock", Some("part/clock"));
        (moved.x, moved.by_person) = (580, Some(true));
        plan.edit_board_plan(None, vec![moved], vec![], vec![], &[])
            .unwrap();
        // Another write elsewhere keeps the place: the service knows the key.
        let plan = Plan::load(&root.0).unwrap();
        plan.apply(&PlanEdit::Write {
            element: PlanElement {
                author: None,
                key: "part/bell".into(),
                name: "Bell".into(),
                text: "Rings.".into(),
                body: ElementBody::Part,
                pictures: vec![],
            },
            after: None,
        })
        .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        assert_eq!(plan.board.items["states/clock"].x, 580);
        // The new part's card takes the third slot (the clock and the alarm have the first two): the board
        // inside the clock's canvas at (580, 0) is no obstacle on the project board.
        let bell = &plan.board.items["part/bell"];
        assert_eq!((bell.x, bell.y, bell.scope.as_deref()), (580, 0, None));
        // Without states the board is gone, and its place with it.
        plan.apply(&PlanEdit::Remove {
            at: "states/clock/still".into(),
        })
        .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        plan.apply(&PlanEdit::Remove {
            at: "states/clock/ticking".into(),
        })
        .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        assert!(!plan.board.items.contains_key("states/clock"));
    }

    #[test]
    fn a_tie_joins_two_boards_of_one_part_and_a_tie_across_canvases_is_refused() {
        let root = crate::plan::review_tests::Folder::new();
        clock(&root.0);
        let plan = Plan::load(&root.0).unwrap();
        let agent = PlanAuthor::Agent {
            agent: "codex".into(),
        };
        let key = plan
            .join(
                JoinBoard {
                    from: "flow/clock".into(),
                    to: "states/clock".into(),
                    relation: ConnectionKind::Joins,
                    says: "moves".into(),
                    if_rev: plan.rev,
                },
                agent.clone(),
            )
            .unwrap();
        let plan = Plan::load(&root.0).unwrap();
        let tie = &plan.board.items[&key];
        assert_eq!(tie.scope.as_deref(), Some("part/clock"));
        assert!(
            matches!(&tie.pin.as_ref().unwrap().body, PinBody::Line { from, to, .. } if from == "flow/clock" && to == "states/clock")
        );
        let refused = plan
            .join(
                JoinBoard {
                    from: "flow/clock".into(),
                    to: "part/alarm".into(),
                    relation: ConnectionKind::Joins,
                    says: "rings".into(),
                    if_rev: plan.rev,
                },
                agent,
            )
            .unwrap_err();
        assert_eq!(
            refused.message,
            "A tie stays on one canvas: flow/clock is on the canvas of Clock and part/alarm is on the project board."
        );
    }

    #[test]
    fn the_canvas_fields_are_refused_where_they_mean_nothing() {
        let root = crate::plan::review_tests::Folder::new();
        clock(&root.0);
        let plan = Plan::load(&root.0).unwrap();
        let refused = |put: BoardItem| {
            plan.edit_board_plan(None, vec![put], vec![], vec![], &[])
                .unwrap_err()
                .message
        };
        let mut grouped = note("pin/a", None, None);
        grouped.group = Some("Errors".into());
        assert_eq!(refused(grouped), "A group stands on a part's canvas.");
        let mut card = item("part/clock", None);
        card.title = Some(true);
        assert_eq!(
            refused(card),
            "Only a decision, an assumption, a point or a note stands as a title."
        );
        assert_eq!(
            refused(item("states/clock", Some("part/alarm"))),
            "Only a board or an entry of Alarm stands on its canvas."
        );
        assert_eq!(
            refused(note("pin/b", Some("part/alarm"), Some("flow/clock"))),
            "Dock a pin under a board of Alarm."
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
