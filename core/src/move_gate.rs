//! Design §3, moving the data folder. Every host name and the standalone core
//! take the same per-user OS file lock before entering either data folder.
//! A journal beside each endpoint survives the process that performs the move.
use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};

#[cfg(unix)]
#[allow(unsafe_code)]
pub(crate) fn lock_path() -> io::Result<PathBuf> {
    // SAFETY: geteuid takes no arguments and returns this process's user.
    let uid = unsafe { libc::geteuid() };
    Ok(Path::new("/tmp").join(format!("align52-move-{uid}.lock")))
}

#[cfg(unix)]
#[allow(unsafe_code)]
pub(crate) fn lock_file() -> io::Result<File> {
    use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
    // SAFETY: geteuid reads this process's effective user.
    let uid = unsafe { libc::geteuid() };
    let file = File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .mode(0o600)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(lock_path()?)?;
    let meta = file.metadata()?;
    if !meta.is_file() || meta.uid() != uid || meta.nlink() != 1 {
        return Err(io::Error::other(
            "The data move lock does not belong to this user.",
        ));
    }
    Ok(file)
}

#[cfg(windows)]
#[allow(unsafe_code)]
pub(crate) fn lock_path() -> io::Result<PathBuf> {
    use std::os::windows::ffi::OsStringExt;
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use windows_sys::Win32::Security::TOKEN_QUERY;
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    use windows_sys::Win32::UI::Shell::GetUserProfileDirectoryW;
    // An agent or a test may have a private USERPROFILE. The access token
    // names the actual OS user for every executable and every data folder.
    let profile = unsafe {
        let mut handle = std::ptr::null_mut();
        // SAFETY: OpenProcessToken returns one owned handle on success.
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut handle) == 0 {
            return Err(io::Error::last_os_error());
        }
        let token = OwnedHandle::from_raw_handle(handle);
        let mut size = 0;
        GetUserProfileDirectoryW(token.as_raw_handle(), std::ptr::null_mut(), &mut size);
        if size == 0 {
            return Err(io::Error::last_os_error());
        }
        let mut buf = vec![0; size as usize];
        // SAFETY: size includes the terminator and bounds the system's write.
        if GetUserProfileDirectoryW(token.as_raw_handle(), buf.as_mut_ptr(), &mut size) == 0 {
            return Err(io::Error::last_os_error());
        }
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        PathBuf::from(std::ffi::OsString::from_wide(&buf[..end]))
    };
    Ok(profile.join(".align52-move.lock"))
}

#[cfg(windows)]
pub(crate) fn lock_file() -> io::Result<File> {
    File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(lock_path()?)
}

pub fn journal(data: &Path) -> io::Result<PathBuf> {
    let mut name = std::ffi::OsString::from(".");
    name.push(
        data.file_name()
            .ok_or_else(|| io::Error::other("The data folder needs a name."))?,
    );
    name.push(".align52-moving");
    Ok(data.with_file_name(name))
}

pub fn enter(data: &Path) -> io::Result<File> {
    let file = lock_file()?;
    file.lock_shared()?;
    check(data)?;
    if let Some(real) = fs::canonicalize(data).ok().filter(|real| real != data) {
        check(&real)?;
    }
    Ok(file)
}

fn check(data: &Path) -> io::Result<()> {
    match fs::read(journal(data)?) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e),
        Ok(bytes) => {
            let pairs: Vec<(PathBuf, PathBuf)> = serde_json::from_slice(&bytes)?;
            let (from, to) = pairs
                .first()
                .ok_or_else(|| io::Error::other("The data move journal is empty."))?;
            Err(io::Error::other(format!(
                "Finish the interrupted data move with align52 move-data --from \"{}\" --data \"{}\".",
                from.display(),
                to.display()
            )))
        }
    }
}
