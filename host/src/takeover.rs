//! Taking over from "Tasktap Next", the name this app was built under before it was Tasktap: once, at the first start
//! of Tasktap, when Tasktap Next's data folder exists and Tasktap's does not, the folder is moved whole to Tasktap's
//! place by the bundled core (`tasktap move-data`: after a copy of the database beside it, with every path its records
//! keep rewritten and the projects' copies told where they are). Never while anything of Tasktap Next runs: the app
//! asked the system, its core by the locks in its folder; then the person is told in a sentence to quit it first, and
//! Tasktap does not start, so that its own folder is not made empty in the meantime. Builds named Tasktap Next are not
//! supported afterwards; this one move is all there is.
//!
//! A check names a fixture's folder with `TASKTAP_TAKEOVER_FROM` (and its own `TASKTAP_DATA`); the person's own folder
//! is never involved in a check, and a check's run looks for no app of the person's.
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Command;

/// The name the folder and the app had.
const OLD: &str = "Tasktap Next";
#[cfg(target_os = "macos")]
const OLD_ID: &str = "io.github.harzerheribert.tasktap.next";

/// What became of the move, in words for the person where they need any.
pub enum Outcome {
    /// Nothing to take over.
    Nothing,
    /// Taken over; the words say so.
    Moved(Words),
    /// Not now, and Tasktap does not start: the words say why and what to do.
    Stopped(Words),
}

/// What the person is told: a title and what follows it.
pub struct Words {
    pub title: String,
    pub body: String,
}

fn words(title: &str, body: impl Into<String>) -> Words {
    Words { title: title.into(), body: body.into() }
}

const AGAIN: &str =
    "then open Tasktap again. Tasktap then moves Tasktap Next's tasks, sessions and settings over, once.";

/// The folder to take over, if there is one to take over now: Tasktap Next's, beside this app's own, while this app's
/// does not exist yet. Only Tasktap's own folder takes over: a build of another identity (one made for review, with a
/// folder of its own) never does.
fn old_folder(data: &Path) -> Option<(PathBuf, bool)> {
    let (old, check) = match std::env::var_os("TASKTAP_TAKEOVER_FROM") {
        Some(from) => (PathBuf::from(from), true),
        // A folder a check named is its own, with nothing to take over.
        None if std::env::var_os("TASKTAP_DATA").is_some() => return None,
        None if data.file_name().is_none_or(|name| name != "Tasktap") => return None,
        None => (data.with_file_name(OLD), false),
    };
    let pending = crate::move_gate::journal(data).is_ok_and(|j| j.is_file());
    (pending || old.is_dir() && data.symlink_metadata().is_err()).then_some((old, check))
}

/// Takes over Tasktap Next's folder if there is one to take over. Called before anything is made in `data`.
pub fn before_start(data: &Path, core: &Path) -> Outcome {
    let Some((old, check)) = old_folder(data) else {
        return Outcome::Nothing;
    };
    if !check && running() {
        let body = format!("Tasktap Next is still open. Quit it (Tasktap Next › Quit Tasktap Next), {AGAIN}");
        return Outcome::Stopped(words("Quit Tasktap Next first", body));
    }
    let ran = Command::new(core)
        .arg("move-data")
        .arg("--from")
        .arg(&old)
        .arg("--data")
        .arg(data)
        .stdin(std::process::Stdio::null())
        .output();
    let out = match ran {
        Ok(out) => out,
        Err(e) => return Outcome::Stopped(words(FAILED, format!("{e}. Nothing was changed."))),
    };
    let said = String::from_utf8_lossy(&out.stderr);
    let said = said.trim().trim_start_matches("tasktap: ");
    match out.status.code() {
        Some(0) => {
            let Ok(moved) = serde_json::from_slice(&out.stdout) else {
                return Outcome::Stopped(failure(&old, data, "The core did not return its move report"));
            };
            Outcome::Moved(moved_words(&old, data, &moved))
        }
        // A core of Tasktap Next runs in its folder: its terminals keep it running after the app is quit.
        Some(77) => Outcome::Stopped(words(
            "Tasktap Next's sessions are still running",
            "Running sessions in Tasktap Next are keeping the old data folder open. End the sessions in Tasktap Next, quit Tasktap Next and reopen Tasktap.",
        )),
        _ if finished_elsewhere(&old, data) => Outcome::Nothing,
        _ => Outcome::Stopped(failure(&old, data, said)),
    }
}

/// Two hosts can both notice the old folder before either starts move-data.
fn finished_elsewhere(old: &Path, data: &Path) -> bool {
    let Ok(_held) = crate::move_gate::enter(data) else { return false };
    matches!(old.try_exists(), Ok(false)) && data.is_dir()
}

