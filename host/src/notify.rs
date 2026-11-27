//! “Home”: while a full-screen app covers Tasktap, show the waiting question or task as a system
//! notification. Clicking it brings the Workspace to the question or Home. The Mac asks permission
//! at the first notification. Windows uses its notification-area icon.
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::AppHandle;

/// The questions a notification was posted for and not taken back yet.
static POSTED: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// `host.notify {question | thought, title, body, session}` from the core: shown where the rule says, and otherwise
/// nothing. A waiting task's notification is named `thought:<id>`, and taken back when the core says it waits no more
/// (`withdrawn`); a question's by `settle`.
pub fn asked(args: &Value) {
    // Every task that waits for the person now, said as this host came to the core (the app started, or the core
    // did): a notification of any other task is taken back, one left from an earlier run of the app too.
    if let Some(waiting) = args["waiting"].as_array() {
        let waiting: Vec<String> = waiting.iter().filter_map(Value::as_str).map(|t| format!("thought:{t}")).collect();
        crate::log(json!({"event": "notify", "waiting": waiting}));
        keep(waiting);
        return;
    }
    let id = match (args["question"].as_str(), args["thought"].as_str()) {
        (Some(question), _) => question.to_owned(),
        (None, Some(thought)) => format!("thought:{thought}"),
        (None, None) => return,
    };
    let question = id.as_str();
    // A task that waited for the person's key and waits no more: what was shown of it is taken back, as a question's
    // is once it is answered (`settle`).
    if args["withdrawn"] == true {
        take_back(question);
        crate::log(json!({"event": "notify", "withdrawn": question}));
        return;
    }
    let (Some(title), Some(body)) = (args["title"].as_str(), args["body"].as_str()) else {
        return;
    };
    let shown = crate::presence::situation().notifies();
    // A check's run never shows anything on the person's screen and never asks the system for anything: it says
    // what would have been shown.
    let passive = crate::notch::NOTCH.lock().unwrap().passive;
    let posted = shown && !passive && post(question, title, body);
    if posted && !question.starts_with("thought:") {
        POSTED.lock().unwrap().push(question.to_owned());
    }
    crate::log(json!({"event": "notify", "question": question, "title": title, "body": body, "shown": shown,
        "posted": posted}));
}

/// A notification was clicked: the window comes forward at its question, which Home or its terminal shows, or at
/// Home for a waiting task (`thought:<id>`).
pub fn clicked(app: &AppHandle, question: &str) {
    crate::log(json!({"event": "notify", "clicked": question}));
    let at = match question.starts_with("thought:") {
        true => question.to_owned(),
        false => format!("question:{question}"),
    };
    let _ = crate::workspace::show(app, Some(&at));
}

/// The questions open now: a notification of one that no longer waits is taken out of the system's list.
pub fn settle(open: &[String]) {
    let gone: Vec<String> = {
        let mut posted = POSTED.lock().unwrap();
        let gone = posted.iter().filter(|q| !open.contains(q)).cloned().collect();
        posted.retain(|q| open.contains(q));
        gone
    };
    for question in gone {
        take_back(&question);
    }
}

#[cfg(target_os = "macos")]
use mac::{keep, post, take_back};
#[cfg(windows)]
pub use windows::clicked_balloon;
#[cfg(windows)]
use windows::{keep, post, take_back};

