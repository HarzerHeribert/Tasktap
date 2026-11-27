//! Keys in the system's credential store (design §8, "Keys"). What needs
//! no store is proven here; the real store of each system is exercised by
//! one test that only runs when asked for by hand, on an entry of a
//! service named so that nobody mistakes it:
//!
//! `cargo test -p tasktap-core --test secrets -- --ignored`

use tasktap_core::secrets::{System, Vault, plain};

/// The service the test's one entry is stored under, and its name there.
const SERVICE: &str = "Tasktap test (safe to delete)";
const NAME: &str = "https://speech.test.invalid/v1";

#[test]
fn a_key_and_its_name_need_no_escaping_anywhere() {
    for fine in ["sk-proj_ABC-123.xyz+/=:~", "gsk_0", NAME, &"k".repeat(512)] {
        assert!(plain(fine), "{fine}");
    }
    for odd in [
        "",
        "two words",
        "a\"quote",
        "back\\slash",
        "line\nbreak",
        "tab\t",
        "schlüssel",
        &"k".repeat(513),
    ] {
        assert!(!plain(odd), "{odd:?}");
    }
}

#[test]
fn the_systems_store_is_not_asked_about_what_it_could_not_hold() {
    // Refused before any tool is started or any store touched.
    let store = System(SERVICE);
    for (name, key) in [
        ("two words", "SECRET"),
        (NAME, "SECRET\"quoted"),
        (NAME, ""),
        ("", "SECRET"),
    ] {
        let refused = store.set(name, key).unwrap_err();
        assert!(refused.contains("printable"), "{refused}");
        // Why it was refused never repeats the key.
        assert!(!refused.contains("SECRET"), "{refused}");
    }
    assert!(store.get("a\\b").is_err());
    assert!(store.remove("a b").is_err());
}

/// The real store of this system: the Keychain through `security` on the
/// Mac, the Credential Manager on Windows, the Secret Service through
/// `secret-tool` on Linux. It sets, reads, replaces and removes one entry
/// of the test service and leaves nothing behind. On the Mac no dialog may
/// appear at any point: one would stop the test for 10 s and fail it.
#[test]
#[ignore = "touches the system's credential store: run by hand"]
fn the_systems_store_keeps_reads_and_removes_a_key() {
    let store = System(SERVICE);
    let (first, second) = ("sk-test_ABC-123.xyz+/=:~", "gsk_second-key");
    store.remove(NAME).unwrap();
    assert_eq!(store.get(NAME).unwrap(), None);
    store.set(NAME, first).unwrap();
    assert_eq!(store.get(NAME).unwrap().as_deref(), Some(first));
    // A second set replaces the first.
    store.set(NAME, second).unwrap();
    assert_eq!(store.get(NAME).unwrap().as_deref(), Some(second));
    // Another name is another entry.
    assert_eq!(store.get("https://other.test.invalid").unwrap(), None);
    store.remove(NAME).unwrap();
    assert_eq!(store.get(NAME).unwrap(), None);
    // Removing what is not there is no failure.
    store.remove(NAME).unwrap();
}

