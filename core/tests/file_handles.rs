//! “The workspace” and “The code registry”: drive the same service calls as
//! a window with Map code and ten terminals open. Count only the service.
mod common;
use align52_core::client::{self, Client};
use align52_proto::*;
use common::{Core, EXE, Folder, Scene};
use std::{fs, path::Path, process::Command, time::Duration};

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

// PTY startup and asynchronous plan reads use temporary descriptors. For
// per-session costs, compare the resting counts after those have closed.
fn resting(pid: u32) -> usize {
    (0..8)
        .map(|_| {
            std::thread::sleep(Duration::from_millis(25));
            handles(pid)
        })
        .min()
        .unwrap()
}

fn ok<C: Call>(c: &mut Client, args: &C::Args) -> C::Result {
    c.call::<C>(args).unwrap().unwrap()
}
fn open_terminal(c: &mut Client, id: ProjectId, argv: Vec<String>) {
    c.opened::<call::TerminalOpen>(
        &OpenTerminal {
            id: TerminalId::mint(),
            start: Some(StartTerminal {
                project: Some(id),
                argv,
                title: None,
                agent: None,
            }),
            cols: 80,
            rows: 24,
            from: None,
            credit: 4096,
        },
        4096,
        false,
    )
    .unwrap()
    .unwrap();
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
    // The parent index can still contain a path that is now another working copy.
    fs::create_dir_all(root.join("vendor/copy")).unwrap();
    fs::write(root.join("vendor/copy/other.rs"), "fn other() {}").unwrap();
    assert!(
        Command::new("git")
            .arg("-C")
            .arg(root)
            .args(["add", "vendor/copy/other.rs"])
            .status()
            .unwrap()
            .success()
    );
    fs::create_dir(root.join("vendor/copy/.git")).unwrap();
    for i in 0..3000 {
        let folder = root.join(groups[i % groups.len()]).join(i.to_string());
        fs::create_dir_all(&folder).unwrap();
        for n in 0..(if i < 2000 { 7 } else { 6 }) {
            fs::write(folder.join(format!("{n}.txt")), b"x").unwrap();
        }
    }
    fs::create_dir_all(root.join(".align52/project")).unwrap();
    fs::write(
        root.join(".align52/project/parts.md"),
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
    let base = resting(pid);
    let (stop, stopped) = std::sync::mpsc::channel::<()>();
    let sampler = std::thread::spawn(move || {
        let mut high = 0;
        while stopped.recv_timeout(Duration::from_millis(10))
            == Err(std::sync::mpsc::RecvTimeoutError::Timeout)
        {
            high = high.max(handles(pid));
        }
        high
    });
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
    let project = resting(pid);
    let mut peak = project;
    for n in 1..=200 {
        item.x = n;
        rev = ok::<call::BoardWrite>(
            &mut reader,
            &EditBoard {
                project_id: Some(id),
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
        root.join(".align52/project/parts.md"),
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
    let before_ignored = resting(pid);
    fs::create_dir_all(root.join("scratch-cache/new/deeper")).unwrap();
    fs::write(root.join("scratch-cache/new/deeper/clock.rs"), "ignored").unwrap();
    std::thread::sleep(Duration::from_millis(350));
    assert_eq!(
        ok::<call::RegistryWatch>(&mut reader, &watch(id, None)),
        generation
    );
    assert_eq!(resting(pid), before_ignored);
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
    let before_window = resting(pid);
    let mut window = s.core.watch();
    let with_window = resting(pid);
    let mut one = 0;
    for n in 0..10 {
        let argv = vec![EXE.to_owned(), "fixture-terminal".into(), "serve".into()];
        #[cfg(unix)]
        let argv = if n == 0 {
            let mut wrapped = vec![
                "/bin/sh".into(),
                "-c".into(),
                r#"ulimit -n > "$1"; shift; exec "$@""#.into(),
                "probe".into(),
                s.data.0.join("limit").to_string_lossy().into_owned(),
            ];
            wrapped.extend(argv);
            wrapped
        } else {
            argv
        };
        open_terminal(&mut window.c, id, argv);
        if n == 0 {
            one = resting(pid);
        }
        peak = peak.max(handles(pid));
    }
    let ten = resting(pid);
    let thought = s.capture("wait");
    s.w.until("the fixture agent owns its terminal", |m| {
        m.thought(thought)
            .session_id
            .and_then(|id| m.session(id).terminal_id)
            .is_some()
    });
    std::thread::sleep(Duration::from_millis(350));
    let session = resting(pid);
    drop(stop);
    peak = peak.max(session).max(sampler.join().unwrap());
    #[cfg(unix)]
    {
        let soft = fs::read_to_string(s.data.0.join("limit"))
            .unwrap()
            .trim()
            .parse::<u64>()
            .unwrap();
        let mut inherited = libc::rlimit {
            rlim_cur: 0,
            rlim_max: 0,
        };
        assert_eq!(
            unsafe { libc::getrlimit(libc::RLIMIT_NOFILE, &mut inherited) },
            0
        );
        assert_eq!(soft, inherited.rlim_max.min(4096));
        println!("service soft limit after starting at 256: {soft}");
    }
    println!(
        "handles: base={base} project={project} before_window={before_window} window={with_window} first_terminal={one} ten_terminals={ten} with_agent={session} sampled_peak={peak}"
    );
    assert!(peak < if cfg!(windows) { 400 } else { 160 }, "peak {peak}");
    drop(reader);
    s.core.stop();
}

#[cfg(unix)]
#[test]
fn optional_watches_yield_to_reads_and_the_service_recovers_after_emfile() {
    let data = Folder::new("tt-fd48");
    let root = data.0.join("app");
    let dir = root.join(".align52/project");
    fs::create_dir_all(&dir).unwrap();
    // Even on inotify (one descriptor per watcher), these independent asset
    // parents exceed half of this deliberately small service limit.
    let mut parts = String::from("## Clock\nKey: part/clock\n");
    for n in 0..32 {
        let asset = format!("art-{n}/clock.svg");
        fs::create_dir(root.join(format!("art-{n}"))).unwrap();
        fs::write(root.join(&asset), "<svg/>").unwrap();
        parts.push_str(&format!("Picture: {asset} | Clock {n}\n"));
    }
    fs::write(dir.join("parts.md"), format!("{parts}\nKeep time.\n")).unwrap();
    let mut cmd = client::serve_command(Path::new(EXE), &data.0);
    limit(&mut cmd, 48, Some(48));
    let core = Core::start_command(cmd, &data.0, &[], &[], Duration::from_secs(60));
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
    let page = ok::<call::PlanRead>(&mut c, &read(id));
    ok::<call::RegistryWatch>(&mut c, &watch(id, None));
    ok::<call::RegistryRead>(
        &mut c,
        &ReadRegistry {
            project_id: id,
            cursor: None,
        },
    );
    let mut item = page.board[0].clone();
    item.x = 444;
    ok::<call::BoardWrite>(
        &mut c,
        &EditBoard {
            project_id: Some(id),
            if_rev: page.rev,
            put: vec![item.clone()],
            remove: vec![],
            action: None,
            plan: None,
            restore_order: None,
        },
    );
    assert!(
        ok::<call::PlanRead>(&mut c, &read(id))
            .board
            .contains(&item)
    );
    assert_eq!(
        core.said
            .lock()
            .unwrap()
            .iter()
            .filter(|l| l.starts_with("Plan changes will be read on demand"))
            .count(),
        1
    );
    resting(pid);
    // Connections can queue before hello. In particular, registering the last
    // accepted socket with the runtime may itself need a temporary descriptor.
    // Keep the listener busy without requiring another successful handshake.
    let clients: Vec<_> = (0..60).map(|_| client::connect(&data.0).unwrap()).collect();
    std::thread::sleep(Duration::from_millis(100));
    let failed = c.call::<call::PlanRead>(&read(id)).unwrap().unwrap_err();
    assert!(
        failed.message.contains("Close an unused terminal"),
        "{failed:?}"
    );
    assert!(!failed.message.contains("os error"), "{failed:?}");
    assert!(
        failed
            .details
            .as_deref()
            .is_some_and(|s| s.contains("(os error 24)")),
        "{failed:?}"
    );
    drop(clients);

    assert!(
        ok::<call::PlanRead>(&mut core.device(), &read(id))
            .board
            .contains(&item)
    );
    assert_eq!(
        core.said
            .lock()
            .unwrap()
            .iter()
            .filter(|l| l.starts_with("Plan changes will be read on demand"))
            .count(),
        1
    );
    core.stop();
}

/// Both binaries run under the same read-only macOS policy. The OS rejects
/// any project write even if an outside edit races with Record observation.
#[cfg(target_os = "macos")]
#[test]
#[ignore = "requires a named existing project and an optional baseline executable"]
fn measure_read_only_project() {
    let root = fs::canonicalize(std::env::var_os("ALIGN52_MEASURE_PROJECT").unwrap()).unwrap();
    let exe = std::env::var_os("ALIGN52_MEASURE_EXE").unwrap_or_else(|| EXE.into());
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
        page.as_ref().map(|p| p.rev),
        registry.as_ref().map(|r| r.no_part_yet),
        again.as_ref().map(|p| p.rev)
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
    if std::env::var_os("ALIGN52_MEASURE_EXE").is_none() {
        let rev = page.unwrap().rev;
        generation.unwrap();
        registry.unwrap();
        assert_eq!(again.unwrap().rev, rev);
        // The real project's board belongs to the owner. Exercise its read
        // path repeatedly, then open disposable PTYs without editing it.
        for _ in 0..200 {
            assert_eq!(ok::<call::PlanRead>(&mut c, &read(id)).rev, rev);
        }
        let mut window = core.watch();
        for _ in 0..10 {
            open_terminal(
                &mut window.c,
                id,
                vec![EXE.into(), "fixture-terminal".into(), "serve".into()],
            );
        }
        let with_terminals = resting(pid);
        println!("200 read-only plan reads and ten terminals: {with_terminals} descriptors");
        assert!(with_terminals < 170);
        core.stop();
    }
}
