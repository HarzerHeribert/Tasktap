//! For “How agents use the surface”, a shell tool can name a write as directly as an
//! editor can. Read literal operands from shell syntax without running or expanding it.
use conch_parser::ast::{
    AndOr, Command, ComplexWord, DefaultPipeableCommand, DefaultRedirect, DefaultSimpleWord,
    ListableCommand, PipeableCommand, Redirect, RedirectOrCmdWord, RedirectOrEnvVar, SimpleWord,
    TopLevelWord, Word,
};
use conch_parser::{lexer::Lexer, parse::DefaultParser};
use std::path::{Path, PathBuf};

fn text(word: &TopLevelWord<String>) -> Option<String> {
    fn piece(word: &DefaultSimpleWord) -> Option<&str> {
        match word {
            SimpleWord::Literal(s) | SimpleWord::Escaped(s) => Some(s),
            SimpleWord::Colon => Some(":"),
            _ => None,
        }
    }
    let words = match &word.0 {
        ComplexWord::Single(word) => std::slice::from_ref(word),
        ComplexWord::Concat(words) => words,
    };
    let mut result = String::new();
    for word in words {
        match word {
            Word::Simple(word) => result.push_str(piece(word)?),
            Word::SingleQuoted(s) => result.push_str(s),
            Word::DoubleQuoted(words) => {
                for word in words {
                    result.push_str(piece(word)?);
                }
            }
        }
    }
    Some(result)
}

fn output(redir: &DefaultRedirect) -> Option<String> {
    match redir {
        Redirect::Write(_, path)
        | Redirect::Append(_, path)
        | Redirect::Clobber(_, path)
        | Redirect::ReadWrite(_, path) => text(path),
        _ => None,
    }
}

fn writes(command: &DefaultPipeableCommand, cwd: &mut PathBuf, found: &mut Vec<String>) {
    let path = |s: String| cwd.join(s).to_string_lossy().into_owned();
    let simple = match command {
        PipeableCommand::Compound(group) => {
            found.extend(group.io.iter().filter_map(output).map(path));
            return;
        }
        PipeableCommand::FunctionDef(..) => return,
        PipeableCommand::Simple(simple) => simple,
    };
    let mut redirects = Vec::new();
    for part in &simple.redirects_or_env_vars {
        if let RedirectOrEnvVar::Redirect(redir) = part {
            redirects.push(redir);
        }
    }
    let mut args = Vec::new();
    for part in &simple.redirects_or_cmd_words {
        match part {
            RedirectOrCmdWord::Redirect(redir) => redirects.push(redir),
            RedirectOrCmdWord::CmdWord(word) => args.push(text(word)),
        }
    }
    found.extend(redirects.iter().filter_map(|r| output(r)).map(path));
    let Some(Some(program)) = args.first() else {
        return;
    };
    let name = Path::new(program).file_name().and_then(|s| s.to_str());
    let operands = &args[1..];
    match name {
        Some("apply_patch") => {
            // Codex also reports a native patch through exec_command as a Bash heredoc.
            for redir in redirects {
                if let Redirect::Heredoc(_, body) = redir
                    && let Some(patch) = text(body)
                {
                    found.extend(super::patch_paths(&patch).into_iter().map(path));
                }
            }
        }
        Some("cd") => {
            if let [Some(dir)] = operands {
                cwd.push(dir);
            }
        }
        Some("tee" | "touch" | "rm" | "rmdir" | "mkdir" | "mv") => {
            found.extend(
                operands
                    .iter()
                    .flatten()
                    .filter(|s| !s.starts_with('-'))
                    .cloned()
                    .map(path),
            );
        }
        Some("cp") => {
            if let Some(Some(dest)) = operands.last() {
                found.push(path(dest.clone()));
            }
        }
        _ => {}
    }
}

pub(super) fn paths(command: &str) -> Vec<String> {
    let mut cwd = PathBuf::new();
    let mut found = Vec::new();
    for command in DefaultParser::new(Lexer::new(command.chars()))
        .into_iter()
        .map_while(Result::ok)
    {
        let (Command::List(list) | Command::Job(list)) = command.0;
        let rest = list.rest.into_iter().map(|item| match item {
            AndOr::And(c) | AndOr::Or(c) => c,
        });
        for part in std::iter::once(list.first).chain(rest) {
            match part {
                ListableCommand::Single(c) => writes(&c, &mut cwd, &mut found),
                ListableCommand::Pipe(_, stages) => {
                    for stage in stages {
                        writes(&stage, &mut cwd.clone(), &mut found);
                    }
                }
            }
        }
    }
    found
}