#[cfg(target_os = "macos")]
mod mac {
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::{Bool, NSObjectProtocol, ProtocolObject};
    use objc2::{define_class, msg_send, AllocAnyThread};
    use objc2_foundation::{NSArray, NSBundle, NSError, NSObject, NSString};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNMutableNotificationContent, UNNotification, UNNotificationRequest,
        UNNotificationResponse, UNUserNotificationCenter, UNUserNotificationCenterDelegate,
    };
    use std::collections::BTreeMap;
    use std::sync::{Arc, LazyLock, Mutex, OnceLock};

    // Permission and delivery finish asynchronously. A later post for the
    // same question has its own ticket so an older callback cannot post it.
    type Tickets = BTreeMap<String, Arc<()>>;
    static TICKETS: LazyLock<Mutex<Tickets>> = LazyLock::new(Default::default);

    fn current(tickets: &Tickets, id: &str, ticket: &Arc<()>) -> bool {
        tickets.get(id).is_some_and(|now| Arc::ptr_eq(now, ticket))
    }

    #[test]
    fn a_permission_reply_only_posts_the_still_waiting_question() {
        let mut tickets = Tickets::new();
        let first = Arc::new(());
        tickets.insert("q".into(), first.clone());
        assert!(current(&tickets, "q", &first));
        tickets.remove("q");
        assert!(!current(&tickets, "q", &first));
        let again = Arc::new(());
        tickets.insert("q".into(), again.clone());
        assert!(!current(&tickets, "q", &first));
        assert!(current(&tickets, "q", &again));
    }

    define_class!(
        // Hears the clicks on Tasktap's notifications.
        #[unsafe(super(NSObject))]
        #[name = "TasktapNotices"]
        struct Notices;

        unsafe impl NSObjectProtocol for Notices {}

        unsafe impl UNUserNotificationCenterDelegate for Notices {
            #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
            fn did_receive(
                &self,
                _center: &UNUserNotificationCenter,
                response: &UNNotificationResponse,
                done: &block2::DynBlock<dyn Fn()>,
            ) {
                let question = response.notification().request().identifier().to_string();
                if let Some(app) = crate::APP.get() {
                    let to = app.clone();
                    let _ = app.run_on_main_thread(move || super::clicked(&to, &question));
                }
                done.call(());
            }
        }
    );

    /// The delegate, made once and kept for as long as the app runs (the centre holds it weakly).
    static DELEGATE: OnceLock<usize> = OnceLock::new();

    /// The system's notification centre, only for an app that is a bundle: elsewhere (a check's bare program) it
    /// would end the app.
    fn center() -> Option<Retained<UNUserNotificationCenter>> {
        let bundle = NSBundle::mainBundle();
        let bundled = bundle.bundleIdentifier().is_some() && bundle.bundlePath().to_string().ends_with(".app");
        if !bundled {
            return None;
        }
        let center = UNUserNotificationCenter::currentNotificationCenter();
        let delegate = *DELEGATE.get_or_init(|| {
            let notices: Retained<Notices> = unsafe { msg_send![Notices::alloc(), init] };
            Retained::into_raw(notices) as usize
        });
        // SAFETY: the delegate lives as long as the app.
        let delegate: &Notices = unsafe { &*(delegate as *const Notices) };
        center.setDelegate(Some(ProtocolObject::from_ref(delegate)));
        Some(center)
    }

    /// Asks for permission the first time (the system asks the person once and remembers the answer), then posts.
    pub fn post(question: &str, title: &str, body: &str) -> bool {
        let Some(center) = center() else { return false };
        let (question, title, body) = (question.to_owned(), title.to_owned(), body.to_owned());
        let ticket = Arc::new(());
        TICKETS.lock().unwrap().insert(question.clone(), ticket.clone());
        let granted = RcBlock::new(move |granted: Bool, _: *mut NSError| {
            let mut tickets = TICKETS.lock().unwrap();
            if !current(&tickets, &question, &ticket) {
                return;
            }
            if !granted.as_bool() {
                tickets.remove(&question);
                crate::log(serde_json::json!({"event": "notify", "allowed": false}));
                return;
            }
            let content = UNMutableNotificationContent::new();
            content.setTitle(&NSString::from_str(&title));
            content.setBody(&NSString::from_str(&body));
            let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
                &NSString::from_str(&question),
                &content,
                None,
            );
            let (id, sent) = (question.clone(), ticket.clone());
            let delivered = RcBlock::new(move |error: *mut NSError| {
                let mut tickets = TICKETS.lock().unwrap();
                if !tickets.contains_key(&id) {
                    remove(&UNUserNotificationCenter::currentNotificationCenter(), &id);
                } else if !error.is_null() && current(&tickets, &id, &sent) {
                    tickets.remove(&id);
                    // SAFETY: the notification centre supplies the error for this call.
                    let why = unsafe { &*error }.localizedDescription().to_string();
                    crate::log(serde_json::json!({"event":"notify","error":why}));
                }
            });
            UNUserNotificationCenter::currentNotificationCenter()
                .addNotificationRequest_withCompletionHandler(&request, Some(&delivered));
        });
        center.requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert, &granted);
        true
    }

    pub fn take_back(question: &str) {
        let mut tickets = TICKETS.lock().unwrap();
        tickets.remove(question);
        if let Some(center) = center() {
            remove(&center, question);
        }
    }

    fn remove(center: &UNUserNotificationCenter, question: &str) {
        let ids = NSArray::from_retained_slice(&[NSString::from_str(question)]);
        center.removePendingNotificationRequestsWithIdentifiers(&ids);
        center.removeDeliveredNotificationsWithIdentifiers(&ids);
    }

    /// Takes back every delivered notification of a waiting task (`thought:<id>`) not among `waiting`, those left
    /// from an earlier run of the app too: the system is asked which it still shows.
    pub fn keep(waiting: Vec<String>) {
        let Some(center) = center() else { return };
        {
            let mut tickets = TICKETS.lock().unwrap();
            tickets.retain(|id, _| {
                let keep = !id.starts_with("thought:") || waiting.contains(id);
                if !keep {
                    remove(&center, id);
                }
                keep
            });
        }
        let shown = RcBlock::new(move |delivered: std::ptr::NonNull<NSArray<UNNotification>>| {
            // SAFETY: the system hands the block an array it keeps alive for the call.
            let delivered = unsafe { delivered.as_ref() };
            let tickets = TICKETS.lock().unwrap();
            let gone: Vec<Retained<NSString>> = (delivered.iter())
                .map(|n| n.request().identifier())
                .filter(|id| {
                    let id = id.to_string();
                    id.starts_with("thought:") && !waiting.contains(&id) && !tickets.contains_key(&id)
                })
                .collect();
            if !gone.is_empty() {
                let ids = NSArray::from_retained_slice(&gone);
                UNUserNotificationCenter::currentNotificationCenter().removeDeliveredNotificationsWithIdentifiers(&ids);
            }
        });
        center.getDeliveredNotificationsWithCompletionHandler(&shown);
    }
}

