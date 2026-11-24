//! “Plan and page”: the seal covers the block the person saw and the bytes of
//! its pictures. Length prefixes keep separate fields separate in the digest.
use super::*;
use sha2::{Digest, Sha256};
use std::io::{self, Read};
pub(super) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub(super) fn digest(bytes: &[u8]) -> String {
    hex(&Sha256::digest(bytes))
}

pub(super) fn asset(root: &Path, name: &str) -> Result<Option<String>, Error> {
    let path = files::path(root, name)?;
    match file_digest(&path) {
        Ok(hash) => Ok(Some(hash)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(files::read_err(e)),
    }
}

pub(crate) fn file_digest(path: &Path) -> io::Result<String> {
    if !fs::metadata(path)?.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "Expected a regular file.",
        ));
    }
    let mut file = fs::File::open(path)?;
    let mut hash = Sha256::new();
    let mut buffer = [0; 65536];
    loop {
        let n = file.read(&mut buffer)?;
        if n == 0 {
            break;
        }
        hash.update(&buffer[..n]);
    }
    Ok(hex(&hash.finalize()))
}

pub(super) fn fingerprint(
    raw: &str,
    pictures: &[PlanPicture],
    assets: &BTreeMap<String, Option<String>>,
) -> String {
    let mut hash = Sha256::new();
    let mut add = |s: &str| {
        hash.update((s.len() as u64).to_be_bytes());
        hash.update(s.as_bytes());
    };
    add(raw.trim_end_matches(['\n', '\r']));
    for p in pictures {
        add(&p.file);
        add(assets[&p.file].as_deref().unwrap_or("missing"));
    }
    hex(&hash.finalize())
}
