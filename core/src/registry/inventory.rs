//! “Existing code”: ask Git for its own view, including nested ignores and untracked sources.
use super::*;
use std::process::Command;

pub(super) fn source(path: &str) -> bool {
    let p = Path::new(path);
    let name = p.file_name().and_then(|s| s.to_str()).unwrap_or("");
    matches!(
        name,
        "Makefile"
            | "Dockerfile"
            | "Rakefile"
            | "Gemfile"
            | "CMakeLists.txt"
            | "Justfile"
            | "Jenkinsfile"
            | "BUILD"
            | "WORKSPACE"
    ) || matches!(
        p.extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "rs" | "ts"
            | "tsx"
            | "js"
            | "jsx"
            | "mjs"
            | "mts"
            | "cjs"
            | "cts"
            | "vue"
            | "svelte"
            | "astro"
            | "css"
            | "scss"
            | "sass"
            | "less"
            | "html"
            | "htm"
            | "py"
            | "pyi"
            | "go"
            | "c"
            | "h"
            | "cc"
            | "cpp"
            | "cxx"
            | "hpp"
            | "cs"
            | "java"
            | "kt"
            | "kts"
            | "swift"
            | "m"
            | "mm"
            | "rb"
            | "php"
            | "lua"
            | "pl"
            | "r"
            | "sh"
            | "bash"
            | "zsh"
            | "fish"
            | "ps1"
            | "psm1"
            | "bat"
            | "cmd"
            | "sql"
            | "proto"
            | "zig"
            | "dart"
            | "ex"
            | "exs"
            | "erl"
            | "hrl"
            | "scala"
            | "clj"
            | "hs"
            | "fs"
            | "fsx"
            | "ml"
            | "mli"
            | "elm"
            | "v"
            | "sv"
            | "jl"
            | "nim"
            | "sol"
            | "nix"
            | "tf"
            | "cmake"
            | "gradle"
            | "glsl"
            | "wgsl"
            | "metal"
            | "frag"
            | "vert"
            | "s"
            | "asm"
    )
}

pub(super) fn source_file(root: &Path, path: &str) -> bool {
    if source(path) {
        return true;
    }
    if Path::new(path).extension().is_some() {
        return false;
    }
    use std::io::Read;
    let mut magic = [0; 2];
    fs::File::open(root.join(path))
        .is_ok_and(|mut f| f.read_exact(&mut magic).is_ok() && &magic == b"#!")
}
pub(super) fn reserved(path: &str) -> bool {
    path.split('/').any(|c| matches!(c, ".git" | ".tasktap"))
}
pub(super) fn git_project(root: &Path) -> bool {
    root.ancestors().any(|p| p.join(".git").exists())
}
fn git(root: &Path) -> Command {
    let mut cmd = Command::new("git");
    cmd.current_dir(root)
        .env("GIT_OPTIONAL_LOCKS", "0")
        .arg("--literal-pathspecs");
    cmd
}
pub(super) fn ignored(root: &Path, path: &str) -> bool {
    git_project(root)
        && git(root)
            .args(["check-ignore", "-q", "--", path])
            .status()
            .is_ok_and(|s| s.success())
}
pub(super) fn files(root: &Path) -> Result<BTreeSet<String>, Error> {
    let mut out = BTreeSet::new();
    if git_project(root) {
        let result = git(root)
            .args([
                "ls-files",
                "--cached",
                "--others",
                "--exclude-standard",
                "-z",
                "--",
                ".",
            ])
            .output()
            .map_err(failed)?;
        if !result.status.success() {
            return Err(failed(String::from_utf8_lossy(&result.stderr)));
        }
        for name in result
            .stdout
            .split(|b| *b == 0)
            .filter_map(|b| std::str::from_utf8(b).ok())
            .filter(|s| !s.is_empty() && !reserved(s))
        {
            if safe_file(root, name) {
                out.insert(name.into());
            }
        }
    } else {
        let mut dirs = vec![root.to_path_buf()];
        while let Some(dir) = dirs.pop() {
            for item in fs::read_dir(dir).map_err(failed)? {
                let item = item.map_err(failed)?;
                let kind = item.file_type().map_err(failed)?;
                let path = item.path();
                let name = relative(root, &path).unwrap_or_default();
                if name.is_empty() || reserved(&name) {
                    continue;
                }
                if kind.is_dir() {
                    dirs.push(path)
                } else if kind.is_file() {
                    out.insert(name);
                }
            }
        }
    }
    Ok(out)
}
