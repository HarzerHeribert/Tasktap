//! The status item and tray menu from “Terminals first”. The core supplies the same
//! waiting terminals to every platform, even when the workspace window is closed.
use serde::Serialize;
use std::sync::{LazyLock, Mutex};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

#[derive(Clone, Default, Debug, PartialEq, Eq, Serialize)]
pub struct Status {
    pub prompts: Vec<Prompt>,
    pub level: Option<u8>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Prompt {
    pub terminal: String,
    pub label: String,
}

impl Prompt {
    pub fn new(terminal: String, agent: &str, project: &str, prompt: &str) -> Self {
        let line = prompt.lines().map(str::trim).find(|line| !line.is_empty()).unwrap_or("");
        Self { terminal, label: format!("{agent} — {project} — {line}") }
    }
}

#[derive(Default)]
struct State {
    status: Status,
    error: Option<String>,
    shown: Option<(bool, Option<u8>)>,
    menu: Vec<(String, String)>,
}
static STATE: LazyLock<Mutex<State>> = LazyLock::new(|| Mutex::new(State::default()));
const ID: &str = "tasktap-status";

fn description(waits: bool, level: Option<u8>) -> &'static str {
    match (level, waits) {
        (Some(_), _) => "Tasktap recording",
        (_, true) => "Tasktap — a terminal waits",
        _ => "Tasktap",
    }
}

fn picture(waits: bool, level: Option<u8>) -> Image<'static> {
    const SIDE: usize = 32;
    static MARK: LazyLock<Vec<u8>> = LazyLock::new(|| {
        let decoder = png::Decoder::new(std::io::Cursor::new(include_bytes!("../icons/tray/dark-32.png")));
        let mut reader = decoder.read_info().expect("Tasktap mark");
        let mut rgba = vec![0; reader.output_buffer_size().expect("32 px mark")];
        reader.next_frame(&mut rgba).expect("Tasktap mark pixels");
        rgba
    });
    let mut rgba = MARK.clone();
    if let Some(level) = level {
        rgba.fill(0);
        // Four bars leave a visible microphone level even during a quiet breath.
        for (bar, peak) in [8, 15, 12, 6].into_iter().enumerate() {
            let height = 2 + peak * usize::from(level.min(100)) / 100;
            for y in 16 - height..16 + height {
                for x in 3 + bar * 7..7 + bar * 7 {
                    rgba[(y * SIDE + x) * 4..][..4].copy_from_slice(&[235, 235, 237, 255]);
                }
            }
        }
    } else if waits {
        for y in 17..32 {
            for x in 17..32 {
                let distance = ((x as f64 - 25.0).hypot(y as f64 - 25.0) - 5.0).clamp(0.0, 1.0);
                if distance < 1.0 {
                    rgba[(y * SIDE + x) * 4..][..4].copy_from_slice(&[
                        0xea,
                        0xb6,
                        0x76,
                        ((1.0 - distance) * 255.0) as u8,
                    ]);
                }
            }
        }
    }
    Image::new_owned(rgba, 32, 32)
}

struct StatusMenu(Menu<tauri::Wry>);

pub fn start(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::new(app)?;
    for (id, label) in [("tray-open", "Open Tasktap"), ("tray-settings", "Settings…")] {
        menu.append(&MenuItem::with_id(app, id, label, true, None::<&str>)?)?;
    }
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    menu.append(&MenuItem::with_id(app, "tray-quit", "Quit Tasktap", true, None::<&str>)?)?;
    TrayIconBuilder::with_id(ID)
        .menu(&menu)
        .icon(picture(false, None))
        .icon_as_template(true)
        .tooltip("Tasktap")
        .build(app)?;
    app.manage(StatusMenu(menu));
    refresh(app)
}

pub fn state() -> serde_json::Value {
    let st = STATE.lock().unwrap();
    serde_json::json!({"prompts": st.status.prompts, "level": st.status.level, "error": st.error,
        "description": description(!st.status.prompts.is_empty(),st.shown.and_then(|(_,level)|level))})
}

