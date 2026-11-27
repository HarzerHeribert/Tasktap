//! Resolve named declarations at display and fingerprint time (“The code registry”).
//! Token offsets are temporary. Comments and quoted braces cannot close a declaration.
use super::*;
use std::ops::Range;

struct Token<'a> {
    word: &'a str,
    start: usize,
    end: usize,
}

fn tokens(text: &str, python: bool, rust: bool) -> Vec<Token<'_>> {
    let bytes = text.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let start = i;
        let c = bytes[i];
        i += 1;
        if c.is_ascii_whitespace() {
            continue;
        }
        if (!python && bytes[start..].starts_with(b"//")) || (python && c == b'#') {
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        if !python && bytes[start..].starts_with(b"/*") {
            i = text[start + 2..]
                .find("*/")
                .map_or(bytes.len(), |n| start + 4 + n);
            continue;
        }
        if c == b'"'
            || c == b'\x60'
            || c == b'\''
                && (!rust
                    || !bytes.get(i).is_some_and(u8::is_ascii_alphabetic)
                    || bytes.get(i + 1) == Some(&b'\''))
        {
            let triple = python && bytes.get(i..i + 2) == Some(&[c, c]);
            if triple {
                i += 2;
            }
            while i < bytes.len() {
                if bytes[i] == b'\\' {
                    i = (i + 2).min(bytes.len());
                    continue;
                }
                if bytes[i] == c && (!triple || bytes.get(i + 1..i + 3) == Some(&[c, c])) {
                    i += if triple { 3 } else { 1 };
                    break;
                }
                i += 1;
            }
        } else if c.is_ascii_alphanumeric() || c == b'_' || c >= 128 {
            while i < bytes.len()
                && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_' || bytes[i] >= 128)
            {
                i += 1;
            }
        }
        out.push(Token {
            word: &text[start..i],
            start,
            end: i,
        });
    }
    out
}

fn line_start(text: &str, offset: usize) -> usize {
    text[..offset].rfind('\n').map_or(0, |i| i + 1)
}

fn declaration(text: &str, ts: &[Token], index: usize, python: bool) -> Range<usize> {
    let start = line_start(text, ts[index].start);
    if python {
        let indent = ts[index].start - start;
        let indent = text[start..start + indent]
            .bytes()
            .take_while(u8::is_ascii_whitespace)
            .count();
        let mut end = text.len();
        let mut body = false;
        let mut parens = 0;
        for t in &ts[index + 1..] {
            let line = line_start(text, t.start);
            if body
                && line > start
                && text[line..t.start].trim().is_empty()
                && t.start - line <= indent
            {
                end = line;
                break;
            }
            match t.word {
                "(" | "[" | "{" => parens += 1,
                ")" | "]" | "}" => parens -= 1,
                ":" if parens == 0 => body = true,
                _ => (),
            }
        }
        return start..text[..end].trim_end().len();
    }
    // A previous declaration or enclosing type can share this line.
    let start = ts[..index]
        .iter()
        .rev()
        .take_while(|t| t.start >= start)
        .find(|t| matches!(t.word, ";" | "{" | "}"))
        .map_or(start, |t| {
            let after = &text[t.end..ts[index].start];
            t.end + after.len() - after.trim_start().len()
        });
    let mut braces = 0;
    let mut parens = 0;
    for t in &ts[index + 1..] {
        match t.word {
            "(" | "[" => parens += 1,
            ")" | "]" => parens -= 1,
            "{" => braces += 1,
            "}" if braces > 0 => {
                braces -= 1;
                if braces == 0 && parens == 0 {
                    return start..t.end;
                }
            }
            ";" if braces == 0 && parens == 0 => return start..t.end,
            _ => (),
        }
    }
    start
        ..text[ts[index].end..]
            .find('\n')
            .map_or(text.len(), |i| ts[index].end + i)
}

pub(super) fn locate(text: &str, path: &str, name: &str) -> Result<Option<Range<usize>>, Error> {
    let python = path.ends_with(".py") || path.ends_with(".pyi");
    let ts = tokens(text, python, path.ends_with(".rs"));
    let parts: Vec<_> = name.split("::").flat_map(|p| p.split('.')).collect();
    let mut scopes: Vec<Range<usize>> = Vec::new();
    for (depth, part) in parts.iter().enumerate() {
        let mut found = Vec::new();
        for (i, t) in ts.iter().enumerate() {
            if t.word != *part
                || (depth > 0 && !scopes.iter().any(|r| r.contains(&t.start)))
                || i == 0
            {
                continue;
            }
            let prev = ts[i - 1].word;
            let named = matches!(
                prev,
                "fn" | "func"
                    | "function"
                    | "class"
                    | "type"
                    | "interface"
                    | "struct"
                    | "enum"
                    | "trait"
                    | "mod"
                    | "def"
                    | "const"
                    | "let"
                    | "var"
                    | "impl"
                    | "for"
            );
            // In Rust the implementation block, rather than the type declaration, contains its methods.
            if depth + 1 < parts.len()
                && path.ends_with(".rs")
                && !matches!(prev, "impl" | "for" | "mod" | "trait")
            {
                continue;
            }
            if depth + 1 == parts.len() && path.ends_with(".rs") && matches!(prev, "impl" | "for") {
                continue;
            }
            let method = !python
                && ts.get(i + 1).is_some_and(|n| n.word == "(")
                && !matches!(
                    prev,
                    "." | "=" | "return" | "(" | "," | ":" | "if" | "while" | "match" | "!"
                )
                && {
                    let mut nesting = 0;
                    ts[i + 1..]
                        .iter()
                        .enumerate()
                        .find_map(|(n, t)| {
                            if t.word == "(" {
                                nesting += 1
                            } else if t.word == ")" {
                                nesting -= 1
                            }
                            (nesting == 0).then(|| {
                                ts.get(i + n + 2)
                                    .is_some_and(|x| matches!(x.word, "{" | ":"))
                            })
                        })
                        .unwrap_or(false)
                };
            if named || method {
                found.push(declaration(text, &ts, i, python));
            }
        }
        if found.is_empty() {
            return Ok(None);
        }
        scopes = found;
    }
    if scopes.len() != 1 {
        return Err(invalid(format!(
            "Several declarations match {name} in {path}."
        )));
    }
    Ok(scopes.pop())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn floor_division_in_a_python_default_keeps_the_next_function_separate() {
        let text = "def half(x=10 // 2):\n    return x\n\ndef next():\n    pass\n";
        let range = locate(text, "count.py", "half").unwrap().unwrap();
        assert_eq!(&text[range], "def half(x=10 // 2):\n    return x");
    }

    #[test]
    fn two_functions_on_one_line_have_separate_ownership() {
        let text = "function first() {} export function second() { return 2; }";
        let range = locate(text, "count.js", "second").unwrap().unwrap();
        assert_eq!(&text[range], "export function second() { return 2; }");
    }
}
