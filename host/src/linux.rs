//! Linux workspace services used alongside the tray in “Terminals first”.
use gtk::prelude::*;
use std::{path::PathBuf, sync::Mutex};

pub fn low_power() -> bool {
    std::fs::read_to_string("/sys/firmware/acpi/platform_profile").is_ok_and(|s| s.trim() == "low-power")
}

pub fn pick_folder(at: Option<&str>) -> Option<PathBuf> {
    let dialog =
        gtk::FileChooserDialog::new(Some("Open a folder"), None::<&gtk::Window>, gtk::FileChooserAction::SelectFolder);
    dialog.add_buttons(&[("Cancel", gtk::ResponseType::Cancel), ("Open", gtk::ResponseType::Accept)]);
    if let Some(at) = at {
        dialog.set_current_folder(at);
    }
    let folder = (dialog.run() == gtk::ResponseType::Accept).then(|| dialog.filename()).flatten();
    dialog.close();
    folder
}

pub fn clipboard(text: Option<&str>, private: bool) -> Option<String> {
    // A fixture's clipboard stays in its process, as it does on the other hosts.
    static PRIVATE: Mutex<Option<String>> = Mutex::new(None);
    if private {
        let mut value = PRIVATE.lock().ok()?;
        if let Some(text) = text {
            *value = Some(text.to_owned());
        }
        return value.clone();
    }
    let clipboard = gtk::Clipboard::default(&gtk::gdk::Display::default()?)?;
    if let Some(text) = text {
        clipboard.set_text(text);
    }
    clipboard.wait_for_text().map(|s| s.to_string())
}