#[test]
fn what_looks_like_a_secret_is_left_out_a_word_at_a_time() {
    use tasktap_core::secrets::redact;
    let mut wrong = Vec::new();
    // (said, as a model is sent it)
    let out = [
        ("my password is hunter2", "my password is [left out]"),
        ("password hunter2", "password [left out]"),
        ("password to hunter2", "password to [left out]"),
        ("Passwort: Sommer", "Passwort: [left out]"),
        (
            "das Passwort lautet Sommer",
            "das Passwort lautet [left out]",
        ),
        ("Passwort ist Sommer2024", "Passwort ist [left out]"),
        ("password=hunter", "[left out]"),
        // After a password word and a joining word, the sentence's rest,
        // six words at most; a line or a sentence's end stops it.
        (
            "my password is correct horse battery staple",
            "my password is [left out] [left out] [left out] [left out]",
        ),
        (
            "the passphrase is one two three four five six seven",
            "the passphrase is [left out] [left out] [left out] [left out] [left out] [left out] seven",
        ),
        (
            "the password is sunshine. Fix the login",
            "the password is [left out] Fix the login",
        ),
        (
            "password: hunter2\nfix the login",
            "password: [left out]\nfix the login",
        ),
        // A label is never taken for the value.
        (
            "ssh key passphrase: blue-monkey",
            "ssh key passphrase: [left out]",
        ),
        ("token=abc123", "[left out]"),
        ("token=abcdef", "[left out]"),
        ("set the secret to xyz789", "set the secret to [left out]"),
        ("the api key Ab1CdEf", "the api key [left out]"),
        ("the token ghx-0a9f", "the token [left out]"),
        ("the DB_PASS is hunter", "the DB_PASS is [left out]"),
        ("export DB_PASS=s3cr3t now", "export [left out] now"),
        ("MYSQL_PWD=foo", "[left out]"),
        ("PGPASSWORD=hunter2 psql", "[left out] psql"),
        ("SMTPPASS=hunter", "[left out]"),
        ("API_TOKEN: abc", "API_TOKEN: [left out]"),
        ("x-api-key: deadbeefcafe", "x-api-key: [left out]"),
        ("pw: hunter2", "pw: [left out]"),
        ("user root pass hunter2", "user root pass [left out]"),
        ("my pin is 4821", "my pin is [left out]"),
        (
            "login with admin / hunter2",
            "login with admin / [left out]",
        ),
        // In a web address, a user's password and the query's values go;
        // where it leads stays.
        (
            "open https://admin:pw123@db.example.com/x",
            "open https://[left out]@db.example.com/x",
        ),
        (
            "redis://:hunter2@localhost:6379",
            "redis://[left out]@localhost:6379",
        ),
        // Only a parameter that names a secret, or looks like one.
        (
            "curl https://api.example.com/v1/items?api_key=abc&page=2#top",
            "curl https://api.example.com/v1/items?api_key=[left out]&page=2#top",
        ),
        (
            "see https://s3.example.com/f?X-Amz-Signature=ab&code=x&ref=sk-abcdefghijklmnop",
            "see https://s3.example.com/f?X-Amz-Signature=[left out]&code=[left out]&ref=[left out]",
        ),
        // The joiner a few words after "password for".
        (
            "the password for staging is hunter2",
            "the password for staging is [left out]",
        ),
        (
            "the passphrase for the gpg key is correct horse battery staple",
            "the passphrase for the gpg key is [left out] [left out] [left out] [left out]",
        ),
        (
            "set the password for the admin account to hunter2",
            "set the password for the admin account to [left out]",
        ),
        (
            "das Passwort für staging ist Sommer",
            "das Passwort für staging ist [left out]",
        ),
        // A user's password on a command line.
        (
            "curl -u admin:hunter2 https://api.example.com",
            "curl -u [left out] https://api.example.com",
        ),
        (
            "curl --user deploy:s3cret https://api.example.com",
            "curl --user [left out] https://api.example.com",
        ),
        ("curl --user=deploy:s3cret", "curl [left out]"),
        ("use sk-proj-abcdefghijklmnop", "use [left out]"),
        (
            "use ghp_abcdefghijklmnopqrstuvwxyz0123 please",
            "use [left out] please",
        ),
        ("key=xyzAKIAIOSFODNN7EXAMPLE", "[left out]"),
        (
            "Authorization: Bearer abcdefghijklmnopqrstuvwxyz",
            "Authorization: Bearer [left out]",
        ),
        (
            "post to https://hooks.slack.com/services/T000/B000/XXXX",
            "post to [left out]",
        ),
        (
            "the jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig",
            "the jwt [left out]",
        ),
        ("QWxhZGRpbjpvcGVuIHNlc2FtZQBvcGVuIHNlc2FtZQxx", "[left out]"),
        ("ThisIsAVeryLongMixedCaseStringWithoutDigits", "[left out]"),
        ("a1b2c3d4e5f6a7b8c9d0e1f2a3b4", "[left out]"),
    ];
    for (said, sent) in out {
        let got = redact(said);
        if got != sent {
            wrong.push(format!("{said:?} -> {got:?}, not {sent:?}"));
        }
    }
    // The review's (2026-11-22): each loses its secret, and keeps no part
    // of it.
    let left = [
        ("set the db password to hunter2", "hunter2"),
        ("the password is Tr0ub4dor&3", "Tr0ub4dor"),
        ("Passwort ist geheim123", "geheim123"),
        ("pw: hunter2", "hunter2"),
        ("DB_PASS=hunter2", "hunter2"),
        ("MYSQL_PWD=s3cretpass", "s3cretpass"),
        (
            "connect to postgres://admin:Tr0ub4dor@10.0.0.5:5432/app",
            "Tr0ub4dor",
        ),
        (
            "clone https://oauth2:glpat-abcdefghij1234567890@gitlab.com/x/y.git",
            "glpat",
        ),
        (
            "curl https://api.example.com/v1/items?api_key=abc123def456",
            "abc123",
        ),
        (
            "curl https://api.example.com/v1/items?key=abc123def456ghi",
            "abc123",
        ),
        (
            "curl -H 'Authorization: Bearer abc123def456ghi789'",
            "abc123",
        ),
        ("Authorization: Bearer 7f3a9c2e1b", "7f3a9c2e1b"),
        (
            concat!(
                "post to https://hooks.slack.com/services/T0123ABCD",
                "/B0123ABCD/abcdefghijklmnopqrstuvwx"
            ),
            "T0123ABCD",
        ),
        (
            "AWS_SECRET_ACCESS_KEY=abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN",
            "abcdefghij",
        ),
        ("-----BEGIN OPENSSH PRIVATE KEY-----", "BEGIN"),
        ("my password is correct horse battery staple", "horse"),
        ("the wifi password is sunshine", "sunshine"),
        ("das Passwort lautet Sommer2024!", "Sommer2024"),
        ("login with admin / hunter2", "hunter2"),
        ("use password hunter2 for staging", "hunter2"),
        ("user root pass hunter2", "hunter2"),
        ("set GITHUB_TOKEN to ghp_abc", "ghp_abc"),
        ("export OPENAI_API_KEY=sk-proj-abc123", "sk-proj"),
        ("the stripe key is rk_test_51Habc", "rk_test"),
        ("the api key is 3f9a1c2b4d5e6f70", "3f9a1c2b4d5e6f70"),
        ("token=abcdef", "abcdef"),
        ("secret: hunter2", "hunter2"),
        ("redis://:hunter2@localhost:6379", "hunter2"),
        ("mongodb+srv://user:pa55@cluster0.mongodb.net", "pa55"),
        ("PGPASSWORD=hunter2 psql", "hunter2"),
        ("auth-token: abc123", "abc123"),
        ("x-api-key: deadbeefcafe", "deadbeefcafe"),
        ("my pin is 4821", "4821"),
        ("ssh key passphrase: blue-monkey", "blue-monkey"),
    ];
    for (said, secret) in left {
        let got = redact(said);
        if got.contains(secret) || !got.contains("[left out]") {
            wrong.push(format!("{said:?} -> {got:?} keeps {secret:?}"));
        }
    }
    let kept = [
        "fix the flaky export test",
        "make the rehearsal timer readable on mobile",
        "rename getUserById to findUserById",
        "bump the version to 1.2.3",
        "the README links to https://example.com/docs/setup",
        "src/components/Header.tsx wraps on small screens",
        "use the useCallback hook in SettingsPanel",
        "the passwordless login is broken",
        "check the keyboard shortcuts",
        "in folio, the login from before",
        // Key, token and secret are words of everyday tasks.
        "fix the key handler",
        "the token count is wrong",
        "rename secret santa list",
        "primary key column",
        "the auth-token is expired",
        "fix the key handler's bug",
        "set the secret to xyz",
        "the key is wrong",
        // A password's field, not a password.
        "make the password field wider",
        "the password reset mail is late",
        // Pass and pin are verbs too.
        "make the tests pass to unblock the release",
        "pin react to the last minor",
        // The review's (2026-11-22).
        "the token count is too high",
        "fix the key handler in the editor",
        "the secret santa list needs sorting",
        "add a password field to the signup form",
        "the password reset email is broken",
        "password strength meter shows red for hunter2-like words",
        "rename the auth-token header to x-auth",
        "the key is to cache the results",
        "the token is expired after 5 minutes",
        "the secret is in the sauce",
        "look at src/components/HeaderNavigation2",
        "the passwords don't match message is wrong",
        "show the key: value pairs in a table",
        "token: rotate it",
        "secret: santa list",
        "migrate to python3.12 and node20",
        "bump react-router-dom to 6.22.3",
        "the user's key handler",
        "set the timeout to 30s",
        "Passwort vergessen link is broken",
        "credentials are stored in the keychain",
        "the credentials page is blank",
        "image sha256:9b2f0c1d3e4a5b6c7d8e9f00112233445566778899aabbccddeeff0011223344",
        // A search's words and a page's number place the task.
        "open https://example.com/search?q=invoice+export&page=2",
        // "password for" a joiner further on than five words, or in the next
        // sentence, says nothing of a password.
        "the password for the new admin user that we add is fine",
        "check the password for staging. It is broken",
        "git add -u src",
    ];
    for said in kept {
        let got = redact(said);
        if got != said {
            wrong.push(format!("{said:?} -> {got:?}, not kept"));
        }
    }
    // What it still leaves out, as agreed: a hash, a UUID, the words after
    // "password is" or "password:", a very long name.
    let over = [
        "revert 3f9a1c2b4d5e6f708192a3b4c5d6e7f8091a2b3c",
        "uuid 550e8400-e29b-41d4-a716-446655440000 not found",
        "the password is too short error appears twice",
        "make the password: field optional",
        "useInfiniteScrollPagination2Hook breaks",
        "ENABLE_FEATURE_FLAG_FOR_BETA_USERS_2024=true",
        "the test test_user_can_reset_password_with_valid_token2 fails",
    ];
    for said in over {
        let got = redact(said);
        if !got.contains("[left out]") {
            wrong.push(format!("{said:?} -> {got:?}, kept after all"));
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

#[test]
fn helper_text_omits_whole_private_keys_even_when_the_file_excerpt_ends_mid_key() {
    use tasktap_core::secrets::{LEFT_OUT, redact};
    for kind in [
        "PRIVATE KEY",
        "OPENSSH PRIVATE KEY",
        "ENCRYPTED PRIVATE KEY",
    ] {
        let beginning =
            format!("before\n-----BEGIN {kind}-----\r\nquietpayload\r\nsecondshortline==");
        assert_eq!(redact(&beginning), format!("before\n{LEFT_OUT}"));
        let complete = format!("{beginning}\r\n-----END {kind}-----\nafter");
        assert_eq!(redact(&complete), format!("before\n{LEFT_OUT}\nafter"));
    }
}
