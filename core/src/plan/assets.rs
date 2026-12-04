//! “Hands on the board”. Only a committed board or plan reference publishes an upload.
use super::*;

// A standalone CLI has no core data folder. A user-private spool lets any later
// reader finish the pin if the writer exits between its receipt and the file copy.
pub(super) fn standalone(root: &Path, create: bool) -> Result<Option<PathBuf>, Error> {
    let user = crate::move_gate::lock_path()
        .map_err(files::read_err)?
        .with_extension("pin-uploads");
    if create {
        let builder = fs::DirBuilder::new();
        #[cfg(unix)]
        let builder = {
            use std::os::unix::fs::DirBuilderExt;
            let mut builder = builder;
            builder.mode(0o700);
            builder
        };
        match builder.create(&user) {
            Ok(()) => files::sync_parent(&user)?,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => (),
            Err(e) => return Err(files::write_err(e)),
        }
    }
    let meta = match user.symlink_metadata() {
        Ok(meta) => meta,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(files::read_err(e)),
    };
    if !meta.is_dir() {
        return Err(invalid("Align52 could not open the private pin folder."));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        // SAFETY: geteuid returns the caller’s effective user ID without arguments.
        #[allow(unsafe_code)]
        let uid = unsafe { libc::geteuid() };
        if meta.uid() != uid || meta.mode() & 0o077 != 0 {
            return Err(invalid(
                "The private pin folder must belong to the current user alone.",
            ));
        }
    }
    Ok(Some(user.join(agreement::digest(
        root.as_os_str().as_encoded_bytes(),
    ))))
}

// An upload stays on the device until its reference is committed. Reopening a
// committed action completes publication if the process stopped just after its receipt.
pub(super) fn pending_asset(
    root: &Path,
    draft: Option<&Path>,
    file: &str,
) -> Result<Option<PathBuf>, Error> {
    if !(file.starts_with(&format!("{DIR}/board/files/"))
        || file.starts_with(&format!("{DIR}/scratch/")))
    {
        return Ok(None);
    }
    if let Some(draft) = draft {
        let path = files::path(&draft.join("uploads"), file)?;
        if path.is_file() {
            return Ok(Some(path));
        }
    }
    // An unrelated process cannot make an existing published picture unreadable
    // by occupying the optional standalone staging folder.
    let spool = match standalone(root, false) {
        Ok(Some(path)) => path,
        Ok(None) => return Ok(None),
        Err(_) if files::path(root, file)?.is_file() => return Ok(None),
        Err(e) => return Err(e),
    };
    let path = files::path(&spool, file)?;
    Ok(path.is_file().then_some(path))
}

pub(super) fn load_asset(
    root: &Path,
    draft: Option<&Path>,
    file: &str,
) -> Result<Option<String>, Error> {
    let dest = files::path(root, file)?;
    if let Some(source) = pending_asset(root, draft, file)? {
        if !dest.exists() {
            let parent = dest.parent().ok_or_else(conflict)?;
            files::directories(parent)?;
            let staged = files::Staged::copy(&source, parent).map_err(files::write_err)?;
            staged.keep(&dest)?;
        }
        // An outside editor can change an already published picture. Keep the
        // private original until the public name really holds those bytes.
        if file_digest(&dest).map_err(files::read_err)?
            == file_digest(&source).map_err(files::read_err)?
        {
            files::remove_synced(&source)?;
            if draft.is_none_or(|d| !source.starts_with(d))
                && let Some(spool) = standalone(root, false)?
            {
                // The accepted reference owns the bytes. Remove empty CLI staging folders.
                for dir in source
                    .ancestors()
                    .skip(1)
                    .take_while(|dir| dir.starts_with(&spool))
                {
                    if fs::remove_dir(dir).is_err() {
                        break;
                    }
                }
            }
        }
    }
    agreement::asset(root, file)
}
