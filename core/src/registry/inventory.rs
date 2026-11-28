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
// “Existing code”: generated trees, tool state and other working copies
// cannot supply source for this project's live map. A file named build is
// still allowed (it can be an extensionless build script).
const OMIT: &[&str] = &[
    ".git",
    ".tasktap",
    ".claude",
    ".agents",
    ".cursor",
    ".worktrees",
    ".playwright-mcp",
    ".codex",
    ".gemini",
    ".cache",
    ".venv",
    ".next",
    ".turbo",
    "node_modules",
    "target",
    "dist",
    "build",
    "output",
    "coverage",
    "__pycache__",
];
pub(super) fn excluded_dir(path: &str) -> bool {
    path.split('/').any(|c| OMIT.contains(&c))
}
pub(super) fn reserved(path: &str) -> bool {
    path.rsplit_once('/')
        .is_some_and(|(dir, _)| excluded_dir(dir))
        || matches!(path, ".git" | ".tasktap")
}
pub(super) fn git_project(root: &Path) -> bool {
    root.ancestors().any(|p| p.join(".git").exists())
}
fn git(root: &Path) -> Command {
    let mut cmd = Command::new("git");
    cmd.current_dir(root).env("GIT_OPTIONAL_LOCKS", "0");
    cmd
}
// A tracked subtree may have become a separate checkout since the index was
// written. Check its parents once per source folder during an inventory.
fn nested(root: &Path, parent: &Path) -> bool {
    parent
        .ancestors()
        .take_while(|p| !p.as_os_str().is_empty())
        .any(|p| root.join(p).join(".git").exists())
}
pub(super) fn ignored(root: &Path, path: &str) -> bool {
    reserved(path)
        || nested(root, Path::new(path.trim_end_matches('/')))
        || (git_project(root)
            && git(root)
                .args(["check-ignore", "-q", "--", &format!("./{path}")])
                .status()
                .is_ok_and(|s| s.success()))
}
// One Git query covers a whole patch, including paths that have not been created yet.
pub(super) fn ignored_set(
    root: &Path,
    paths: &BTreeSet<String>,
) -> Result<BTreeSet<String>, Error> {
    use std::{io::Write, process::Stdio};
    if paths.is_empty() || !git_project(root) {
        return Ok(BTreeSet::new());
    }
    let mut child = git(root)
        .args(["check-ignore", "-z", "--stdin"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(failed)?;
    let mut input = child.stdin.take().unwrap();
    let output = std::thread::scope(|scope| {
        let send = scope.spawn(move || {
            for path in paths {
                input.write_all(b"./")?;
                input.write_all(path.as_bytes())?;
                input.write_all(&[0])?;
            }
            Ok::<_, std::io::Error>(())
        });
        let output = child.wait_with_output().map_err(failed)?;
        send.join()
            .map_err(|_| failed("Git input ended."))?
            .map_err(failed)?;
        Ok::<_, Error>(output)
    })?;
    if !matches!(output.status.code(), Some(0 | 1)) {
        return Err(failed(String::from_utf8_lossy(&output.stderr)));
    }
    Ok(output
        .stdout
        .split(|b| *b == 0)
        .filter_map(|p| std::str::from_utf8(p).ok())
        .filter_map(|p| p.strip_prefix("./"))
        .map(str::to_owned)
        .collect())
}
pub(super) fn files(root: &Path) -> Result<BTreeSet<String>, Error> {
    let mut out = BTreeSet::new();
    if git_project(root) {
        let mut command = git(root);
        command.args([
            "ls-files",
            "--cached",
            "--others",
            "--exclude-standard",
            "-z",
        ]);
        for dir in OMIT {
            command.arg(format!("--exclude={dir}/"));
        }
        let result = command.args(["--", "."]).output().map_err(failed)?;
        if !result.status.success() {
            return Err(failed(String::from_utf8_lossy(&result.stderr)));
        }
        let mut checkout = std::collections::HashMap::new();
        for name in result
            .stdout
            .split(|b| *b == 0)
            .filter_map(|b| std::str::from_utf8(b).ok())
            .filter(|s| !s.is_empty() && !reserved(s))
        {
            let parent = Path::new(name).parent().unwrap_or(Path::new(""));
            if !*checkout
                .entry(parent)
                .or_insert_with(|| nested(root, parent))
                && safe_file(root, name)
            {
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
                    if !excluded_dir(&name) && !path.join(".git").exists() {
                        dirs.push(path);
                    }
                } else if kind.is_file() {
                    out.insert(name);
                }
            }
        }
    }
    Ok(out)
}

// Label the diff with its Git base. A plan's agreement need not coincide with HEAD.
pub(super) fn worktree_diff(root: &Path, path: &str) -> Option<String> {
    if !git_project(root) {
        return None;
    }
    let output = git(root)
        .arg("--literal-pathspecs")
        .args([
            "diff",
            "--no-ext-diff",
            "--no-textconv",
            "--no-color",
            "HEAD",
            "--",
            path,
        ])
        .output()
        .ok()?;
    if !output.status.success() || output.stdout.is_empty() || output.stdout.len() > 16000 {
        return None;
    }
    String::from_utf8(output.stdout).ok()
}
