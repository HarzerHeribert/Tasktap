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
    match fs::metadata(&path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Ok(m) if m.is_file() => {
            let mut hash = Sha256::new();
            let mut file = fs::File::open(path).map_err(files::read_err)?;
            let mut buffer = [0u8; 65536];
            loop {
                let n = file.read(&mut buffer).map_err(files::read_err)?;
                if n == 0 {
                    break;
                }
                hash.update(&buffer[..n]);
            }
            Ok(Some(hex(&hash.finalize())))
        }
        Ok(_) => Err(files::read_err(format!("{name} is not a file"))),
        Err(e) => Err(files::read_err(e)),
    }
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
