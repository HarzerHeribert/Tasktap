//! “The workspace” and “The code registry”: drive the same service calls as
//! a window with Map code and ten terminals open. Count only the service.
mod common;
use common::{Core, EXE, Folder, Scene};
use std::{fs, path::Path, process::Command, time::Duration};
use tasktap_core::client::{self, Client};
use tasktap_proto::*;

#[cfg(target_os = "macos")]
fn handles(pid: u32) -> usize {
    // proc_pidinfo without a buffer estimates and rounds up. Count the bytes
    // actually returned into a buffer larger than this test's asserted cap.
    let mut buf = [std::mem::MaybeUninit::<libc::proc_fdinfo>::uninit(); 8192];
    let used = unsafe {
        libc::proc_pidinfo(
            pid as i32,
            libc::PROC_PIDLISTFDS,
            0,
            buf.as_mut_ptr().cast(),
            size_of_val(&buf) as i32,
        )
    };
    assert!(used > 0, "{}", std::io::Error::last_os_error());
    used as usize / size_of::<libc::proc_fdinfo>()
}
#[cfg(target_os = "linux")]
fn handles(pid: u32) -> usize {
    fs::read_dir(format!("/proc/{pid}/fd")).unwrap().count()
}
#[cfg(windows)]
fn handles(pid: u32) -> usize {
    use windows_sys::Win32::{
        Foundation::CloseHandle,
        System::Threading::{
            GetProcessHandleCount, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
        },
    };
    let mut count = 0;
    // SAFETY: the query handle is owned here, and count is writable.
    unsafe {
        let p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        assert!(!p.is_null());
        let result = GetProcessHandleCount(p, &mut count);
        CloseHandle(p);
        assert_ne!(result, 0);
    }
    count as usize
}

#[cfg(unix)]
fn limit(command: &mut Command, soft: libc::rlim_t, hard: Option<libc::rlim_t>) {
    use std::os::unix::process::CommandExt;
    // Change only the child's limits between fork and exec.
    unsafe {
        command.pre_exec(move || {
            let mut lim = libc::rlimit {
                rlim_cur: 0,
                rlim_max: 0,
            };
            if libc::getrlimit(libc::RLIMIT_NOFILE, &mut lim) != 0 {
                return Err(std::io::Error::last_os_error());
            }
            lim.rlim_cur = soft;
            if let Some(hard) = hard {
                lim.rlim_max = hard;
            }
            if libc::setrlimit(libc::RLIMIT_NOFILE, &lim) != 0 {
                return Err(std::io::Error::last_os_error());
            }
            Ok(())
        });
    }
}

fn ok<C: Call>(c: &mut Client, args: &C::Args) -> C::Result {
    c.call::<C>(args).unwrap().unwrap()
}
fn read(id: ProjectId) -> ReadPlan {
    ReadPlan {
        project_id: Some(id),
        since: None,
        since_record: None,
        cursor: None,
    }
}
fn large_tree(root: &Path) {
    fs::create_dir_all(root).unwrap();
    assert!(
        Command::new("git")
            .arg("-C")
            .arg(root)
            .args(["init", "-q"])
            .status()
            .unwrap()
            .success()
    );
    fs::write(root.join(".gitignore"), "/scratch-cache/\n").unwrap();
    let groups = [
        ".git/test",
        "node_modules",
        "target",
        ".claude/worktrees/x",
        ".codex",
        "output",
        "scratch-cache",
        "vendor/copy",
        "notes",
    ];
    fs::create_dir_all(root.join("vendor/copy/.git")).unwrap();
    for i in 0..3000 {
        let folder = root.join(groups[i % groups.len()]).join(i.to_string());
        fs::create_dir_all(&folder).unwrap();
        for n in 0..(if i < 2000 { 7 } else { 6 }) {
            fs::write(folder.join(format!("{n}.txt")), b"x").unwrap();
        }
    }
    fs::create_dir_all(root.join(".tasktap/project")).unwrap();
    fs::write(
        root.join(".tasktap/project/parts.md"),
        "## Clock\nKey: part/clock\n\nKeep time.\n",
    )
    .unwrap();
    fs::create_dir_all(root.join("src")).unwrap();
    fs::write(root.join("src/clock.rs"), "fn clock() {}").unwrap();
}

