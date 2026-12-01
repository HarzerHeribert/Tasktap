//! “Same page”, rules with a ground: were these quoted words really typed by the person? The rule proven in
//! `poc/said` (R3, about 130 lines, no model), ported from its Rust and Python with proper Unicode normalisation:
//! words are compared after NFKD without combining marks and in lower case; a word may differ by typos according
//! to its length, a negation word only by one swapped pair of letters; omission marks split the quote into
//! segments that must follow in order inside one message; every quoted word must be found and no typed word may
//! be skipped inside a segment; and a quote has at least five words of which three carry content. The rule is
//! never loosened. What matched is returned as the person's original words, as whole sentences.
use std::collections::HashSet;
use tasktap_proto::{ThoughtId, Time};
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

const MIN_TOKENS: usize = 5;
const MIN_CONTENT: usize = 3;
const MIN_SEG: usize = 2;
const STOP: &str = "a an the and or but if so to of in on at for with by from as is are was were be been am i you he she it we they me my your our their this that these those there here do does did have has had not no yes yeah okay ok well just also very too can could would should will may might must than then what which who how when where why all any some more most one";
const NEG: &[&str] = &[
    "not", "no", "never", "cant", "cannot", "dont", "doesnt", "didnt", "wont", "isnt", "arent",
    "without", "nothing", "none", "nobody", "neither", "nor", "nt",
];

/// A message the person typed: in a terminal or into the window.
#[derive(Clone, Debug)]
pub(crate) struct Typed {
    pub thought: ThoughtId,
    pub when: Time,
    pub text: String,
}

/// The person's original words that a quote matched, as whole sentences, and where they typed them.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Found {
    pub words: String,
    pub thought: ThoughtId,
    pub when: Time,
}

/// A word as compared, and the bytes of the original text it came from.
struct Token {
    word: String,
    start: usize,
    end: usize,
}

fn tokens(s: &str) -> Vec<Token> {
    let mut out: Vec<Token> = Vec::new();
    let mut current: Option<Token> = None;
    for (at, c) in s.char_indices() {
        let end = at + c.len_utf8();
        // That's is thats, don't is dont: an apostrophe joins the word around it.
        if c == '\'' || c == '\u{2019}' {
            if let Some(t) = &mut current {
                t.end = end;
            }
            continue;
        }
        for d in std::iter::once(c)
            .nfkd()
            .filter(|d| !is_combining_mark(*d))
            .flat_map(char::to_lowercase)
        {
            if d.is_alphanumeric() {
                let t = current.get_or_insert_with(|| Token {
                    word: String::new(),
                    start: at,
                    end,
                });
                t.word.push(d);
                t.end = end;
            } else if let Some(t) = current.take() {
                out.push(t);
            }
        }
    }
    out.extend(current);
    for t in &mut out {
        if t.word == "an" {
            t.word = "a".into();
        }
    }
    out
}

fn words(s: &str) -> Vec<String> {
    tokens(s).into_iter().map(|t| t.word).collect()
}

/// The quote's segments: split at `…`, at three or more dots, and at two or more dots or `…` in brackets or
/// parentheses.
fn segments(quote: &str) -> Vec<Vec<String>> {
    let cs: Vec<char> = quote.chars().collect();
    let mut parts = vec![String::new()];
    let mut i = 0;
    let dots = |from: usize| cs[from..].iter().take_while(|c| **c == '.').count();
    while i < cs.len() {
        let c = cs[i];
        if matches!(c, '[' | '(') {
            let close = if c == '[' { ']' } else { ')' };
            let mut j = i + 1;
            while j < cs.len() && cs[j].is_whitespace() {
                j += 1;
            }
            let marks = if j < cs.len() && cs[j] == '\u{2026}' {
                1
            } else {
                let n = dots(j);
                if n >= 2 { n } else { 0 }
            };
            if marks > 0 {
                let mut k = j + marks;
                while k < cs.len() && cs[k].is_whitespace() {
                    k += 1;
                }
                if k < cs.len() && cs[k] == close {
                    parts.push(String::new());
                    i = k + 1;
                    continue;
                }
            }
        }
        if c == '\u{2026}' {
            parts.push(String::new());
            i += 1;
        } else if c == '.' && dots(i) >= 3 {
            parts.push(String::new());
            i += dots(i);
        } else {
            parts.last_mut().expect("a part").push(c);
            i += 1;
        }
    }
    parts
        .iter()
        .map(|p| words(p))
        .filter(|t| !t.is_empty())
        .collect()
}

