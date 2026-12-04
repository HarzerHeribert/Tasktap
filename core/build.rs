use std::fs;
use std::path::Path;

fn main() {
    println!("cargo:rerun-if-env-changed=TASKTAP_BUILD");
    println!("cargo:rerun-if-env-changed=TASKTAP_VERSION");
    let tauri_conf = Path::new("../host/tauri.conf.json");
    if tauri_conf.exists() {
        println!("cargo:rerun-if-changed=../host/tauri.conf.json");
    }
    let version = std::env::var("TASKTAP_BUILD")
        .ok()
        .and_then(|b| {
            b.split('+')
                .next()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_owned)
        })
        .or_else(|| {
            std::env::var("TASKTAP_VERSION")
                .ok()
                .map(|s| s.trim().to_owned())
                .filter(|s| !s.is_empty())
        })
        .or_else(|| read_tauri_version(tauri_conf))
        .unwrap_or_else(|| env!("CARGO_PKG_VERSION").to_owned());
    println!("cargo:rustc-env=TASKTAP_APP_VERSION={version}");
}

fn read_tauri_version(path: &Path) -> Option<String> {
    let text = fs::read_to_string(path).ok()?;
    for line in text.lines() {
        let trimmed = line.trim();
        let Some(rest) = trimmed.strip_prefix("\"version\"") else {
            continue;
        };
        let rest = rest.trim_start().strip_prefix(':')?.trim_start();
        let rest = rest.strip_prefix('"')?;
        let end = rest.find('"')?;
        let value = rest[..end].trim();
        if !value.is_empty() {
            return Some(value.to_owned());
        }
    }
    None
}