fn watch(project: ProjectId, since: Option<String>) -> WatchCode {
    WatchCode {
        project_id: project,
        since,
    }
}

#[test]
fn a_large_project_leaves_room_for_the_board_and_terminals() {
    let data = Folder::new("tt-fds");
    let root = data.0.join("app");
    large_tree(&root);
    #[allow(unused_mut)]
    let mut cmd = client::serve_command(Path::new(EXE), &data.0);
    #[cfg(unix)]
    limit(&mut cmd, 256, None);
    let agent_path = common::path_with(&common::agents(&data.0));
    let core = Core::start_command(
        cmd,
        &data.0,
        &[],
        &[("PATH", &agent_path)],
        Duration::from_secs(240),
    );
    let pid = core.pid();
    let base = handles(pid);
    let mut s = Scene::in_folder(core, data, &root, "fixture");
    let id = s.project;
    let mut reader = s.core.device();
    let page = ok::<call::PlanRead>(&mut reader, &read(id));
    ok::<call::RegistryWatch>(&mut reader, &watch(id, None));
    ok::<call::RegistryMap>(
        &mut reader,
        &MapCode {
            project_id: Some(id),
            code: CodePiece::File {
                path: "src/clock.rs".into(),
            },
            at: "part/clock".into(),
        },
    );
    let registry = ReadRegistry {
        project_id: id,
        cursor: None,
    };
    let rows = ok::<call::RegistryRead>(&mut reader, &registry);
    assert_eq!(rows.entries.len(), 1);
    let mut item = page
        .board
        .iter()
        .find(|b| b.key == "part/clock")
        .unwrap()
        .clone();
    let mut rev = ok::<call::PlanRead>(&mut reader, &read(id)).rev;
    let project = handles(pid);
    let mut peak = project;
    for n in 1..=200 {
        item.x = n;
        rev = ok::<call::BoardEdit>(
            &mut reader,
            &EditBoard {
                project_id: id,
                if_rev: rev,
                put: vec![item.clone()],
                remove: vec![],
                action: None,
                plan: None,
                restore_order: None,
            },
        )
        .rev;
        peak = peak.max(handles(pid));
    }
    assert!(
        ok::<call::PlanRead>(&mut reader, &read(id))
            .board
            .contains(&item)
    );
    let mut since = read(id);
    since.since = Some(rev);
    reader
        .send(&call::PlanRead::request(CallId(890), &since))
        .unwrap();
    std::thread::sleep(Duration::from_millis(250));
    fs::write(
        root.join(".tasktap/project/parts.md"),
        "## Clock\nKey: part/clock\n\nShow time.\n",
    )
    .unwrap();
    let Frame::Control(Control::Reply(reply)) = reader.recv().unwrap() else {
        panic!("expected outside plan save");
    };
    assert!(
        call::PlanRead::result(reply.outcome)
            .unwrap()
            .items
            .iter()
            .any(|i| i.element.text == "Show time.")
    );
    std::thread::sleep(Duration::from_millis(500));
    let generation = ok::<call::RegistryWatch>(&mut reader, &watch(id, None));
    let before_ignored = handles(pid);
    fs::create_dir_all(root.join("scratch-cache/new/deeper")).unwrap();
    fs::write(root.join("scratch-cache/new/deeper/clock.rs"), "ignored").unwrap();
    std::thread::sleep(Duration::from_millis(350));
    assert_eq!(
        ok::<call::RegistryWatch>(&mut reader, &watch(id, None)),
        generation
    );
    assert_eq!(handles(pid), before_ignored);
    reader
        .send(&call::RegistryWatch::request(
            CallId(891),
            &watch(id, Some(generation.clone())),
        ))
        .unwrap();
    fs::write(root.join("src/clock.rs"), "fn clock() { tick(); }").unwrap();
    let Frame::Control(Control::Reply(reply)) = reader.recv().unwrap() else {
        panic!("expected source save");
    };
    assert_ne!(
        call::RegistryWatch::result(reply.outcome).unwrap(),
        generation
    );
    let rows = ok::<call::RegistryRead>(&mut reader, &registry);
    assert!(matches!(
        rows.entries[0].ownership,
        CodeOwnership::ChangedOutside { .. }
    ));
    let before_window = handles(pid);
    let mut window = s.core.watch();
    let with_window = handles(pid);
    let mut one = 0;
    for n in 0..10 {
        ok::<call::TerminalOpen>(
            &mut window.c,
            &OpenTerminal {
                id: TerminalId::mint(),
                start: Some(StartTerminal {
                    project: Some(id),
                    argv: vec![EXE.into(), "fixture-terminal".into(), "serve".into()],
                    title: None,
                }),
                cols: 80,
                rows: 24,
                from: None,
                credit: 4096,
            },
        );
        if n == 0 {
            one = handles(pid);
        }
        peak = peak.max(handles(pid));
    }
    let ten = handles(pid);
    let thought = s.capture("wait");
    s.w.until("the fixture agent owns its terminal", |m| {
        m.thought(thought)
            .session_id
            .and_then(|id| m.session(id).terminal_id)
            .is_some()
    });
    std::thread::sleep(Duration::from_millis(350));
    let session = handles(pid);
    peak = peak.max(session);
    println!(
        "handles: base={base} project={project} before_window={before_window} window={with_window} first_terminal={one} ten_terminals={ten} with_agent={session} sampled_peak={peak}"
    );
    assert!(peak < if cfg!(windows) { 400 } else { 160 }, "peak {peak}");
    drop(reader);
    s.core.stop();
}