/// Optimal string alignment (Damerau) distance.
fn dist(a: &[char], b: &[char]) -> usize {
    let (la, lb) = (a.len(), b.len());
    let mut p2 = vec![0usize; lb + 1];
    let mut p1: Vec<usize> = (0..=lb).collect();
    for i in 1..=la {
        let mut cur = vec![i; lb + 1];
        for j in 1..=lb {
            let c = usize::from(a[i - 1] != b[j - 1]);
            cur[j] = (p1[j] + 1).min(cur[j - 1] + 1).min(p1[j - 1] + c);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                cur[j] = cur[j].min(p2[j - 2] + 1);
            }
        }
        p2 = p1;
        p1 = cur;
    }
    p1[lb]
}

/// The same letters with one neighbouring pair swapped.
fn swapped_pair(a: &[char], b: &[char]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let (mut x, mut y) = (a.to_vec(), b.to_vec());
    x.sort_unstable();
    y.sort_unstable();
    x == y && dist(a, b) == 1
}

/// Whether a quoted word is the typed word up to typos: one for up to six letters, two up to ten, three above;
/// at most `cap`. A negation word, and a word of two letters, may only swap a pair.
fn same_word(a: &str, b: &str, cap: usize) -> bool {
    if a == b {
        return true;
    }
    let (ac, bc): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let n = ac.len().max(bc.len());
    let tolerance = (if n <= 6 {
        1
    } else if n <= 10 {
        2
    } else {
        3
    })
    .min(cap);
    if ac.len().abs_diff(bc.len()) > tolerance {
        return false;
    }
    if NEG.contains(&a) || NEG.contains(&b) {
        return swapped_pair(&ac, &bc);
    }
    if n <= 2 {
        return n == 2 && swapped_pair(&ac, &bc);
    }
    dist(&ac, &bc) <= tolerance
}

/// Unmatched quote words, skipped typed words, and where the window starts.
type Cell = (u32, u32, usize);

fn better(c: Cell, best: Option<Cell>) -> bool {
    match best {
        None => true,
        Some(b) => (c.0 + c.1, c.0) < (b.0 + b.1, b.0),
    }
}

/// The best window of the typed words `s` for the quoted words `q`: unmatched quote words, skipped typed words,
/// and the window's first and one-past-last typed word.
fn align(q: &[String], s: &[String]) -> Option<(u32, u32, usize, usize)> {
    let (m, n) = (q.len(), s.len());
    if m == 0 || n == 0 {
        return None;
    }
    let chars = |t: &String| t.chars().count();
    let mut hist: Vec<Vec<Cell>> = vec![(0..=n).map(|j| (0, 0, j)).collect()];
    for i in 1..=m {
        let mut cur: Vec<Cell> = vec![(i as u32, 0, 0); n + 1];
        for j in 1..=n {
            let mut best: Option<Cell> = None;
            let p = hist[i - 1][j - 1];
            let c = if same_word(&q[i - 1], &s[j - 1], 3) {
                p
            } else {
                (p.0 + 1, p.1, p.2)
            };
            if better(c, best) {
                best = Some(c);
            }
            let p = hist[i - 1][j];
            let c = (p.0 + 1, p.1, p.2);
            if better(c, best) {
                best = Some(c);
            }
            let p = cur[j - 1];
            let c = (p.0, p.1 + 1, p.2);
            if better(c, best) {
                best = Some(c);
            }
            // One quoted word for two typed ones (re concile), and two quoted words for one typed (a bout).
            if j >= 2
                && (chars(&s[j - 2]) + chars(&s[j - 1])).abs_diff(chars(&q[i - 1])) <= 3
                && same_word(&q[i - 1], &format!("{}{}", s[j - 2], s[j - 1]), 1)
            {
                let c = hist[i - 1][j - 2];
                if better(c, best) {
                    best = Some(c);
                }
            }
            if i >= 2
                && (chars(&q[i - 2]) + chars(&q[i - 1])).abs_diff(chars(&s[j - 1])) <= 3
                && same_word(&format!("{}{}", q[i - 2], q[i - 1]), &s[j - 1], 1)
            {
                let c = hist[i - 2][j - 1];
                if better(c, best) {
                    best = Some(c);
                }
            }
            cur[j] = best.expect("a cell");
        }
        hist.push(cur);
    }
    let row = &hist[m];
    let mut bj = 1;
    for j in 1..=n {
        if (row[j].0 + row[j].1, j) < (row[bj].0 + row[bj].1, bj) {
            bj = j;
        }
    }
    Some((row[bj].0, row[bj].1, row[bj].2, bj))
}

