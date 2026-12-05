//! The status item and tray menu from “Terminals first”. The core supplies the same
//! waiting terminals to every platform, even when the workspace window is closed.
use serde::Serialize;
use std::sync::{LazyLock, Mutex};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
#[cfg(not(target_os = "macos"))]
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
    shown: Option<(bool, Option<u8>, bool)>,
    menu: Vec<(String, String)>,
}
static STATE: LazyLock<Mutex<State>> = LazyLock::new(|| Mutex::new(State::default()));
#[cfg(not(target_os = "macos"))]
const ID: &str = "align52-status";

fn description(waits: bool, level: Option<u8>) -> &'static str {
    match (level, waits) {
        (Some(_), _) => "Align52 recording",
        (_, true) => "Align52 — a terminal waits",
        _ => "Align52",
    }
}

fn picture(waits: bool, level: Option<u8>, light: bool) -> Image<'static> {
    const SIDE: usize = 32;
    fn decode(bytes: &[u8]) -> Vec<u8> {
        let decoder = png::Decoder::new(std::io::Cursor::new(bytes));
        let mut reader = decoder.read_info().expect("Align52 mark");
        let mut rgba = vec![0; reader.output_buffer_size().expect("32 px mark")];
        reader.next_frame(&mut rgba).expect("Align52 mark pixels");
        rgba
    }
    static DARK: LazyLock<Vec<u8>> = LazyLock::new(|| decode(include_bytes!("../icons/tray/dark-32.png")));
    static LIGHT: LazyLock<Vec<u8>> = LazyLock::new(|| decode(include_bytes!("../icons/tray/light-32.png")));
    let mut rgba = if light { LIGHT.clone() } else { DARK.clone() };
    if let Some(level) = level {
        rgba.fill(0);
        // Four bars leave a visible microphone level even during a quiet breath.
        for (bar, peak) in [8, 15, 12, 6].into_iter().enumerate() {
            let height = 2 + peak * usize::from(level.min(100)) / 100;
            for y in 16 - height..16 + height {
                for x in 3 + bar * 7..7 + bar * 7 {
                    rgba[(y * SIDE + x) * 4..][..4].copy_from_slice(if light {
                        &[32, 32, 36, 255]
                    } else {
                        &[235, 235, 237, 255]
                    });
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
    for (id, label) in [("tray-open", "Open Align52"), ("tray-settings", "Settings…")] {
        menu.append(&MenuItem::with_id(app, id, label, true, None::<&str>)?)?;
    }
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    menu.append(&MenuItem::with_id(app, "tray-quit", "Quit Align52", true, None::<&str>)?)?;
    #[cfg(not(target_os = "macos"))]
    TrayIconBuilder::with_id(ID).menu(&menu).icon(picture(false, None, false)).tooltip("Align52").build(app)?;
    #[cfg(target_os = "macos")]
    mac::start(&menu);
    app.manage(StatusMenu(menu));
    refresh(app)
}

pub fn state() -> serde_json::Value {
    let st = STATE.lock().unwrap();
    serde_json::json!({"prompts": st.status.prompts, "level": st.status.level, "error": st.error,
        "description": description(!st.status.prompts.is_empty(),st.shown.and_then(|(_,level,_)|level))})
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
            eprintln!("Align52 status menu: {e}");
        }
    });
}

#[cfg(windows)]
fn light_surface() -> bool {
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<_>>();
    let mut light = 0u32;
    let mut size = size_of::<u32>() as u32;
    // Windows keeps the taskbar colour separately from the app's colour.
    let result = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            wide(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize").as_ptr(),
            wide("SystemUsesLightTheme").as_ptr(),
            RRF_RT_REG_DWORD,
            std::ptr::null_mut(),
            (&mut light as *mut u32).cast(),
            &mut size,
        )
    };
    result == 0 && light != 0
}
#[cfg(not(any(windows, target_os = "macos")))]
fn light_surface() -> bool {
    use gtk::prelude::*;
    gtk::Settings::default().is_some_and(|s| {
        !s.is_gtk_application_prefer_dark_theme()
            && !s.gtk_theme_name().is_some_and(|name| name.to_lowercase().contains("dark"))
    })
}