/// Both binaries run under the same read-only macOS policy. The OS rejects
/// any project write even if an outside edit races with Record observation.
#[cfg(target_os = "macos")]
#[test]
#[ignore = "requires a named existing project and an optional baseline executable"]
fn measure_read_only_project() {
    let root = fs::canonicalize(std::env::var_os("TASKTAP_MEASURE_PROJECT").unwrap()).unwrap();
    let exe = std::env::var_os("TASKTAP_MEASURE_EXE").unwrap_or_else(|| EXE.into());
    let data = Folder::new("tt-fdro");
    let mut cmd = Command::new("/usr/bin/sandbox-exec");
    let policy = format!(
        "(version 1)(allow default)(deny file-write* (subpath {}))",
        serde_json::to_string(root.to_str().unwrap()).unwrap()
    );
    cmd.args(["-p", &policy])
        .arg(exe)
        .args(["serve", "--data"])
        .arg(&data.0);
    limit(&mut cmd, 256, None);
    let core = Core::start_command(cmd, &data.0, &[], &[], Duration::from_secs(180));
    let pid = core.pid();
    let mut c = core.device();
    let id = ok::<call::ProjectAdd>(
        &mut c,
        &AddProject {
            id: ProjectId::mint(),
            folder: root.to_string_lossy().into(),
            name: None,
            create: false,
        },
    );
    let page = c.call::<call::PlanRead>(&read(id)).unwrap();
    let generation = c.call::<call::RegistryWatch>(&watch(id, None)).unwrap();
    let registry = c
        .call::<call::RegistryRead>(&ReadRegistry {
            project_id: id,
            cursor: None,
        })
        .unwrap();
    let again = c.call::<call::PlanRead>(&read(id)).unwrap();
    std::thread::sleep(Duration::from_millis(350));
    println!(
        "read-only {}: PID {pid}, {} descriptors, plan={:?}, watch={generation:?}, registry={:?}, reread={:?}",
        root.display(),
        handles(pid),
        page.map(|p| p.rev),
        registry.map(|r| r.no_part_yet),
        again.map(|p| p.rev)
    );
    let output = Command::new("lsof")
        .args(["-nP", "-a", "-p", &pid.to_string(), "-Fft"])
        .output()
        .unwrap();
    let listing = String::from_utf8_lossy(&output.stdout);
    println!(
        "lsof entries={} directory entries={} kqueues={}",
        listing.lines().filter(|s| s.starts_with('f')).count(),
        listing.lines().filter(|s| *s == "tDIR").count(),
        listing.lines().filter(|s| *s == "tKQUEUE").count()
    );
}