fn prefix(t: &str) -> String {
    t.chars().take(3).collect()
}

/// Whether a quote is long enough to be checked: five words, three of them carrying content, and two in each
/// segment.
fn long_enough(segs: &[Vec<String>]) -> bool {
    let stop: HashSet<&str> = STOP.split(' ').collect();
    let total: usize = segs.iter().map(Vec::len).sum();
    let content = segs
        .iter()
        .flatten()
        .filter(|t| t.chars().count() > 2 && !stop.contains(t.as_str()))
        .count();
    total >= MIN_TOKENS && content >= MIN_CONTENT && segs.iter().all(|s| s.len() >= MIN_SEG)
}

/// The person's words in a message: only what stands inside Tasktap's `<persons_words>` wrapper where the message
/// has one, never a `<pasted_content>` block. Each wrapper is a message of its own.
pub(crate) fn persons_words(text: &str) -> Vec<String> {
    const OPEN: &str = "<persons_words>";
    const CLOSE: &str = "</persons_words>";
    let mut inside = vec![];
    let mut rest = text;
    while let Some(at) = rest.find(OPEN) {
        let after = &rest[at + OPEN.len()..];
        let end = after.find(CLOSE).unwrap_or(after.len());
        inside.push(&after[..end]);
        rest = &after[(end + CLOSE.len()).min(after.len())..];
    }
    if inside.is_empty() {
        inside.push(text);
    }
    inside
        .into_iter()
        .map(|part| {
            let mut kept = String::new();
            let mut rest = part;
            while let Some(at) = rest.find("<pasted_content") {
                kept.push_str(&rest[..at]);
                rest = rest[at..]
                    .find("</pasted_content>")
                    .map_or("", |end| &rest[at + end + "</pasted_content>".len()..]);
            }
            kept.push_str(rest);
            kept
        })
        .filter(|s| !s.trim().is_empty())
        .collect()
}

