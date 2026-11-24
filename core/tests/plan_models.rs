//! “Routing” and “Settings › Models”, through the same calls as the Composer.
mod common;
use common::*;
use tasktap_proto::*;

#[test]
fn open_projects_start_once_unassigned_words_wait_and_only_sidebar_names_switch() {
    let mut s = Scene::new("direct");
    let clock = s.project("Harbour Clock");
    let note = ThoughtId::mint();
    s.w.ok::<call::ThoughtCapture>(&typed(note, "Sort the photos"));
    assert_eq!(s.w.model.thought(note).mode, Mode::Note);
    assert!(s.log().launched.is_empty());
    let name = Hint {
        text: "harbour clock".into(),
        current: None,
        view: Some(s.project),
    };
    let hint = s.w.ok::<call::RouteHint>(&name);
    assert!(
        matches!(hint,Route::Clear{to:Place::Project(id),brief,..} if id==clock && brief.is_empty())
    );
    assert!(s.log().launched.is_empty());
    let id = ThoughtId::mint();
    let capture = Capture {
        project_id: Some(clock),
        ..typed(id, "Sort the photos")
    };
    s.w.ok::<call::ThoughtCapture>(&capture);
    s.w.ok::<call::ThoughtCapture>(&capture);
    let t = s.w.model.thought(id);
    assert_eq!(
        (t.status, t.project_id, t.hold_until),
        (Status::Working, Some(clock), None)
    );
    assert!(t.route.is_none());
    assert_eq!(s.log().launched.len(), 1);
    s.w.ok::<call::ProjectClose>(&CloseProject {
        id: clock,
        stop: true,
    });
    assert_eq!(s.w.ok::<call::RouteHint>(&name), Route::Unknown);
    let calls = &s.w.c.welcome.calls;
    for retired in [
        "route.preview",
        "route.guess",
        "route.terms",
        "placings.count",
        "placings.clear",
        "projects.find",
        "projects.look",
        "projects.offer",
        "look.add",
    ] {
        assert!(!calls.iter().any(|c| c == retired));
    }
}

#[test]
fn disabled_jobs_stop_before_reading_files_or_looking_up_credentials() {
    let mut s = Scene::new("models-off");
    s.w.ok::<call::OwnModelSet>(&SetOwnModel {
        address: "http://127.0.0.1:1/v1".into(),
        model: "test".into(),
        key: None,
    });
    let mut choices =
        s.w.ok::<call::SettingsModels>(&SettingsValues { set: None })
            .choices;
    assert!(choices.jobs.first_draft);
    choices.jobs.first_draft = false;
    s.w.ok::<call::SettingsModels>(&SettingsValues { set: Some(choices) });
    assert!(
        s.w.ok::<call::HelperDraft>(&Ref {
            id: ProjectId::mint()
        })
        .is_none()
    );
}