fn refresh(app: &AppHandle) -> tauri::Result<()> {
    let mut st = STATE.lock().unwrap();
    let waits = !st.status.prompts.is_empty();
    let level = st.status.level.filter(|_| !crate::presence::status_front());
    #[cfg(target_os = "macos")]
    let light = mac::light();
    #[cfg(not(target_os = "macos"))]
    let light = light_surface();
    if st.shown != Some((waits, level, light)) {
        #[cfg(any(windows, target_os = "macos"))]
        let text = description(waits, level);
        let image = picture(waits, level, light);
        #[cfg(target_os = "macos")]
        mac::draw(&image, level.is_some() || !waits, !waits && level.is_none(), text);
        #[cfg(not(target_os = "macos"))]
        if let Some(tray) = app.tray_by_id(ID) {
            tray.set_icon(Some(image))?;
            #[cfg(windows)]
            tray.set_tooltip(Some(text))?;
        }
        st.shown = Some((waits, level, light));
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

// A native NSStatusItem owns its NSMenu for its entire life. AppKit can then
// expose the same menu to pointer users, VoiceOver, and Accessibility clients.
#[cfg(target_os = "macos")]
mod mac {
    use super::*;
    use objc2::rc::Retained;
    use objc2_app_kit::{NSImage, NSMenu, NSStatusBar, NSStatusItem, NSVariableStatusItemLength};
    use objc2_foundation::{NSData, NSSize, NSString};
    thread_local! {
        static ITEM: std::cell::OnceCell<Retained<NSStatusItem>> = const { std::cell::OnceCell::new() };
    }
    pub fn start(menu: &impl tauri::menu::ContextMenu) {
        let item = NSStatusBar::systemStatusBar().statusItemWithLength(NSVariableStatusItemLength);
        // Tauri owns the menu. AppKit retains it when assigned to the status item.
        let native = unsafe { &*(menu.inner_context().ns_menu() as *const NSMenu) };
        item.setMenu(Some(native));
        ITEM.with(|slot| {
            let _ = slot.set(item);
        });
    }

    pub fn light() -> bool {
        use objc2_app_kit::NSAppearanceCustomization;
        ITEM.with(|slot| {
            slot.get()
                .and_then(|item| item.button(crate::native::mtm()))
                .is_some_and(|button| !button.effectiveAppearance().name().to_string().contains("Dark"))
        })
    }

    fn rest_template() -> Retained<NSImage> {
        use objc2::AnyThread;
        use objc2_app_kit::NSBitmapImageRep;
        static T1X: &[u8] = include_bytes!("../icons/tray/template-18.png");
        static T2X: &[u8] = include_bytes!("../icons/tray/template-36.png");
        let size = NSSize::new(18.0, 18.0);
        let image = NSImage::initWithSize(NSImage::alloc(), size);
        for bytes in [T1X, T2X] {
            if let Some(rep) = NSBitmapImageRep::imageRepWithData(&NSData::with_bytes(bytes)) {
                rep.setSize(size);
                image.addRepresentation(&rep);
            }
        }
        image.setTemplate(true);
        image
    }

    pub fn draw(image: &Image<'_>, template: bool, rest: bool, text: &str) {
        use objc2::AnyThread;
        let mtm = crate::native::mtm();
        let image = if rest {
            rest_template()
        } else {
            let mut bytes = Vec::new();
            {
                let mut png = png::Encoder::new(&mut bytes, image.width(), image.height());
                png.set_color(png::ColorType::Rgba);
                png.set_depth(png::BitDepth::Eight);
                png.write_header().expect("status image").write_image_data(image.rgba()).expect("status pixels");
            }
            let image = NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(&bytes)).expect("status image");
            image.setSize(NSSize::new(18.0, 18.0));
            image.setTemplate(template);
            image
        };
        let label = NSString::from_str(text);
        image.setAccessibilityDescription(Some(&label));
        ITEM.with(|slot| {
            if let Some(button) = slot.get().and_then(|item| item.button(mtm)) {
                button.setImage(Some(&image));
                button.setToolTip(Some(&label));
                unsafe {
                    let _: () = objc2::msg_send![&*button, setAccessibilityLabel:&*label];
                }
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waiting_names_the_prompt_and_only_its_first_line() {
        let q = Prompt::new("t".into(), "Codex", "Tea", "\n Which tea?\n1. Green");
        assert_eq!(q.label, "Codex — Tea — Which tea?");
        assert_eq!(description(true, None), "Align52 — a terminal waits");
        assert_eq!(description(false, None), "Align52");
    }

    // The product page uses the same RGBA images delivered to the system tray.
    #[test]
    fn render_status_pictures() {
        let Some(dir) = std::env::var_os("ALIGN52_STATUS_PICTURES") else { return };
        for (name, waits, level) in [("rest", false, None), ("waiting", true, None), ("recording", false, Some(76))] {
            let image = picture(waits, level, false);
            let file = std::fs::File::create(std::path::Path::new(&dir).join(format!("status-{name}.png"))).unwrap();
            let mut png = png::Encoder::new(file, image.width(), image.height());
            png.set_color(png::ColorType::Rgba);
            png.set_depth(png::BitDepth::Eight);
            png.write_header().unwrap().write_image_data(image.rgba()).unwrap();
        }
    }

    #[test]
    fn waiting_adds_amber_and_recording_draws_the_input_level() {
        let rest = picture(false, None, false);
        let waiting = picture(true, None, false);
        let at = (25 * 32 + 25) * 4;
        assert_eq!(&waiting.rgba()[at..at + 4], &[0xea, 0xb6, 0x76, 255]);
        assert_ne!(rest.rgba(), waiting.rgba());
        assert_ne!(rest.rgba(), picture(false, None, true).rgba());
        assert_ne!(picture(true, Some(10), false).rgba(), picture(true, Some(80), false).rgba());
    }
}