#[cfg(any(windows, test))]
fn balloon_text(field: &mut [u16], text: &str) {
    let mut used = 0;
    for ch in text.chars() {
        let end = used + ch.len_utf16();
        if end >= field.len() {
            break;
        }
        ch.encode_utf16(&mut field[used..end]);
        used = end;
    }
    field[used] = 0;
}

#[test]
fn a_balloon_keeps_a_whole_emoji_or_leaves_it_off() {
    for (text, expected) in [("ab🧭", "ab"), ("a🧭", "a🧭")] {
        let mut field = [0; 4];
        balloon_text(&mut field, text);
        let end = field.iter().position(|c| *c == 0).unwrap();
        assert_eq!(String::from_utf16(&field[..end]).unwrap(), expected);
    }
}

#[cfg(any(windows, test))]
fn post_balloon(last: &Mutex<Option<String>>, question: &str, send: impl FnOnce() -> bool) -> bool {
    let mut last = last.lock().unwrap();
    if !send() {
        return false;
    }
    *last = Some(question.to_owned());
    true
}

#[test]
fn clicking_the_last_balloon_opens_the_one_windows_accepted() {
    let last = Mutex::new(None);
    assert!(post_balloon(&last, "first", || true));
    assert!(!post_balloon(&last, "second", || false));
    assert_eq!(last.lock().unwrap().as_deref(), Some("first"));
}

#[cfg(windows)]
mod windows {
    use std::sync::Mutex;
    use windows_sys::Win32::UI::Shell::{Shell_NotifyIconW, NIF_INFO, NIIF_USER, NIM_MODIFY, NOTIFYICONDATAW};

    /// The question the icon's last notification is about: a click on it says only that it was clicked.
    static LAST: Mutex<Option<String>> = Mutex::new(None);

    fn icon() -> Option<NOTIFYICONDATAW> {
        let tray = crate::tray::state();
        if tray["added"] != true {
            return None;
        }
        // SAFETY: a structure of numbers and arrays; all zero is "nothing".
        let mut data: NOTIFYICONDATAW = unsafe { std::mem::zeroed() };
        data.cbSize = size_of::<NOTIFYICONDATAW>() as u32;
        data.hWnd = tray["window"].as_i64()? as isize as _;
        data.uID = crate::tray::ID;
        data.uFlags = NIF_INFO;
        Some(data)
    }

    pub fn post(question: &str, title: &str, body: &str) -> bool {
        let Some(mut data) = icon() else { return false };
        data.dwInfoFlags = NIIF_USER;
        super::balloon_text(&mut data.szInfoTitle, title);
        super::balloon_text(&mut data.szInfo, body);
        // SAFETY: `data` is whole and names the icon this app added.
        super::post_balloon(&LAST, question, || unsafe { Shell_NotifyIconW(NIM_MODIFY, &data) != 0 })
    }

    /// An empty notification takes the icon's last one away.
    pub fn take_back(question: &str) {
        let mut last = LAST.lock().unwrap();
        if last.as_deref() != Some(question) {
            return;
        }
        *last = None;
        if let Some(data) = icon() {
            // SAFETY: as above.
            unsafe { Shell_NotifyIconW(NIM_MODIFY, &data) };
        }
    }

    /// The icon's notification, where it is of a waiting task (`thought:<id>`) not among `waiting`, is taken back.
    pub fn keep(waiting: Vec<String>) {
        let last = LAST.lock().unwrap().clone();
        if let Some(last) = last.filter(|l| l.starts_with("thought:") && !waiting.contains(l)) {
            take_back(&last);
        }
    }

    /// The icon's notification was clicked (`NIN_BALLOONUSERCLICK`).
    pub fn clicked_balloon(app: &tauri::AppHandle) {
        if let Some(question) = LAST.lock().unwrap().take() {
            super::clicked(app, &question);
        }
    }
}