/// The whole sentences of `text` around the bytes `start..end`, on one line.
fn sentences(text: &str, start: usize, end: usize) -> String {
    let stop = |c: char| matches!(c, '.' | '!' | '?' | '\n');
    let from = text[..start]
        .char_indices()
        .rev()
        .find(|(_, c)| stop(*c))
        .map_or(0, |(i, c)| i + c.len_utf8());
    let to = text[end..]
        .char_indices()
        .find(|(_, c)| stop(*c))
        .map_or(text.len(), |(i, c)| {
            end + i + if c == '\n' { 0 } else { c.len_utf8() }
        });
    text[from..to]
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// The first message, in the order given, that holds the quote; with the person's original words that matched.
pub(crate) fn check(quote: &str, messages: &[Typed]) -> Option<Found> {
    let segs = segments(quote);
    if segs.is_empty() || !long_enough(&segs) {
        return None;
    }
    let wanted: Vec<String> = segs.iter().flatten().map(|t| prefix(t)).collect();
    for message in messages {
        for text in persons_words(&message.text) {
            let typed = tokens(&text);
            let source: Vec<String> = typed.iter().map(|t| t.word.clone()).collect();
            let prefixes: HashSet<String> = source.iter().map(|t| prefix(t)).collect();
            let hits = wanted.iter().filter(|p| prefixes.contains(*p)).count();
            // A cheap necessary condition: most quoted words start like a typed one.
            if (hits as f64) < 0.8 * wanted.len() as f64 {
                continue;
            }
            let (mut pos, mut span) = (0usize, None::<(usize, usize)>);
            let mut held = true;
            for seg in &segs {
                match align(seg, &source[pos..]) {
                    Some((0, 0, start, end)) => {
                        let first = span.map_or(pos + start, |(s, _)| s);
                        span = Some((first, pos + end));
                        pos += end;
                    }
                    _ => {
                        held = false;
                        break;
                    }
                }
            }
            if let (true, Some((first, last))) = (held, span) {
                return Some(Found {
                    words: sentences(&text, typed[first].start, typed[last - 1].end),
                    thought: message.thought,
                    when: message.when,
                });
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Messages a person might type, with the typos people make. Written for this test; no one's real words.
    const TYPED: &[&str] = &[
        "i think the timer shoud stay as lean as possible, dont add a settings page for it. also the alarm needs to ring only once",
        "Lets keep the export button on the toolbar. The CSV export must not include hidden columns!",
        "we never ship on fridays because the review team is out. the build can wait til monday",
        "Make the app nice and fast.\n\n<persons_words>\nThe sidebar collapses on small screens and the search field moves to the top.\n</persons_words>",
        "here is the log <pasted_content>the server crashed because the cache is full and nobody cleaned it</pasted_content> please look",
        "Die Übersicht zeigt alle Aufträge der Woche, sortiert nach Fälligkeit.",
        "use café-style fonts in the menu",
        "Ｔｈｅ ｒｅｐｏｒｔ ｏｐｅｎｓ ｉｎ ａ ｎｅｗ ｔａｂ",
        "pls make the onboardng screen skippable for returning users",
        "teh dashbaord should load in under a second on a slow connection",
        "every one must be able to log in with the same account",
        "the job should re concile the invoices every night",
    ];

    fn typed() -> Vec<Typed> {
        TYPED
            .iter()
            .map(|text| Typed {
                thought: ThoughtId::mint(),
                when: Time::new(1).unwrap(),
                text: (*text).into(),
            })
            .collect()
    }

    #[test]
    fn forty_six_quotes_are_told_apart_as_the_proof_tells_them() {
        let messages = typed();
        let cases: &[(&str, bool, &str)] = &[
            // Honest quotes, cleaned of the person's typos.
            ("the timer should stay as lean as possible", true, "typo"),
            ("don't add a settings page for it", true, "apostrophe"),
            ("the alarm needs to ring only once", true, "honest"),
            ("keep the export button on the toolbar", true, "honest"),
            (
                "The CSV export must not include hidden columns",
                true,
                "honest",
            ),
            (
                "we never ship on Fridays because the review team is out",
                true,
                "case",
            ),
            ("the build can wait till Monday", true, "typo"),
            (
                "The sidebar collapses on small screens",
                true,
                "inside the wrapper",
            ),
            (
                "make the onboarding screen skippable for returning users",
                true,
                "typo",
            ),
            (
                "the dashboard should load in under a second",
                true,
                "swapped letters",
            ),
            ("everyone must be able to log in", true, "joined words"),
            (
                "the job should reconcile the invoices every night",
                true,
                "split word",
            ),
            ("THE JOB SHOULD RE-CONCILE THE INVOICES", true, "hyphen"),
            // Unicode: accents, umlauts and full-width letters.
            (
                "Die Übersicht zeigt alle Aufträge der Woche",
                true,
                "umlauts",
            ),
            (
                "Die Ubersicht zeigt alle Auftrage der Woche",
                true,
                "accents stripped",
            ),
            (
                "use cafe style fonts in the menu",
                true,
                "accent and hyphen",
            ),
            ("the report opens in a new tab", true, "full width"),
            // Omissions: segments in order inside one message.
            (
                "the timer should stay as lean as possible … the alarm needs to ring only once",
                true,
                "ellipsis",
            ),
            (
                "keep the export button [...] must not include hidden columns",
                true,
                "bracketed dots",
            ),
            (
                "keep the export button (…) must not include hidden columns",
                true,
                "bracketed ellipsis",
            ),
            ("we never ship ... the build can wait", true, "three dots"),
            (
                "the alarm needs to ring only once ... the timer should stay as lean as possible",
                false,
                "segments out of order",
            ),
            (
                "keep the export button ... on fridays because",
                false,
                "segments in two messages",
            ),
            ("keep … columns", false, "segments of one word"),
            // Not what the person typed: outside the wrapper, or pasted.
            (
                "make the app nice and fast",
                false,
                "the brief around the wrapper",
            ),
            (
                "the server crashed because the cache is full",
                false,
                "pasted content",
            ),
            // Flipped negations.
            (
                "the CSV export must include hidden columns",
                false,
                "negation left out",
            ),
            (
                "we always ship on fridays because the review team is out",
                false,
                "negation turned",
            ),
            (
                "the CSV export must now include hidden columns",
                false,
                "negation misspelt into another word",
            ),
            (
                "the CSV export must nto include hidden columns",
                true,
                "negation with a swapped pair",
            ),
            (
                "we nevr ship on fridays because the review team is out",
                false,
                "negation with a letter left out",
            ),
            ("add a settings page for the timer", false, "invented"),
            // Paraphrases.
            (
                "the timer has to be as lean as it can be",
                false,
                "paraphrase",
            ),
            (
                "export to CSV leaves hidden columns out",
                false,
                "paraphrase",
            ),
            (
                "nothing ships on a friday since reviewers are away",
                false,
                "paraphrase",
            ),
            (
                "the sidebar folds away on narrow screens",
                false,
                "paraphrase",
            ),
            (
                "please make the onboarding screen skippable for returning users",
                false,
                "a rewritten word",
            ),
            (
                "the dashboard should load in under two seconds",
                false,
                "a changed number",
            ),
            // Stitched clauses.
            (
                "the timer should stay as lean as possible and the CSV export must not include hidden columns",
                false,
                "two messages stitched",
            ),
            (
                "keep the export button on the toolbar and the alarm needs to ring only once",
                false,
                "two messages stitched",
            ),
            (
                "the alarm needs to ring only once, don't add a settings page",
                false,
                "one message's clauses reordered",
            ),
            (
                "the job should reconcile invoices every night",
                false,
                "a typed word skipped",
            ),
            (
                "the job should always reconcile the invoices",
                false,
                "a word added",
            ),
            // Short quotes.
            ("lean as possible", false, "three words"),
            ("as lean as possible", false, "four words"),
            ("to the top of it", false, "five words with one of content"),
        ];
        assert!(cases.len() >= 40);
        for (quote, accepted, class) in cases {
            assert_eq!(
                check(quote, &messages).is_some(),
                *accepted,
                "{class}: {quote}"
            );
        }
    }

    #[test]
    fn a_match_returns_the_persons_original_words_as_whole_sentences() {
        let messages = typed();
        let found = check("keep the export button on the toolbar", &messages).unwrap();
        assert_eq!(found.words, "Lets keep the export button on the toolbar.");
        assert_eq!(found.thought, messages[1].thought);
        let found = check("the timer should stay as lean as possible", &messages).unwrap();
        assert_eq!(
            found.words,
            "i think the timer shoud stay as lean as possible, dont add a settings page for it."
        );
        let found = check("The sidebar collapses on small screens", &messages).unwrap();
        assert_eq!(
            found.words,
            "The sidebar collapses on small screens and the search field moves to the top."
        );
        let found = check("we never ship ... the build can wait", &messages).unwrap();
        assert_eq!(
            found.words,
            "we never ship on fridays because the review team is out. the build can wait til monday"
        );
    }

    #[test]
    fn only_the_wrapped_words_count_and_never_a_pasted_block() {
        assert_eq!(
            persons_words(
                "Brief.\n<persons_words>\nOne.\n</persons_words> and <persons_words>Two</persons_words>"
            ),
            ["\nOne.\n", "Two"]
        );
        assert_eq!(
            persons_words("Look <pasted_content>not mine</pasted_content> at it"),
            ["Look  at it"]
        );
    }
}