#[test]
fn two_hosts_can_finish_the_same_takeover_without_a_spurious_failure() {
    let root = tasktap_test_folder::root().join(format!("tt-takeover-{}", std::process::id()));
    let old = root.join("old");
    let new = root.join("new");
    std::fs::create_dir_all(&old).unwrap();
    assert!(!finished_elsewhere(&old, &new));
    std::fs::rename(&old, &new).unwrap();
    assert!(finished_elsewhere(&old, &new));
    std::fs::write(crate::move_gate::journal(&new).unwrap(), b"[]").unwrap();
    assert!(!finished_elsewhere(&old, &new));
    std::fs::remove_dir_all(&root).unwrap();
}

const FAILED: &str = "Tasktap could not take over from Tasktap Next";

fn failure(old: &Path, data: &Path, why: &str) -> Words {
    let why = if why.is_empty() { "The core stopped during the move".to_owned() } else { capital(why) };
    words(
        FAILED,
        format!("{why}. Check {} and {} for your data before opening Tasktap again.", old.display(), data.display()),
    )
}

fn capital(text: &str) -> String {
    let mut chars = text.chars();
    chars.next().map(|c| c.to_uppercase().chain(chars).collect()).unwrap_or_default()
}

fn moved_words(old: &Path, data: &Path, moved: &Value) -> Words {
    let mut body = format!("Tasktap Next's data moved from {} to {}.", old.display(), data.display());
    if let Some(backup) = moved["backup"].as_str() {
        body.push_str(&format!(" Its database before the move is at {backup}."));
    }
    body.push_str(" You can now move Tasktap Next to the Bin.");
    if let Some(problems) = moved["unrepaired"].as_array() {
        for why in problems.iter().filter_map(Value::as_str) {
            body.push_str(&format!(" Check the project copies before using Keep or Discard. {why}"));
        }
    }
    words("Tasktap has taken over from Tasktap Next", body)
}

/// Whether Tasktap Next's app runs, as the system knows it (it is asked, never signalled).
#[cfg(target_os = "macos")]
fn running() -> bool {
    use objc2_app_kit::NSRunningApplication;
    use objc2_foundation::NSString;
    NSRunningApplication::runningApplicationsWithBundleIdentifier(&NSString::from_str(OLD_ID)).count() > 0
}

// Tasktap Next was released for macOS and Windows.
#[cfg(target_os = "linux")]
fn running() -> bool {
    false
}

#[cfg(windows)]
fn running() -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    let wanted: Vec<u16> = "tasktap next.exe".encode_utf16().collect();
    // SAFETY: a snapshot of the processes, read entry by entry into a structure of its own size, and closed.
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return false;
        }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut found = false;
        let mut more = Process32FirstW(snapshot, &mut entry) != 0;
        while more && !found {
            let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
            let name = String::from_utf16_lossy(&entry.szExeFile[..len]).to_lowercase();
            found = name.encode_utf16().eq(wanted.iter().copied());
            more = Process32NextW(snapshot, &mut entry) != 0;
        }
        CloseHandle(snapshot);
        found
    }
}

/// Tells the person, in the system's own alert, and waits for them to read it.
#[cfg(target_os = "macos")]
pub fn tell(words: &Words) {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSAlert, NSApplication};
    use objc2_foundation::NSString;
    let Some(mtm) = MainThreadMarker::new() else { return };
    let alert = NSAlert::new(mtm);
    alert.setMessageText(&NSString::from_str(&words.title));
    alert.setInformativeText(&NSString::from_str(&words.body));
    #[allow(deprecated)]
    NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
    alert.runModal();
}

#[cfg(windows)]
pub fn tell(words: &Words) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONINFORMATION, MB_OK, MB_SETFOREGROUND};
    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
    // SAFETY: two strings ending in a zero, alive for the call.
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            wide(&words.body).as_ptr(),
            wide(&words.title).as_ptr(),
            MB_OK | MB_ICONINFORMATION | MB_SETFOREGROUND,
        )
    };
}

#[test]
fn a_move_names_only_existing_backups_and_keeps_the_reason_for_a_failed_repair() {
    let (old, new) = (Path::new("Old"), Path::new("New"));
    let report = serde_json::json!({"backup": null, "unrepaired": ["sample: git is not installed"]});
    let body = moved_words(old, new, &report).body;
    assert!(!body.contains("database"));
    assert!(body.contains("sample: git is not installed"));
    let failed = failure(old, new, "the folder could not be put back").body;
    assert!(failed.contains("Old") && failed.contains("New") && failed.contains("could not be put back"));
}

#[cfg(target_os = "linux")]
pub fn tell(words: &Words) {
    use gtk::prelude::*;
    let dialog = gtk::MessageDialog::new(
        None::<&gtk::Window>,
        gtk::DialogFlags::MODAL,
        gtk::MessageType::Info,
        gtk::ButtonsType::Ok,
        &words.title,
    );
    dialog.set_secondary_text(Some(&words.body));
    dialog.run();
    dialog.close();
}
