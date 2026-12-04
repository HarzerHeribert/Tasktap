fn main() {
    // Design §3. Both packagers stamp the bundled core. The host copies it to
    // <data>/bin/<build>/ and requests idle retirement only for an older release.
    println!("cargo:rerun-if-changed=binaries/build.txt");
    let build = std::fs::read_to_string("binaries/build.txt").unwrap_or_else(|_| "unbuilt".into());
    println!("cargo:rustc-env=ALIGN52_CORE_BUILD={}", build.trim());
    // Whether this build updates itself, and a key in place of tauri.conf.json's: the release workflow's (src/update.rs).
    println!("cargo:rerun-if-env-changed=ALIGN52_UPDATES");
    println!("cargo:rerun-if-env-changed=ALIGN52_UPDATE_KEY");
    tauri_build::build()
}
