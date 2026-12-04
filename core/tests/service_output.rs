//! The service must survive a diagnostic line that no one can receive.
//!
//! The app starts `align52 serve` with a pipe, reads `ready` and closes its
//! end; the service lives on after the app. `eprintln!` and `println!` panic
//! when their pipe is closed, and the service aborts on a panic, taking every
//! terminal with it. On 1 December 2026 the Review build's service died that
//! way at every start, as soon as the machine's file watch limit was reached
//! and the service said so. Service code writes its lines through
//! `serve::say`, which ignores a failed write.

use std::fs;
use std::path::{Path, PathBuf};

/// Code that runs as a command in a person's or an agent's terminal, where a
/// printed line has a reader, and the one line the starting client waits for.
fn prints_to_a_reader(file: &Path) -> bool {
    let path = file.to_string_lossy().replace('\\', "/");
    path.contains("/src/roles/") || path.ends_with("/src/main.rs") || path.contains("/src/bin/")
}

fn sources(dir: &Path, into: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            sources(&path, into);
        } else if path.extension().is_some_and(|e| e == "rs") {
            into.push(path);
        }
    }
}

#[test]
fn service_code_never_prints_with_a_macro_that_panics_on_a_closed_pipe() {
    let mut files = Vec::new();
    sources(
        &Path::new(env!("CARGO_MANIFEST_DIR")).join("src"),
        &mut files,
    );
    let mut found = Vec::new();
    for file in files.iter().filter(|f| !prints_to_a_reader(f)) {
        for (n, line) in fs::read_to_string(file).unwrap().lines().enumerate() {
            let code = line.trim_start();
            if code.starts_with("//") {
                continue;
            }
            if ["eprintln!(", "eprint!(", "println!(", "print!("]
                .iter()
                .any(|m| {
                    code.match_indices(m)
                        .any(|(at, _)| at == 0 || !code.as_bytes()[at - 1].is_ascii_alphanumeric())
                })
            {
                found.push(format!("{}:{}: {}", file.display(), n + 1, code));
            }
        }
    }
    assert!(
        found.is_empty(),
        "service code prints with a panicking macro; use serve::say:\n{}",
        found.join("\n")
    );
}