pub fn menu_event(app: &AppHandle, id: &str) {
    if let Some(terminal) = id.strip_prefix("tray-terminal-") {
        let _ = crate::workspace::show(app, Some(&format!("terminal:{terminal}")));
        return;
    }
    match id {
        "tray-open" => drop(crate::workspace::show(app, None)),
        "tray-settings" => drop(crate::workspace::show(app, Some("settings:thoughts"))),
        "tray-quit" => app.exit(0),
        other => crate::workspace::on_menu(app, other),
    }
}

pub fn update(app: &AppHandle, status: Status) {
    STATE.lock().unwrap().status = status;
    redraw(app);
}

pub fn capture_status(app: &AppHandle, error: Option<&str>) {
    STATE.lock().unwrap().error = error.map(str::to_owned);
    redraw(app);
}

pub fn redraw(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Err(e) = refresh(&handle) {
            eprintln!("Tasktap status menu: {e}");
        }
    });
}

fn refresh(app: &AppHandle) -> tauri::Result<()> {
    let Some(tray) = app.tray_by_id(ID) else { return Ok(()) };
    let mut st = STATE.lock().unwrap();
    let waits = !st.status.prompts.is_empty();
    let level = st.status.level.filter(|_| !crate::presence::front());
    if st.shown != Some((waits, level)) {
        let text = description(waits, level);
        tray.set_icon_with_as_template(Some(picture(waits, level)), level.is_some() || !waits)?;
        tray.set_tooltip(Some(text))?;
        #[cfg(target_os = "macos")]
        tray.with_inner_tray_icon(move |icon| {
            use objc2_foundation::NSString;
            if let Some(button) = icon.ns_status_item().and_then(|item| item.button(crate::native::mtm())) {
                let label = NSString::from_str(text);
                if let Some(image) = button.image() {
                    image.setAccessibilityDescription(Some(&label));
                }
                unsafe {
                    let _: () = objc2::msg_send![&*button,setAccessibilityLabel:&*label];
                }
            }
        })?;
        st.shown = Some((waits, level));
    }
    let mut rows = Vec::new();
    if let Some(error) = &st.error {
        rows.push(("tray-error".to_owned(), error.clone()));
    }
    rows.extend(st.status.prompts.iter().map(|q| (format!("tray-terminal-{}", q.terminal), q.label.clone())));
    if rows != st.menu {
        let menu = &app.state::<StatusMenu>().0;
        for _ in 0..st.menu.len() + usize::from(!st.menu.is_empty()) {
            menu.remove_at(0)?;
        }
        if !rows.is_empty() {
            menu.prepend(&PredefinedMenuItem::separator(app)?)?;
        }
        for (id, label) in rows.iter().rev() {
            menu.prepend(&MenuItem::with_id(app, id, label.replace('&', "&&"), id != "tray-error", None::<&str>)?)?;
        }
        st.menu = rows;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waiting_names_the_prompt_and_only_its_first_line() {
        let q = Prompt::new("t".into(), "Codex", "Tea", "\n Which tea?\n1. Green");
        assert_eq!(q.label, "Codex — Tea — Which tea?");
        assert_eq!(description(true, None), "Tasktap — a terminal waits");
        assert_eq!(description(false, None), "Tasktap");
    }

    // The product page uses the same RGBA images delivered to the system tray.
    #[test]
    fn render_status_pictures() {
        let Some(dir) = std::env::var_os("TASKTAP_STATUS_PICTURES") else { return };
        for (name, waits, level) in [("rest", false, None), ("waiting", true, None), ("recording", false, Some(76))] {
            let image = picture(waits, level);
            let file = std::fs::File::create(std::path::Path::new(&dir).join(format!("status-{name}.png"))).unwrap();
            let mut png = png::Encoder::new(file, image.width(), image.height());
            png.set_color(png::ColorType::Rgba);
            png.set_depth(png::BitDepth::Eight);
            png.write_header().unwrap().write_image_data(image.rgba()).unwrap();
        }
    }

    #[test]
    fn waiting_adds_amber_and_recording_draws_the_input_level() {
        let rest = picture(false, None);
        let waiting = picture(true, None);
        let at = (25 * 32 + 25) * 4;
        assert_eq!(&waiting.rgba()[at..at + 4], &[0xea, 0xb6, 0x76, 255]);
        assert_ne!(rest.rgba(), waiting.rgba());
        assert_ne!(picture(true, Some(10)).rgba(), picture(true, Some(80)).rgba());
    }
}
