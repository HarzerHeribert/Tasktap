# Tasktap rebuild plan 2

Written 2026-11-24. This plan replaces the first rebuild plan of 2026-11-17. The first plan's last text is in git: `git show 284694c:docs/rebuild-plan.md`.

**Starting point.** Tasktap 2.1.0 is released and `main` is the branch this plan is built on. The app as released is taken as sound. This plan takes parts of it apart; fine-tuning comes after the rebuild, not before.

Every screen named here is drawn on the owner's plan canvas, "Tasktap Workspace" (a private page, eighteen boards). This file says the same in words, so an agent can work from it alone.

## Why a second plan

The first plan was built on this idea:

> Put a thought in. Tasktap works out where it belongs, starts the work, and comes back only when it needs you or has a result.

Working with it showed where the real problem sits. Starting work is easy. Knowing that an agent understood what the person meant is not, and with three to five agents running nobody can keep watch over what each one assumed. The idea is now:

> Before anything is built, the agent draws what it understood. The person corrects the drawing, not the result.

Tasktap becomes the shared surface where a person and their agents agree on what is built, instead of an endless chat thread or a 3000-line plan file.

## The premise

1. **The person means something.** The picture is in their head.
2. **The person says or scribbles it.** Words and scribbles leave things out.
3. **The agent draws back what it understood,** before any code.
4. **The person points at the gaps.** There are three kinds: misread, made up, left out.
5. **The agreed picture** now exists outside both heads. Every agent builds to the agreed picture. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): a picture holds when the agent shows it, and agreement is reached in chat.*
6. **The agent builds.**
7. **The result is checked against the agreed picture.**

The same works the other way round: an agent that wants to do something shows a picture of its plan before it acts.

The picture takes whatever form helps: a flow, a sketch, a before and after, a metaphor.

## Decisions by the owner, 2026-11-24

1. **Planning, not guardrails.** An agent that knows the desired outcome, and whose roadblocks were cleared in the plan, has no reason to invent a rule or a fallback. Tasktap does not police agents.
2. **The project is the lasting thing.** Sessions are short-lived hands. Nothing on the surface goes blank when no agent runs.
3. **Every agent.** The surface works with Claude Code, Codex and any other agent, so its content lives as plain files in the project folder.
4. **Nothing in the person's own setup is touched.** An agent learns about the surface in what Tasktap passes when it starts the run. Tasktap gives a run its hooks for that run only, as the released app already does to hear what a session is doing, and writes nothing into the person's own agent settings. In the project folder Tasktap writes the plan's folder and its own block of the project's AGENTS.md (decision 23), and nothing else. A session started outside Tasktap gets no hook and feels nothing. (First said as "no hooks"; reworded by the owner on 2026-11-24: the reason was never the hook, it was the person's setup.)
5. **Agents use the surface on their own,** and only when the task needs it. The person never has to say "plan this".
6. **No token burner.** No feature may spend the working agent's own Claude tokens. Local tools come first. The ChatGPT plan is free to use.
7. **Routing across projects goes.** A person wants to be intentional about where a thought goes. Project level is enough.
8. **Home becomes the view across all projects,** with a few numbers. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Home goes; the app opens into the last project.*
9. **A place for agreeing, not a design tool.** Tasktap does not rebuild a drawing program, an ERP or a CRM.
10. **Audio snippets draw their waveform with Slats,** the app's own motion style (`ui/src/motion/slats.ts`).
11. **Things that are changing shimmer.** Whatever an agent is changing in view shows a skeleton loading animation until the change is there.
12. **A click on a project opens its terminals,** as today. Most of the time the person wants to type to an agent.
13. **The Project page and the terminals can be switched between, sit side by side, or each stand in its own window.** Tasktap becomes an app of several windows that folds back into one when the person wants, so a setup with several screens can show both.
14. **The project's plan is in git by default** when the project folder is a repository anyway. Nothing breaks when the plan is not in git. Whether a project's plan goes into git is an option in Settings, not a standing control on the page.
15. **In git is not sharing.** Sharing means a team working on one project through a mirror in the cloud. That is a possible later version and not part of this plan.
16. **The app as released is the starting point.** The rebuild comes first and the checking after it. Open items of earlier releases are not carried in this plan.
17. **The plan cannot go stale, and the app enforces that.** The plan is the collection the person and the agent agreed on, and it is true of the project as it is now. Every element on the Project page has its place in the plan's text, and an element cannot change without its text changing. A change that comes without its text is refused, and the agent is told at once. An agent knows this rule from the start of its session. This is the one place where Tasktap enforces.
18. **Every piece of code has a purpose.** Tasktap keeps a registry that ties code to one element of the plan. The registry knows whether code changed during a run inside Tasktap or outside, shows that, and offers an agent to reconcile plan and code.
19. **Nothing is locked.** Every element of the plan can change, and the plan follows. A decision records what was agreed; it is not a wall, and no hook holds an agent back from code because of it.
20. **Work is not cut small for the app's sake.** An agent can change ten thousand lines in one sitting. Tasktap does not need to know which part a running agent is on.
21. **How agents behave is the person's to set.** Settings gets a Behaviour section that nudges agents to behave a certain way, and the person changes it to their liking. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Behaviour keeps only the sentences told to every agent; no choice makes work wait.*
22. **A change to the plan reaches the agents building it at once.** A change by the person holds the moment it is made, and every agent running in that project is told as soon as its tool allows. The agent follows the changed plan and says nothing about the change. An agent gives an opinion when the person asks for one, and only then. (First written the same day as "a change reaches an agent with its next run"; changed by the owner.)
23. **Tasktap writes the project's AGENTS.md,** so an agent started outside Tasktap reads the project too.
24. **No map of projects.** The sidebar has "New project": open a folder or create a new one. Tasktap knows the projects the person opened or created, and looks for no others.
25. **Tasktap has a small helper of its own for the plan.** The helper runs on the person's ChatGPT sign-in or on a local model, never on the working agent's tokens. What the helper does was left to this plan.
26. **An agent can be started on a local model.** The person sets up the local model in Settings, and Tasktap then offers to start their agents on it.

## Words

| Word | Means |
| --- | --- |
| Home | The view across all projects. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Home goes.* |
| Project | A folder. A project lasts and owns the plan. An open project is what the first plan and the app's code call a workspace. |
| Part, package | Pieces of the plan. Parts and packages are on the Project page. |
| Session | One agent or one shell in a terminal. A session is short-lived. A session belongs to a project and, when sent off from a package, to that package. |
| Scratch | Loose terminals with no project and no plan. |

"Workspace" stays only as the name of the window.

## The workspace

Terminals stay the workspace. A click on a project's name opens the project where the person left it, with the cursor in the terminal.

**Everything is a tab.** A project's view is tabs and nested splits, as today (`ui/src/workspace/layout.ts`), and a preview is already a tab that opens beside its terminal (`ui/src/workspace/preview.tsx`). This plan adds:

1. **The Project tab.** The Project page is a tab of its project, first in the tab row, one per project. A project with nothing running shows its Project tab.
2. **Pictures.** A picture opens beside the terminal of the agent that showed it, the way a preview does today. Nothing opens until an agent shows something or the person presses Draw. A session with a picture waiting carries the amber dot. On a narrow window the picture is a tab next to the terminal. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): no picture waits, and amber means a terminal waits at an agent's prompt.*
3. **A Draw key in the Composer,** on every screen.

**Three arrangements of one project:**

| Arrangement | How |
| --- | --- |
| Switch | The Project tab and the terminals share the tab row. One key jumps between the Project tab and the terminal the person was in. |
| Side by side | The Project tab is dragged to an edge, as any tab can be today. |
| Own window | The Project tab is popped out into a window of its own, for a second screen. Closing that window folds the Project tab back in. |

- **New work:** popping out one tab. Today only a whole project pops out ("Open Workspace in New Window"). The Project tab comes first; single terminals can follow.
- **The keyboard stays put.** A picture or a change to the plan never takes the keyboard from the terminal the person is typing in. The tab gets a mark and waits.
- **One rule of the first plan changes.** A window that is not the one in use stood still, so a Tasktap in the background cost nothing. A Project page on a second screen is such a window. A visible Project page now animates its changes, and nothing else in that window moves.

**The sidebar** shows projects and what runs in them:

- Home, with the count of what needs the person. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Home goes; For later and a find field over finished tasks take its place in the sidebar.*
- Each open project by its name, foldable. A folded project shows how many of its sessions need the person.
- Under a project, its sessions only: the agent's own mark, what the session works on, and its state. A session sent off from a package carries the package's name; any other keeps its own title, as today.
- New project, under the last project. It asks one thing: open a folder, or create a new one with a name and a place. Both exist in the released app, as "Open a folder…" and as the Composer's "New project" row.
- Scratch, last.

The sidebar lists the projects the person opened or created. Tasktap looks for no others (decision 24).

Parts, packages, pictures and Look are not in the sidebar: they are on the Project page. A worker's copy of a project never appears as an entry of its own.

Where everything else lives:

| Thing | Place |
| --- | --- |
| Purpose, parts, decisions, open questions | Project page |
| Look (theme, mood, rules, previews) | A strip on the Project page that zooms open |
| Flow, states, looks, decisions of one part | Inside the part, after opening the part |
| Agreed pictures | On the part they belong to |
| Packages ready to build | On their part, each with a Build key |
| Results, things that need the person | Home and the notch. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): results show at their session and package, and the notch counts terminals that wait.* |
| Messages between agents | On the package or terminal they concern |

Not offered: a chat window, a kanban, a screen about agents.

## The project page

The project page is what an AGENTS.md says, visualized. It shows, top to bottom: the purpose in one sentence, the parts, the look strip, the open questions and what is decided. Agents get the same content as text in their start brief.

A part opens into its own views: Flow, States, Looks, Decisions and Packages. The notation is loose (boxes, arrows, groups, sketches) with plain text underneath, so every agent can read and write it. The same views carry over to other kinds of work with different words.

**A part shows its picture** (the owner, 2026-11-25: "would each part get a graphical drawing of its topology or how it is gonna look in the ui?"). A part has up to two faces: how the part works (its structure, flow or decisions) and how the part looks (a screen part). The part's card on the Project page shows the agreed face above the part's name, and the part's page opens with that face. A part without a picture shows its name and its sentence, and nothing stands in the picture's place. The picture arrives when an agent shows one for a task on that part, or when the person draws on the pad and names the part. In the pad, Ask for a drawing has the agent draw the part from its purpose, steps, states, decisions and code, and that drawing arrives as a draw-back to point at and agree. No agent is started only to draw a part.

**A project that starts with nothing** (the owner, 2026-11-25: "a user is not lost in an empty project"). The Project page never shows empty sections with a zero beside each name. A page with no purpose shows one thing: the question what the project is for, as a field in the page's own hand, with one key under it. A section appears when its first entry exists or when the step before it is done.

- **A new, empty folder.** The page asks what the project is for. The person types the purpose, or sketches it on the pad from the Composer's Draw key. From that purpose the agent on the Composer's chip proposes the parts as one draft. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the drafted parts hold at once with the agent's mark.*
- **A folder with code and no plan.** The page says what Tasktap found (the README, the number of source files, the top folders) and offers the first draft. With the helper on, the draft is there on opening: a purpose and parts, dashed, each naming the folders the part was read from. With the helper off, one key drafts the project with the agent on the chip, and the person can still type the purpose instead. Code counts as "no part yet" until parts exist, then the page offers to map that code.
- **A folder that brings its plan.** A cloned project with `.tasktap/project/` opens on that plan.

Opening a folder writes nothing into it. `.tasktap/project/` is created when the person takes or writes the first entry. The terminals of a project work from the first second, whether the project has a plan or not. No other view carries an invitation for what could be there.

**The surface shows what is there** (the owner, 2026-11-25: "please dont bombard user with things to do. The better workflow is the user finding out about features by an agent doing something with the available tools and or pointing the user at it"). A screen shows what exists and at most one next step. A screen never lists what could be done on it. The person learns what Tasktap can do by seeing an agent do it.

- **Nothing stands in an empty place.** A part without a picture has no picture area. A view of a part (Flow, States, Looks, Decisions, Packages) appears as a tab with its first entry. Look, the package list and the registry show what they hold and show nothing where they hold nothing. One quiet Add in a page's header is the person's own way to add by hand.
- **A draft is one thing.** What an agent or the helper proposes for a project arrives as one draft with one key that takes the draft. The person changes or leaves a single entry of the draft by touching that entry. Needs you counts the draft once. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): nothing is taken; every drafted entry holds and can be changed or taken back.*
- **Agents fill the plan while they work.** An agent on a task uses `tasktap project` as part of that task: the agent proposes the purpose where the project has none, proposes the part for code the agent touched, and shows a picture where the task changes what the person sees. No run is started only to fill the plan, except on the drafting key and by the helper. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): agents write these entries, and the entries hold at once.*
- **Agents point.** `tasktap project point <place> --says <sentence>` leads the person to a place: an element of the plan, a picture, a package, or a place of the surface (the pad, Look, the registry, a page of Settings). The pointer shows as one line at the agent's task in the sidebar and above the agent's terminal. Pressing the line opens the place as a pane beside that terminal. A pointer opens nothing by itself, takes no keyboard and does not count under Needs you. The start brief tells the agent in one sentence to point where the person should look, and to point at the pad where a sketch from the person answers faster than words.

Both sides handle the same things. An agent's change is drawn dashed and carries the agent's mark until the person takes it. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): an agent's change holds at once with its mark and a "new" sign until seen.*

**The Project page is a board** (the owner, 2026-11-25: "i dont see an endless canvas to pin and build things on like a project miro board which i would really want and i think it ties in nicely with the components"). The Project page is one endless board per project. The purpose and the parts stand on the board as cards, and the person and the agents pin things beside them.

- **What stands on the board.** The purpose, each part with its picture, and pins. A pin is a picture (a dropped or pasted image, a mock an agent showed, an agreed drawing), a note of typed words, or a hand drawing. A line joins two things and follows them when they move.
- **A connection says what it means.** A line leaves the middle of the side that faces the other thing and bends into the other thing as one smooth curve; a line never ends at a corner or runs through a card's words. A connection takes the short way: it may cross another connection, it bends around a card in between only where that way is short, and it never loops around the board. A connection has a kind, shown by its stroke and its head, as people draw software: "joins" (a plain line), "leads to" (an arrow), "refers to" (a dashed line with an open arrow) and "is a kind of" (a line with a hollow triangle at the thing inherited from). A selected thing shows a small handle on each side, and dragging from a handle to another thing makes a connection. A selected connection shows its kind, its words and a key that turns it around. A pen stroke drawn from one thing to another becomes a connection. An agent reads a part's connections as sentences ("Tea picker refers to Tea list") and joins things with `tasktap project join <from> <to> --as <kind> --says <words>`.
- **Moving around.** Two fingers pan, a pinch or Command with scrolling zooms, and one key fits everything into view. A board opens fitted to what it holds. A part's card opens the part as before.
- **Building on the board.** Taking a draft puts the draft's parts on the board in a tidy first layout, and a new part lands beside the parts already there. A thing stays where the person puts it. A pin dropped on a part's card belongs to that part, moves with the card and shows on the part's page. Pasting or dropping an image pins the image where the pointer is. The pen draws on the board with the pad's own strokes, and a hand drawing on the board can ask for a draw-back as on the pad. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): drafted parts land on the board when they are written.*
- **The board and a task.** What the person has selected on the board goes with the task from the Composer: the task's brief names the selected parts and pins. A note or a drawing pinned on a part reaches an agent working at that part through `tasktap project read`, as words and a file path, never as a picture pressed into the brief.
- **Agents on the board.** `tasktap project pin <file or words> --at <place> --says <sentence>` pins a picture or a note at a part or beside another pin. An agent's pin carries the agent's mark, is no proposal and does not count under Needs you. `tasktap project point` takes a place on the board, and following the pointer moves the board to that place. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Needs you goes.*
- **Kept with the plan.** The board lives in `.tasktap/project/board/`: the places of things, the pins and their files. The board is written with the first thing the person takes or pins, never on opening a folder. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the first written entry or pin creates the folder.*
- **The board stays quiet.** At rest the board shows what stands on it, the page's one Add (part, note, picture, drawing) and the key that fits everything into view. A thing shows its own keys when the person selects it. There is no tool bar.
- **Left out:** a second person's cursor, comments, templates, sticky-note colours, frames, voting and export. The board is the plan laid out, not a whiteboard product.

## The project's folder

The content of the Project page lives in `.tasktap/project/` in the project folder (`purpose.md`, `parts.md`, `flow/<part>.md`, `decided.md`, `open.md`, `packages/<name>.md`, `scratch/`, `look/`). Agents use the content through one command: `tasktap project read`, `propose part`, `propose step`, `ask --at`, `show <file>`. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the write verbs hold at once; `propose`, `ask` and `wait` go (see `docs/project-command.md`).*

- **In git by default** when the project folder is a repository. Tasktap never commits: the files show up as changes, to be committed with the work.
- **The same without git.** The Project page works unchanged when the folder is no repository, when the project's own ignore file leaves `.tasktap` out, and when the option is off.
- **The option is in Settings › Projects,** per project. When the option is off, Tasktap keeps the folder out of git with an ignore file inside `.tasktap`, and touches none of the person's files.
- **In the folder:** everything that is the plan. That includes scribbles and an agent's proposals the person has not taken yet. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): no proposals exist any more.*
- **Not in the folder:** which sessions run, the records of runs, messages between running agents, and usage. These are about one machine and stay in Tasktap's own data there.

Three consequences:

- **Worker copies.** A worker runs in its own copy of the project on its own branch (`core/src/isolate.rs`), and that copy carries its own `.tasktap`. The `tasktap project` command always reads and writes the project's main folder, never the copy.
- **Branches.** The plan follows the branch that is checked out. A change to the plan made on a branch reaches `main` with the merge, so the Project page changes when the person switches branches.
- **Proposals show in git.** Because proposals are in the folder, an agent's proposal shows as a changed file before the person has taken it. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): an agent's write shows in Git as the changed plan file it is.*

To settle while building package 1: whether large media (video, renders) goes into git.

### AGENTS.md

Tasktap writes the project's `AGENTS.md` (decision 23). An agent started outside Tasktap has no start brief and no hook, and reads the project from that file.

- **What Tasktap writes:** one marked block with the purpose in one sentence, the parts by name, where the plan is (`.tasktap/project/`), and the sentence that the plan changes through the `tasktap project` command. The block points to the plan and does not repeat the plan, so the block stays short (decision 6). *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the block also says that a write holds at once, that the person may change anything, and that an agent asks in its terminal.*
- **Drawn from the plan.** Tasktap rewrites the block when the purpose or the parts change, so the block cannot go stale (decision 17).
- **The person's own text is kept.** In an existing `AGENTS.md` Tasktap changes only its own block. A project without the file gets a file with the block alone.
- **In git like any file of the project.** Tasktap never commits the file.
- **The option is in Settings › Projects,** per project, and is on at first.
- **An agent started by Tasktap** still gets its start brief. The block tells that agent nothing new.

To check while building package 1: which agents' tools read `AGENTS.md` by themselves. A tool that reads only a file of its own name gets nothing from the block.

## The plan stays true

The rules are the owner's (decisions 17 and 18). What follows is how Tasktap enforces them.

### Plan and page

- **One source.** The purpose, parts, steps, decisions, open questions and packages on the Project page are drawn from the plan's files. There is no second copy: changing an element on the page writes its file, and changing the file redraws the element.
- **No picture without a place.** A picture, scribble, render or component shows only through an entry in the plan's text. The entry names the picture's file and says in one sentence what the picture shows, so an agent that cannot see the picture can still read the plan.
- **Refused at once.** Agents change the plan through the `tasktap project` command. The command refuses a picture without a place and a sentence, and a changed picture whose sentence did not change. The refusal says what is missing, so the agent can put it right in the same turn. The start brief names the rule in one sentence.
- **A write around the command is refused too, where the agent's tool takes a hook for one run.** The hook sees the write to `.tasktap/project/` before it happens, refuses it, and gives the agent the reason and the command to use. The table under "How agents use the surface" says which tools allow this.
- **Agreement seals an element.** When the person takes or agrees to an element, Tasktap records a fingerprint of the element's text and of every picture the element points to. A write that no hook caught (a tool without hooks, a write hidden in a shell command, the person's own editor) breaks the seal: the element is drawn as changed and not agreed until the person takes the element again. Tasktap computes the fingerprint on the Mac, with no tokens. Only the person's key writes a seal. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the fingerprint stores the "agreed" mark, which an agent or the person sets and nothing waits for.*
- **The limit.** Tasktap can tell that an element changed and that its agreement no longer holds. Tasktap cannot tell whether the new sentence describes the new picture truthfully. That is what the person's look and the fresh-eyes check are for. Where a helper is set up, the helper leaves a mark when a sentence does not seem to describe its picture (Settings › Models). The mark is a hint, not a proof.

### The code registry

- **What the registry holds.** For each piece of code: the element of the plan the code serves, the code's fingerprint when the element was last agreed, and whether the last change came from a run inside Tasktap.
- **Code is named, not numbered.** A piece of code is a folder, a file, or a named thing in a file (a function, a component, a type). Tasktap finds the lines of a named thing when the code is shown. Line numbers are not stored, because every edit above a piece moves its lines and a stored number would be stale after the first change.
- **Tasktap keeps the registry, not the agent.** The run's hooks already tell Tasktap every tool call of a session, so Tasktap knows which session changed which file as the change happens. When a turn ends with changed code that has no part, the turn ends and the project page lists the files under **No part yet**. The next prompt names the files to the agent.
- **A big sitting stays cheap.** A package or a session may reach across several parts. Changed code in a file that has a part keeps that part. A new file in a folder that has a part takes that part. A worker's new code in a place no part owns takes the part of its package when the package names one part. Only what is left has to be named by the agent, so the list at the end of a turn stays short however much was changed. Where a helper is set up, the list names a likely part beside each piece.
- **One owner.** A piece of code serves one element. Code that several parts use belongs to a part of its own.
- **Changed outside Tasktap.** When a piece's fingerprint differs and no run inside Tasktap accounts for the change, the part shows "changed outside Tasktap" with a Reconcile key. Reconcile starts an agent that reads what changed and proposes the change to the plan. The reconciling agent does not spend the working agent's Claude tokens (decision 6). *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the reviewing agent writes the change, and the change holds at once.*
- **Existing code.** In a project that Tasktap meets for the first time, code starts as "no part yet". The Project page counts that code and nothing is blocked. When a project opens with code that has no part or that changed outside Tasktap, the Project page offers to map or reconcile it with the agent the person chooses, or with the helper. The offer is never a block. Files that git ignores stay out of the registry.
- **Where the registry lives.** Which code serves which element is part of the plan and lives in the project's folder. Which run changed what is about one machine and stays in Tasktap's own data.

### From project to plan

A change in the project reaches the plan by one of three routes:

1. **A package comes back.** The result brings its changes to the plan: what was built and where the worker turned. Keep takes the code and the plan change together. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): a clean result is kept automatically with its plan change.*
2. **A session changes something without a package.** The note of "Do it and note it" is a proposed change on the plan, not a line in the terminal. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the note is a written entry that holds.*
3. **The change comes from outside Tasktap:** the person's own edit, a pull, another tool. The registry shows the change on its part, and Reconcile brings the plan back in line.

## The picture panel

The panel shows one picture at a time: the person's scratch, an agent's draw-back, or a preview an agent posted.

**The scratch pad.** The person draws roughly, with one color per component, to say where something goes. The agent draws the scratch back clean in the same colors, with numbered points to settle and an Agree key. A color with no name is the agent's first question. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the points are the agent's annotations and no key waits for agreement.*

**A drawing is any kind of drawing** (the owner, 2026-11-25: "drawing is not just boxes maybe a human would like to draw how a app works with a decision tree or whatever"). The pad is for a screen, a flow, a decision tree, a sequence between actors, a structure or a metaphor. A color stands for whatever the person names: an area, a step, a choice, an actor. The pad never says "component". The person can type a label onto the drawing. The agent first says which kind of drawing the scratch is, then draws back in that kind: a tree stays a tree with the condition written on each branch, an arrow keeps its direction. A numbered point can sit on a branch, an arrow or a label. An agreed drawing is kept in the matching view of its part: a screen in Looks, a flow, tree or sequence in Flow, a set of states in States. The Agree key names that view. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): a drawing holds in the view the agent named, and the person can change the view.*

**Draw is a pane, never a sheet** (the owner, 2026-11-25: "i dont want it as a modal i want it embedded into the multiplexer"). Pressing Draw opens the scratch pad as a pane of the workspace: beside the terminal the person was in, as a tab on a narrow window, and movable, splittable and poppable like every other tab. Nothing covers the workspace, and the terminals stay usable while the pad is open. The same holds for everything else of the surface: a picture, a package, a result and a part open as panes or tabs, and a sheet is only for Settings and for a question that must be answered before anything else can happen.

- The pad belongs to the project whose workspace it is in, so it has no project picker. The part is a chip on the pad, set by the person or proposed by the agent with its draw-back.
- The scratch goes to the agent of the terminal the pad sits beside. With no terminal, the scratch goes to the agent on the Composer's chip.
- The scratch saves itself. The pad has one field for what the scratch shows and one key to ask for the draw-back.
- The draw-back arrives in the same pane, and the person switches between their scratch and the draw-back there.
- No control of the system's own make (a native menu, a form label beside a field): the pad is built from the app's keys, chips, menus and rows.

**Made of:**

| Renders | Made of | Used for |
| --- | --- | --- |
| Sketches and diagrams | SVG | Scratch, draw-back, flows, wireframes |
| Mocks and web components | One self-contained HTML and CSS file | A component or screen that does not exist yet, in the project's own colors |
| Stills | PNG, JPG, WebP | Screenshots, renders, moodboard |
| Motion | MP4 or GIF | A recording of the real app |
| The running project | A local address | The real component or page, live, for web projects |
| Shaders | A GLSL fragment shader on WebGL 2, later WGSL on WebGPU | A live effect with its parameters |

SVG is for agreeing on layout and should look like a sketch. HTML is for agreeing on looks. WebGL 2 comes first because the app's own motion runs on it; WebGPU inside Tasktap's web view is untested.

**Ways of showing:** before and after; all states of a component at once (empty, loading, failed, full); example cases (real inputs and what comes out, where a row such as "rate service down" forces the question before an agent invents a fallback); sizes and themes.

**More to render:** audio, with the waveform drawn by Slats; terminal output; what the project produces (an invoice PDF, an email, an export file); Mac frames (menu bar, notch, banner, window) to place a mock where it will appear; frame rate and energy use beside a live preview.

**Only when a project needs them:** 3D models, maps, charts. For any other file the Mac's Quick Look gives a preview image; this does not carry over to Windows.

**Native Mac UI** (SwiftUI, AppKit, Metal) cannot be rendered live in the panel. The agent builds, captures a still or a video and posts that.

**Sealed:** agent-written HTML runs in a frame with no network and no reach into Tasktap. The app's content security policy is off in the Tauri config today, so the seal is part of building the panel.

**Left out:** code diffs as pictures, and any editing in the panel beyond pointing and scribbling.

## How agents use the surface

At start an agent gets three things: the project brief (purpose, the parts the task will touch, what is decided), the three levels, and the `tasktap project` command. The brief says in one sentence that the plan changes only through the command, and that a change without its text is refused.

The agent sizes each task itself:

| Level | When |
| --- | --- |
| Just do it | The task changes nothing a person would want to see first |
| Do it and note it | A small turn was taken; the note makes it undoable. The first setting when unclear |
| Show first | See below |

**Show first** when the task adds or removes a part, changes how parts work together, changes what a person sees, touches something decided, touches money, user data, secrets or a public interface, or would need an invented rule or fallback.

*Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the three levels and "Show first" go; the brief keeps one rule: do the task, leave a note for a small turn, show a picture of a visible change and go on.*

**While a run is going,** its hooks tell Tasktap each tool call, and Tasktap may answer through them. Four answers are planned: refuse a direct write to the plan folder, hold the end of a turn that leaves changed code without a part, hold the end of a turn whose changes differ from what was shown, and pass on a change to the plan. A hook says nothing when there is nothing to refuse or pass on, so a quiet run costs no tokens. A hook that cannot reach Tasktap lets everything through. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): no hook holds a turn because its result differs from what was shown; the departure is named in the result.*

**What each agent's tool allows,** from the notes of Tasktap's own adapters (`core/src/agents/`):

| Agent | Hooks for one run today | A hook can refuse a tool call |
| --- | --- | --- |
| Claude Code | Yes, through its settings argument | Yes |
| Codex | Yes, through settings of the run | Yes |
| GitHub Copilot | Yes, through a plugin of Tasktap's own | Yes |
| Cursor | Yes, through a plugin of Tasktap's own | Its hook can deny; not yet tried signed in |
| OpenCode | Yes, through a plugin of Tasktap's own | To check: today the plugin only listens |
| Pi | Yes, through an extension of Tasktap's own | To check: today the extension only listens |
| Antigravity | No: only a script that reports its state | No |
| Plain agents | No | No |

For an agent whose tool cannot refuse, the command's own refusal and the seal remain, and a mismatch is flagged on the result.

**A change to the plan while agents run** (decision 22). When the person changes the plan, or takes an agent's proposal, Tasktap tells every agent running in that project. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): nothing is taken; an agent's write reaches the other agents the same way.*

- **What is told:** one line for each changed element: the element's name, what changed, and the element's new sentence. The lines end with "Follow the plan as changed. Give an opinion only when asked." Changes made within a few seconds go together.
- **When:** between two tool calls, through the run's hook, for an agent whose tool lets a hook answer. Any other agent in the middle of a turn gets the lines on its terminal line (to check for each such agent while building). An agent that waits for the person gets the lines with the next thing the person sends, so a change alone never starts a turn.
- **Who (revised 2026-11-30):** the session that wrote the entry and sessions working in its part receive the sentence. The changing session gets no echo. Other sessions receive one line naming changed parts at their next prompt. Challenge readers keep their snapshot.
- **What the agent does:** the agent follows the plan as changed. The agent does not comment on the change, object to it or revert it.
- **What a change touches is shown by the app, not said by an agent.** The changed element's agreement ends, and a ready package on that element shows as changed. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): nothing waits for agreement after the change.*

**The accepted cost:** a task that turns out bigger than it looked is caught at the end of its turn, not while it runs. With an agent whose tool takes no hook it is caught on the result.

## Settings › Behaviour

The section is the owner's (decision 21). The first settings below stand until the person changes them.

Behaviour is a section of Settings. Behaviour and Models take the place the Placing section leaves when routing across projects goes, so Settings reads: Tasks, Agents, Behaviour, Models, Projects, Voice, Appearance, Terminal, About. What is set there goes into the start brief of every run Tasktap starts, for every agent. A project's own rules are not set here: they are part of that project's plan.

*Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the first three rows go with their code, and so does the "Before ending a running session" choice of package 31; the list of sentences stays.*

| Row | Choices | First setting |
| --- | --- | --- |
| When a task's size is unclear | Just do it, Do it and note it, Show first | Do it and note it |
| Sending off work | Agents never, Agents ask you, Agents decide | Agents ask you |
| When a build leaves its plan | Finish and say so, Stop and wait | Finish and say so |
| Told to every agent at its start | A list of sentences. Each can be switched off, reworded or removed, and the person adds their own | See below |

The sentences Tasktap brings:

- On: "When you leave the plan, say so in your result, not in a comment or a new document."
- On: "A correction applies to the thing it was given on. Do not make a general rule of it."
- On: "Bring a screenshot or recording of what you built."
- On: "Do not invent a rule or a fallback. Ask." *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the sentence tells the agent to name what is missing in its terminal, without waiting.*
- Off: "Write no comment that explains or justifies a change. The reason goes in your result."

The row shows how many words its sentences add to each run's start, so the list stays short (decision 6). The first three sentences and the one that is off come from Lauren Tan's talk "All Code Is Slop (Except Mine)" (AI Engineer CODE, 2026-11-11).

**Not on this page:** the rule that a change to the plan needs its text (decision 17). The app enforces that rule, and it cannot be switched off. How an agent takes a change to the plan while it runs (decision 22) is not on the page either: that sentence travels with the change.

## Settings › Models

Two things the released app already has move here from the Placing section: the sign-in with ChatGPT (`core/src/chatgpt.rs`) and the model at an address the person names (`core/src/own.rs`), which serves Ollama, LM Studio, llama.cpp and any server in the same form. An Ollama on the same machine is found without being told, as today. Placing was their one use. They now have two: Tasktap's helper, and agents started on a local model.

| Row | What the row sets | First setting |
| --- | --- | --- |
| ChatGPT | Sign in, sign out | Signed out |
| Local model | The server's address, and a key where the server wants one | Not set up. "Ollama on this Mac" is offered where one answers |
| The helper runs on | ChatGPT, the local model with one of its models, or Off | ChatGPT when signed in, else the local model, else Off |
| The helper does | A switch for each of its five jobs | All on |
| Agents on the local model | The model agents run on, and a switch for each agent that can | Each agent on, once a local model is set up |

### The helper

The helper is Tasktap's own small model call for the plan (decision 25). The helper is no agent: it has no terminal, changes no file, and is asked once per event with only what the job needs.

| Job | Asked when | What comes back |
| --- | --- | --- |
| First draft of a project | A folder with no plan is opened or created | A purpose in one sentence and the parts, drawn dashed as proposals, from the README and the folder's layout *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the draft holds with the Helper mark.* |
| A part for loose code | A turn ends with code that has no part, or a project opens with unmapped code | A likely part beside each piece, for the agent or the person to confirm |
| Sentence against picture | A picture is placed or changed | A mark on the element when the sentence does not seem to describe the picture |
| Fresh-eyes check | A plan is marked ready, or a build comes back | A handful of marks on the plan |
| One line for a result | A run comes back | What was built and what waits, in one line, for Home and the notch *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the line shows at the result and in the notch.* |

- **A proposal or a mark, never a change.** Nothing the helper returns holds until the person takes it. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the first draft holds; marks stay marks and go to the drawing agent.*
- **Asked on an event, never on a timer.** An idle Tasktap asks the helper nothing.
- **Never the working agent's tokens** (decision 6).
- **Nothing depends on the helper.** With the helper off, each of the five places shows nothing more and the app works the same.
- **Pictures.** The helper reads a picture that is text (SVG, one-file HTML) on any model, and a picture that is an image only on a model that reads images.
- **What leaves the machine.** On ChatGPT, the text a job needs goes to OpenAI under the person's sign-in, and signing in is the agreement, as today. On the local model nothing leaves. The app's secret filter applies to both.

### Agents on a local model

Once a local model is set up, each agent that can run on it is offered a second time wherever the person picks the agent for a run (the Composer, a new terminal, a package's Build key, Reconcile). The second entry is named with its model, as in "Codex on qwen3-coder", and the sidebar shows the model beside the session's agent mark (decision 26).

Tasktap passes the address and the model to that one run, as arguments or environment of the run. The agent's own sign-in and files stay untouched (decision 4), and the same agent started without the choice runs on its own service as before. A run on a local model gets the same brief, hooks and plan as any run.

How each agent's run is pointed at the local model, from Tasktap's adapters and each tool's documentation. Each is tried on Ollama while building, and an agent that does not hold up there is not offered.

| Agent | How a run is pointed at the local model |
| --- | --- |
| Codex | Settings of the run: its model provider |
| Claude Code | Environment of the run. The server must answer in Anthropic's form |
| OpenCode | Config of the run |
| Pi | Its model settings for the run |
| GitHub Copilot | Environment of the run: its own-provider variables, which the adapter already lists |
| Plain agents | Environment of the run: the address variables each adapter lists |
| Cursor, Antigravity | Not offered: both run on their own service only |

A local server must offer the form an agent speaks. The connection today speaks the OpenAI chat form. An agent that needs another form is offered only where the server answers in that form.

## Powers over the plan

*Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the person changes everything directly; agents write through the command; neither waits for the other.*

- **The person can** Point (a question or mark on a thing), Change, Decide, Go back, and Try (draft edits to discuss first).
- **A change by the person holds at once** (decision 22). The agents running in the project are told as soon as their tools allow, as "How agents use the surface" says. An agent follows the changed plan and cannot revert the change.
- **An opinion comes when asked.** The person asks with Point, or uses Try to discuss a draft before it holds. An agent that was not asked says nothing about a change.
- **A change by an agent is a proposal** until the person takes it.

## Packages, send-off and results

A package holds four things: the outcome, what the package is not handling, what was cleared first, and pieces to reuse.

Each ready package has a Build key, and saying it does the same. Tasktap writes the brief from the project and starts the worker in its own copy, cleaned up afterwards. A package that depends on another is held until the other is done.

A run comes back as: Built, Learned, Turned (small turns the worker took, noted and undoable) and Waits (big turns wait for the person). The result is shown beside its agreed picture, with Keep, Discard and Open. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Waits is renamed Open and waits for nobody; a clean result is kept automatically and Discard takes it back.*

Messages between agents are tied to a package. There are three kinds: Handoff, Heads-up and Claim. Agents do not hold discussions; a disagreement becomes a Wait for the person. Posting goes through the `tasktap` command. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): a disagreement goes to the agents on the package and shows there.*

## Fresh-eyes check

When a plan is marked ready and is more than a small change, two or three fresh reviewers read it. They see only the plan and the code the plan names. They run on Tasktap's helper (Settings › Models). Where no helper is set up, the person picks a different agent for the check. The working agent's tokens are never spent.

Findings are a handful of marks on the plan ("unclear", "undecided", "touches user data"), answered in place. There are no report files. Edge cases appear only as "which cases does this plan leave undecided?", at most three. Security is one angle of the review, not a worker of its own. After a build, the same check compares plan and code. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the drawing agent answers the marks, and an agent reviewer runs in a visible terminal.*

The reviewer prompts of Google's Elephant-Goldfish Model plugin are Apache 2.0 and may be reused with notice.

## Routing

**Goes:** placing a thought across projects by a model, the placing question and the placing record, the hold with Undo before a start, and "Auto" in the Composer. With them go the agents' small models as placers and the ranking of placers. The sign-in with ChatGPT and the connection to a local model stay and move to Settings › Models.

**The map of projects goes too** (decision 24): the folders Tasktap looks in, the cards it keeps of projects it found, and the list of found projects in Settings › Projects. A project is in Tasktap because the person opened or created its folder.

**Stays:**

- A thought goes to the project the person is in.
- Inside a project, where the person types decides: a terminal's own line means that session, the Composer means a new run.
- One hint, with no model: when a running session already works on the part the thought concerns, the Composer offers that session beside a new run.
- Saying or typing a project's name switches the project, matched on the machine among the projects in the sidebar.

**Measured** ([projects-design.md](projects-design.md), now history): a thought that names its project was placed right 38 times of 38, on the machine, with no model. A thought that only describes the work was placed right 10 times of 16. Routing worked exactly when the person was already intentional.

**The cost:** a thought can no longer be spoken from anywhere without choosing a place. A thought with no project lands in "For later" on Home. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): For later is a sidebar row beside Scratch.*

## Home

*Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Home goes; usage moves to Settings › Agents, For later and finished tasks to the sidebar.*

Home stops being where tasks start and becomes the view across all projects:

1. **Needs you,** across all projects.
2. **Projects,** each with its state: the projects the person opened or created.
3. **Numbers, each one to act on:** usage against each plan and its limit; agents waiting on the person; results that matched their agreed picture; results kept and discarded.
4. **For later:** thoughts without a project.

The Composer on Home names its project on a chip, set to the last project.

Package 8 checks, before the usage numbers are built, whether each agent reports its usage to Tasktap and whether a plan's limit can be read.

## Work packages

The work is cut for agents, not for people. One package is one sitting of one agent and has the size of a refactor across the codebase: several thousand lines, in the core and the window together where the outcome needs both. Nothing here is cut smaller to make it easier to follow (decision 20). There are eight packages in two waves of four, with a short contract before them and one closing package after.

Rules that carry over from the first plan: no features outside this plan, and the user guide changes in the same change as the behavior.

### Working in parallel

- **A wave starts together.** The four packages of a wave start at the same moment from the same `main`. No package of a wave waits for another package of that wave.
- **Each worker has its own copy** of the project on its own branch, and deletes its build folder when it is done.
- **A package has a home:** the files and folders it owns. A worker changes freely inside its home.
- **Seams are named, and overlap there is accepted.** Where two packages of a wave must touch the same file, the package lists the file as a seam. At a seam a worker adds and does not rearrange: no renaming, moving or reformatting of code it does not own.
- **A stand-in instead of waiting.** A worker that needs a piece another package of the same wave builds works against the contract and puts a plain stand-in where the piece will be. The worker does not build the other package's piece.
- **A worker decides and says so.** Where this plan is silent, the worker decides, finishes, and names the turn in its result. No package stops on a question.
- **Reconciling is planned work, not a failure.** After a wave, one agent joins the four branches into `main` in the order given, settles the seams, removes stand-ins and doubled pieces, and runs every package's "done when" again on the joined `main`. Some doubled work and some rework at the seams is the accepted price of four agents working at once.
- **The next wave starts from the joined `main`.**

| When | Packages | Join order |
| --- | --- | --- |
| Before the first wave | 0. The contract | |
| Wave one, four at once | 1. The plan in the core. 2. The Project surface. 3. Runs that know the plan. 4. Models, and the cuts | 1, 3, 4, 2 |
| Wave two, four at once | 5. Pictures and drawing. 6. Packages, send-off and results. 7. The code registry. 8. Home | 7, 6, 5, 8 |
| After wave two | 9. The whole loop | |

Each package below is written the way a package is written in Tasktap: the outcome, what the package is not handling, the pieces to reuse, and when it is done. What was cleared first is the same for all: the decisions at the top of this plan.

### 0. The contract

Written by the session that directs the build, not by a worker. It is short, and it is what lets four workers start at once.

- **Tasktap's own plan as the first real content:** `.tasktap/project/` in this repository, with the purpose, the parts (Core, Home, Notch, Project surface, Site, Speech, Workspace window), what is decided and what is open. The files fix the format by example.
- **The calls between the core and the window** for the plan, by name and shape, in `tasktap_proto`: read the plan, change an element, take a proposal, an element's agreement, a picture placed, a package, a result, a helper answer.
- **The `tasktap project` command:** its arguments and the wording of its refusals.

Done when four workers can start from `main` without asking each other anything.

### Wave one

#### 1. The plan in the core

- **Outcome:** the core keeps a project's plan as plain files and is the one way agents change the plan.
  - Reads, writes and watches `.tasktap/project/`. A changed file reaches the window at once, and a change from the window writes its file.
  - The `tasktap project` command with `read`, `propose part`, `propose step`, `ask --at` and `show <file>`, always on the project's main folder, from a worker's copy too.
  - The refusals: a picture without a place and a sentence, and a changed picture whose sentence did not change. Each refusal says what is missing.
  - The seal: a fingerprint at agreement, broken by any write that went around the command, written only by the person's key. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the fingerprint stores the free "agreed" mark.*
  - The option to keep the plan out of git, the plan following the checked-out branch, and whether large media goes into git.
  - The project's `AGENTS.md` block, rewritten when the purpose or the parts change.
- **Not handling:** anything drawn in the window (2). What a run is told or refused through its hooks (3). Packages and results beyond their files (6). Which code serves which part (7).
- **Reuse:** worker copies in `core/src/isolate.rs`, the store in `core/src/store.rs`, the command's roles in `core/src/roles/`.
- **Seam:** the call list in `tasktap_proto`.
- **Done when:** `tasktap project read` gives Tasktap's own plan from the main folder and from a worker's copy. A part added in a file reaches the window. `tasktap project show` refuses a picture without a place and a sentence and says what is missing. A plan file changed in an editor ends its element's agreement. A project that is no repository behaves the same. An existing `AGENTS.md` keeps every line the person wrote.

#### 2. The Project surface

- **Outcome:** a project has its Project tab, and the person reads and changes the plan there.
  - The Project tab, first in the tab row, with the page: purpose, parts, look strip, open questions, what is decided.
  - A part opens into Flow, States, Looks, Decisions and Packages.
  - The five powers: Point, Change, Decide, Go back, Try. An agent's proposal is dashed, carries the agent's mark, and holds when the person takes it. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): one rail of tools, edits in place, and take-back.*
  - Things that are changing shimmer. A change never takes the keyboard from the terminal.
  - The three arrangements: one key to switch, side by side, own window. Popping out one tab is new; the Project tab folds back in when its window closes. A visible Project page in a background window animates its changes.
  - The sidebar as planned, with New project: open a folder or create one.
  - Settings › Projects with the two options per project: the plan in git, and `AGENTS.md`.
- **Not handling:** how a picture is rendered or drawn (5): a placed picture shows as a named tile until then. Build and results (6): the Packages view lists what the files hold. Home (8).
- **Reuse:** tabs, splits and `move` in `ui/src/workspace/layout.ts`, `popOut` in `ui/src/workspace/model.ts`, `ui/src/workspace/sidebar.tsx`, "Open a folder" in `ui/src/workspace/sheets.tsx`, the create row in `ui/src/place.ts`, the rows and switches in `ui/src/workspace/form.tsx`, `ui/src/tokens.css`, and boards 3, 4, 7 and 8 of the canvas.
- **Seams:** the call list in `tasktap_proto`. `ui/src/workspace/projects.tsx`, where package 4 removes the list of found projects.
- **Done when:** Tasktap's own project opens on its purpose, parts and open questions. A part added in the files appears on the page. A change made on the page is in its file. An agent's proposal shows dashed and holds after Take. The Project tab pops out to a second window and folds back in. The cursor stays in the terminal through all of it. New project opens a folder, or creates one, and lands on its empty Project page.

#### 3. Runs that know the plan

- **Outcome:** every run Tasktap starts knows the project and the person's rules, and hears a change to the plan while it works.
  - The start brief: purpose, the parts the task will touch, what is decided, the three levels, the command, and the one sentence about the plan's text.
  - Settings › Behaviour, whose four rows go into the brief. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): only the sentences remain.*
  - Hooks that answer: a direct write to the plan folder is refused with the reason and the command to use, and the end of a turn whose changes differ from what was shown is held.
  - A change to the plan is passed to every agent running in the project: through the hook between two tool calls, on the terminal line for a tool without an answering hook, and with the person's next message for an agent that waits.
  - The table of agents is checked and filled in: whether OpenCode's and Pi's hooks can refuse, and Cursor signed in.
- **Not handling:** the hold for code without a part (7 adds that answer on this base). Running an agent on a local model (4).
- **Reuse:** `attach` in `core/src/agents.rs`, the adapters in `core/src/agents/`, `core/src/shim.rs`, the Settings rows in `ui/src/workspace/settings.tsx`.
- **Seams:** the adapters in `core/src/agents/` and the list of Settings sections, both shared with package 4.
- **Done when:** a run in Claude Code and a run in Codex both show they know the purpose and what is decided. A direct write to the plan folder by each is refused with the reason. A sentence switched off in Behaviour is missing from the next run's brief, and a sentence the person added is in it. A change the person makes to the plan in the middle of each run reaches the agent before its next tool call, and neither agent comments on the change. A change alone starts no turn in a waiting agent. Nothing was written into the person's own agent settings, and a session started outside Tasktap runs no Tasktap hook.

#### 4. Models, and the cuts

- **Outcome:** placing across projects and the map of projects are gone, and the sign-in and the local model serve the helper and the agents instead.
  - Everything on the cut list below is removed. A thought goes to the project the person is in, with no placing step and no hold. A thought with no project goes to For later.
  - The name matcher works among the projects in the sidebar.
  - Settings › Models with its five rows.
  - The helper with its five jobs, each as a call that returns a proposal or a mark.
  - Agents on a local model: the second entry wherever an agent is picked, the model beside the agent's mark in the sidebar, and each agent of the table tried on Ollama.
- **Not handling:** the new Home (8). Where each helper answer is shown: packages 2, 5, 6 and 7 own those places, and package 9 joins them.
- **Reuse:** `core/src/chatgpt.rs`, `core/src/own.rs`, `core/src/secrets.rs`, the ChatGPT and own-model rows in `ui/src/workspace/consent.tsx`, the variables each adapter lists, `core/src/route/names.rs`.
- **Seams:** the adapters and the list of Settings sections (with 3), `ui/src/workspace/projects.tsx` (with 2), the Composer in `ui/src/capture.tsx`.
- **Done when:** a thought typed in a project starts there at once. Saying a project's name switches to that project. No path in the code asks a model where a thought belongs. Settings has Models and no Placing. Signed in with ChatGPT, each of the five helper jobs answers a real input with a proposal or a mark, and the same on a local model. With the helper off, no call leaves the machine. Codex and Claude Code each finish a task on a model on Ollama, started from the picker, and the same agents started the usual way run on their own service. No file of the person's agent setup changed.

### Wave two

#### 5. Pictures and drawing

- **Outcome:** an agent shows a picture beside its terminal, and the person scribbles, gets a clean drawing back, and agrees.
  - The picture panel beside the terminal of the agent that showed the picture, as a tab on a narrow window, with the amber dot on a session whose picture waits.
  - Everything the panel renders: SVG, one-file HTML sealed from the network and from Tasktap, stills, motion, the running project at a local address, shaders with their cost, audio with Slats, before and after, all states, example cases.
  - The Draw key in the Composer on every screen, and the scratch pad with one color per component.
  - The draw-back with numbered points, and Agree. An agreed picture is kept on its part, and a change to an agreed picture ends the agreement. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the draw-back holds; no Agree.*
  - The Look strip: the theme read from the project's own token file, mood images, rules, previews.
  - The helper's mark where a sentence does not seem to describe its picture.
- **Not handling:** a result beside its agreed picture (6).
- **Reuse:** `ui/src/workspace/preview.tsx`, `ui/src/motion/slats.ts`, the `show` command and the seal of package 1, and boards 3, 5, 9 and 10 of the canvas.
- **Seams:** the Composer in `ui/src/capture.tsx`, the part's views of package 2.
- **Done when:** an agent posts each kind of picture and each appears beside its terminal without taking the keyboard. Agent-written HTML cannot reach the network or Tasktap. The person scribbles, an agent draws back, the person settles the points and agrees, and the agreed picture is on its part. A change to that picture ends its agreement until the person takes the picture again. Tasktap's own look shows from `ui/src/tokens.css`, and a preview posted by an agent appears on the strip.

#### 6. Packages, send-off and results

- **Outcome:** a ready package is built by a worker and comes back as a result the person keeps or discards.
  - Packages on a part, each with its four fields and a Build key. Saying it does the same.
  - The brief written from the project, the worker in its own copy, the copy and its build folder cleaned up afterwards, and a package held while another it depends on is not done.
  - The result with Built, Learned, Turned and Waits, beside its agreed picture, with Keep, Discard and Open. Keep takes the code and the plan change together. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): kept automatically; Waits is Open.*
  - The note of "Do it and note it" as a proposed change on the plan.
  - The three messages between agents: Handoff, Heads-up, Claim.
  - The Behaviour row "Sending off work" is honored. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the row goes; agents send off work.*
  - The fresh-eyes check on a ready plan and after a build, and the helper's one line for a result.
- **Not handling:** which code serves which part (7). Home's numbers about results (8, joined in 9).
- **Reuse:** `core/src/isolate.rs`, `core/src/records.rs`, `core/src/questions.rs`, the notch, and the reviewer prompts of the Elephant-Goldfish Model with their notice.
- **Seams:** the part's Packages view of package 2, the hooks of package 3.
- **Done when:** a ready package is built by a worker that never touched the person's working folder. The result is shown beside its agreed picture, and Keep puts the code and the plan change into the project together. A package that depends on an unfinished one does not start. Marking a plan ready returns a handful of marks, and no tokens of the working agent were spent on them.

#### 7. The code registry

- **Outcome:** every piece of code has its part, and code changed outside Tasktap shows on its part.
  - The registry as "The code registry" above says: code named by folder, file or named thing, kept by Tasktap from the hooks' tool calls.
  - The rules that keep a big sitting cheap, and the list of changed files that still need a part after a turn ends.
  - The mark for code changed outside Tasktap, with Reconcile.
  - Existing code as "no part yet", counted, with the offer to map it.
  - The helper's likely part beside each loose piece.
- **Not handling:** the result's Keep (6).
- **Reuse:** the tool calls the hooks already report, the hooks' answers of package 3, `core/src/state.rs`, `core/src/store.rs`.
- **Seams:** the adapters of package 3, the part's views of package 2.
- **Done when:** the code of a change that reached across three parts has its parts without the agent naming anything, where the files or folders had a part before. A file edited outside Tasktap marks its part, and Reconcile proposes the plan change. A turn that would end with changed code without a part is held and lists that code. Opening Tasktap's own project counts its unmapped code and blocks nothing.

#### 8. Home

- **Outcome:** Home is the view across all projects, and no longer the place where every task starts. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Home goes.*
  - Needs you, across all projects. Projects, each with its state. For later, with a way to send a thought to a project.
  - The numbers: usage against each plan and its limit, agents waiting on the person, results that matched their agreed picture, results kept and discarded.
  - The check behind the usage numbers: which agents report their usage to Tasktap, and whether a plan's limit can be read. Home says nothing for an agent that reports none.
  - The Composer on Home names its project on a chip, set to the last project.
  - The notch shows the same needs.
- **Not handling:** the numbers about results until package 6 is joined: stand-ins, joined in 9.
- **Reuse:** today's Home and notch, `core/src/records.rs`.
- **Seam:** the Composer in `ui/src/capture.tsx`.
- **Done when:** Home shows what needs the person across every project. A thought in For later is sent to a project from there. Usage shows for each agent that reports it.

### 9. The whole loop

One agent, alone, after wave two is joined. This package is the check that decision 16 puts after the rebuild.

- **Outcome:** the premise works from end to end on Tasktap's own project, and the app is checked as a whole.
  - The seven steps of the premise, run once with Claude Code and once with Codex: a scribble, the draw-back, Agree, a package, the build, the result beside its picture, Keep. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): no step waits for the person.*
  - A change to the plan in the middle of a run, an edit from outside with Reconcile, and each of the helper's five jobs in its place.
  - Every stand-in of the two waves is gone.
  - The user guide, the site's pictures of the app, and the source comments that cite the first plan are brought in line.
  - The fine-tuning the rebuild left for the end.
- **Done when:** every "done when" of packages 1 to 8 holds on the joined `main`, and a screen recording shows the whole loop once for each of the two agents.

After this plan: computer use, as a separately signed helper built on trycua's cua-driver (MIT), without its AGPL perception extension. No code from cmux (GPL-3.0).

## Cut list

- The model router in `core/src/route.rs`, and the placing record in `core/src/placings.rs` with its replay tool.
- The placing question and the hold with Undo.
- "Auto" on the Composer's destination chip. The chip stays and names the project.
- Home as the place where every task starts.
- The Placing section of Settings, the ranking of placers, and the agents' small models as placers. Behaviour and Models take the section's place.
- The map of projects in `core/src/map.rs`: the folders Tasktap looks in, the cards of found projects, and the list of found projects in Settings › Projects.

Kept: the name matcher (`core/src/route/names.rs`), as the way to switch project by name. The sign-in with ChatGPT and the connection to a local model, which move to Settings › Models.

## Settled with the owner, 2026-11-24

Nothing in this plan waits for an answer.

| Question | Answer |
| --- | --- |
| Does a change by the person hold at once? | Yes, and the agents building hear the change as soon as their tools allow. They follow it and give an opinion only when asked (decision 22). |
| The first settings of Settings › Behaviour | As written. The person changes them in Settings. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the asking choices go.* |
| Should Tasktap write an AGENTS.md file? | Yes (decision 23). |
| How much of the map of projects is still needed? | None. The sidebar has New project: open a folder or create one (decision 24). |
| What is the sign-in with ChatGPT for now? | Tasktap's helper for the plan, whose jobs this plan chose (decision 25). |
| Local models | The helper can run on one, and agents can be started on one (decisions 25 and 26). |

## Checked while building

Facts a worker finds out and writes into its result. None of them is a question for the owner.

- Whether large media goes into git (package 1).
- Which agents' tools read `AGENTS.md` by themselves (package 1).
- Whether OpenCode's and Pi's hooks can refuse, Cursor signed in, and which tools without an answering hook take a line typed in the middle of a turn (package 3).
- Which agents hold up on a local model on Ollama (package 4).
- Which agents report their usage, and whether a plan's limit can be read (package 8).

## Foundry: stages, tools and craft (2026-11-27)

The owner's words: "It is now from Vision to Battle Tested Plan and then to implementation. […] A project foundry a workhorse for collaboration with agents." And about the look: "those shapes seem a bit childish i want the application to become mature."

This section adds to the plan above and wins where the two differ. Its drawn source is in `docs/design/`: `ui-changes.html` (the 23 changes with mock-ups) and `ui-craft.html` (the twelve rules, the signs and the drawings as live examples). Read both as text; their CSS holds the exact measures. `docs/ui-rules.md` (package 22) is the short form every later brief cites.

Direction for every screen: Tasktap is a drafting table for software plans. Quiet and tabular like an instrument panel: rows between hairlines, numbers in columns, one bright thing per screen. Things are set apart with space, not with boxes. Amber only where the person is needed. The board and the tools' drawings may be bold. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): amber means a terminal waits at an agent's prompt.*

### Three stages

A project moves through Vision, Plan and Build. A stage says how far a thing is. A stage never blocks anything (decision 19 holds: nothing is locked).

- **Vision** stands when the person has taken its four lines: Purpose, For whom, Done when, Left out.
- **Plan.** A part is battle-tested when an agent has read the part back and the person agreed, a second agent has challenged the part, and no challenge is open.
- **Build.** A part is built when the person has kept its result beside the agreed picture. A result that departed from the plan brings the part back to Plan.

A part shows five steps: Sketched, Agreed, Tested, Building, Built. Each step is a fact that holds or does not. The mark fills the steps that hold, so a skipped step stays visibly empty. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Sketched, Drawn, Tested, Building, Built, with "Agreed" as a free mark; Vision counts lines written; Built follows an automatic keep.*

### The 23 changes

| No. | Change |
| --- | --- |
| 1 | Every popup (Find, Send to, New task, a question that blocks) sits centred in the window, a third of the way down, with the window dimmed. |
| 2 | "New project" opens the Mac folder picker directly. Both project popups go. |
| 3 | Find is a small field in the corner of the terminal's pane. |
| 4 | Home with no project shows a centred heading "Open a project" and one key "Open a folder…". *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the empty window says this.* |
| 5 | Home's projects are rows between hairlines: name, stage ("Plan, 3 of 5 parts tested"), what needs you. The whole row is pressable. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Home goes.* |
| 6 | The "Numbers" section and "Matched their picture" go. Usage per agent stays as named rows with figures in columns. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): usage moves to Settings › Agents.* |
| 7 | "Answer", "Look", "Result" and "Earlier" are keys. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): Home goes.* |
| 8 | A part's page has a path line at title size ("Tea card › Tea picker"). Every step is pressable, Escape goes up one layer, and the tab takes the part's name. |
| 9 | The Add menu becomes a tray of tools (see Tools). |
| 10 | Plainer labels: Not handling → Left out. Cleared first → Already settled. Pieces to reuse → Reuse. Turned → Changed from the plan. Came back → Returned. Reconcile → Review. |
| 11 | A package is edited in place on its page's lines, not in bordered text boxes. |
| 12 | The board opens fitted to its pane at a readable card size. |
| 13 | In the Composer the agent comes first, with its product mark and name. Its weight and the shortcut live in its menu. |
| 14 | The Composer does not repeat the project the person is in. A long selection chip shortens at its end. |
| 15 | The notch panel goes. The notch shows a count only when something needs the person, pressing the count opens that item in Tasktap, and speaking a task from any app stays. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the count is of terminals that wait.* |
| 16 | The three chrome shapes at the foot of the sidebar go. Each project in the sidebar says its stage. |
| 17 | A line of three stages (Vision, Plan, Build) stands under every project's name. Each stage says one fact, and pressing a stage opens its view. |
| 18 | The vision is four lines edited in place: Purpose, For whom, Done when, Left out. An agent drafts them, with one key "Take draft". *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): no Take draft; drafted lines hold.* |
| 19 | Challenge: an agent that did not draw the part lists gaps, contradictions, assumptions and unclear points at their place on the board. The person answers a challenge or sets it aside with a reason. "Try it" sends a trial that proves one assumption in a copy of the project, and no code of the trial is kept. A challenge runs only on the person's word, and a later challenge reads only the parts that changed. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the drawing agent starts a challenge and answers its points; the person may step in.* |
| 20 | Every part carries the five-step stage mark. The board has a List view with the columns Part, Stage, Open, Package, Changed. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the steps are Sketched, Drawn, Tested, Building, Built.* |
| 21 | Build is one table of all packages: Package, Part, Waits for, Agent, State, Used. The order comes from the "leads to" connections. The table blocks nothing. |
| 22 | A record of who did what with which tool, day by day, with a "Decisions" filter. |
| 23 | Four roles, set once in Settings › Agents: draws the plan, challenges the plan, builds packages, checks the result. The challenger is a different agent than the one that drew. |

Look rules with these changes: the five-step stage mark is the only progress sign, amber means "needs you" and nothing else, and numbers stand in columns with tabular figures. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): amber means a terminal waits.*

### Tools

The owner about renaming the Add entries: "think of them like tools advertised to a human maybe thats better way around also graphically."

- A tray of tools stands at the edge of the board. Board tools: Select, Note, Pen, Picture, Connection. Plan tools: Flow, States, Look, Decision, Package, Challenge.
- Each tool is a small drawing of what the tool makes. Resting on a tool plays the drawing once and shows an example of the result with one line of what the tool is for.
- The person picks a tool, then presses on the board or on a part. Shortcuts: V, N, P, I, C for the board tools and 1 to 6 for the plan tools.
- When an agent uses a tool through `tasktap project`, the tool lights once in the tray and a label stands at the place on the board.
- A part's page shows only the sections that have content, each headed by its tool's drawing. The empty tabs go.

### Twelve rules of craft

| No. | Rule |
| --- | --- |
| 01 | A row is one line high at every width. The least important column leaves first, running text shortens with "…", the name and the key never leave. The full text is one interaction away. Prose may wrap. |
| 02 | Every gap is a step of one scale: 4, 8, 12, 16, 24, 32, 48. The space inside a group is smaller than the space between groups. |
| 03 | Inner radius = outer radius − the gap between them. |
| 04 | A floating thing gets a lighter ground, a fine half-transparent edge and a two-layer shadow. |
| 05 | Six named layers: 0 page, 1 row or card, 2 sticky bar, 3 menu or popover, 4 sheet with veil, 5 toast. |
| 06 | A hit area is at least 24 px. Type uses about three sizes. Compared digits use tabular figures. |
| 07 | Waiting: under 1 s no loader. 2 to 10 s a spinner for one part of the screen, or a skeleton for a whole page. Past 10 s a bar with an estimate and a way to stop. A loading key keeps its label. |
| 08 | Every screen is drawn in five states: empty, one, many, longest text, failing. |
| 09 | A thing arrives from where it belongs and leaves the same way: a menu grows out of its key, a popup from the middle of the window, an agent's card at its place on the board. |
| 10 | Press, select and hover immediately. Switch in 100 ms. Menus enter in 220 ms. Panes, sheets and popups enter in 440 ms and accept input immediately. Both leave in 140 ms. Rows arrive in 380 ms. A dropped card settles in 560 ms with 16% overshoot. The gentler growth curve overshoots by 4%. Refusal and check drawing take 300 ms, sparks 700 ms, a tool play 1200 ms and an arrival light 1600 ms. Stagger related pieces by 70 ms. A working mark breathes every 2800 ms. After a 1000 ms delay, the loading light crosses in 1100 ms or the local spinner turns once in 800 ms. Show transfer progress at 10 seconds. Animate transform and opacity or draw a line. Input can interrupt each motion. |
| 11 | One sign for one meaning, at the place the sign is about (see Signs). |
| 12 | A drawing has a job: naming a tool, showing a stage, or explaining an empty pane once. One hand draws them all. An empty section is left out and gets no drawing. |

### Signs

| What happened | What the person sees | How long | With motion reduced |
| --- | --- | --- | --- |
| An agent is working | Its mark breathes at the place of work | While the work runs | The mark stands still, the words stay |
| A page loads for more than a second | Grey lines with a light passing over them | Until the page is there | The lines without the light |
| Something arrived that the person did not do | The place lights once and fades, a mark stays | 1.6 s, once | No light, the mark stays |
| Something needs the person | An amber mark and one key, standing still | Until answered | The same. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the amber sign marks a terminal that waits at an agent's prompt.* |
| A run failed | A red mark, a sentence saying what failed, and the next step, at the place | Until solved | The same |
| An entry was refused | The field shakes once, the reason stands beside the field | 0.3 s, once | No shake, the reason stays |
| An action worked | The key says what happened, a check draws itself once | 0.3 s, once | The check simply stands |
| The person presses, selects or points | The change is there at once | 0 | The same |

Nothing blinks. No loop without an end, except while an agent works or a page loads. One thing moves at a time. A popup that interrupts is only for something that would lose data.

### Work packages 22 to 28

Order: 22 alone. Then 23, 24 and 25 side by side, then a join. Then 26, 27, 28 and 29 side by side, then a join. Named overlap: 23, 24 and 25 all touch the project page (`ui/src/workspace/project.tsx`, `board.tsx`, `part.tsx`). 23 owns the window's frames, a page's head (path line, stage line) and the sidebar. 24 owns the rows inside pages, the part's stage mark and the List view. 25 owns the tray and the sections of a part's page. 26, 27 and 28 each add a view and share the stage facts of package 22.

Every package ends the same way: `scripts/ui-check.sh` passes, `scripts/ui-check-known.json` holds no entry for a screen the package touched, every screen the package touched has its five pictures at three widths in `output/rebuild/states/`, every motion the package added has a short recording in `output/rebuild/motion/`, and the worker has looked at each picture and written what it saw. The user guide (`site/docs/index.html`) and `docs/project-command.md` change with the behaviour.

**Package 22. Foundation**

1. `docs/ui-rules.md`: the twelve rules and the signs as names and numbers on one page, written to be pasted into an agent's brief.
2. Named values in `ui/src/tokens.css` for the space scale, the radii, the six layers, the durations and the curves of rule 10 (springs as `linear()` curves or computed in script). Every gap, radius, `z-index`, duration and curve in `ui/src` uses a named value. The bare durations go. A loop without an end stays only for “an agent is working”. The loading light crosses once.
3. The signs as ready parts in `ui/src/signs/`, each with its still twin: Working, Loading (shows only after 1 s), Arrived, NeedsYou, Failed, Refused, Done. The app's existing spinners, shimmers, error lines and arrival effects use these parts.
4. The drawing set in one file under `ui/src/drawings/`: the eleven tools, the five-step stage mark, the three-stage line and the board, on a 24 grid. Each tool's drawing can play what the tool makes once. The hand is the provisional one of `docs/design/ui-craft.html` (symbols `g-flow` and the like). The hand the owner picks later replaces this one file and nothing else.
5. Stage facts in the core: the five facts of a part and the three stages of a project with one fact each, computed in the core, carried in the protocol and printed by `tasktap project read`. "Tested" has no source until package 26 and is false.
6. Four checks in `scripts/` beside `flat-check.cjs`, run together by `scripts/ui-check.sh`: `row-check.cjs` (every row is one row-height tall at three widths with the longest text), `value-check.cjs` (every gap, radius, layer, duration and curve in `ui/src` is a named value), `motion-check.cjs` (every transition and animation has a still twin, moves only `transform` and `opacity`, and no loop is endless outside the working mark), `states-check.cjs` (every screen has its five pictures at three widths). A harness renders every screen in the five states and writes the pictures. `scripts/motion-record.cjs` writes a short clip per named motion.
7. `scripts/ui-check-known.json` lists the failures on screens that packages 23 to 28 rebuild, each with the package that removes it. Nothing outside that list fails.

Done when: the six points hold. The app looks the same or calmer on every screen outside the list (before and after pictures of ten screens). Core, host and UI tests, the type check, the UI build, formatting and Clippy pass.

**Package 23. Frames** (changes 1, 2, 3, 4, 8, 12, 15, 16, 17)

Done when: each of the nine changes holds in the running window. A popup grows from the middle of the window and leaves the same way. Escape on a part's page goes up one layer. The notch has no panel, shows nothing at rest, and its count opens the item. The sidebar holds no decorative shape and says each project's stage. The stage line reads its three facts from the core.

**Package 24. Rows** (changes 5, 6, 7, 10, 11, 13, 14, 20)

Done when: each of the eight changes holds in the running window. Home has no "Numbers" and no "Matched their picture". No package field is a bordered text box. The Composer leads with the agent's mark and name. Every part card on the board and every row of the List view carries the stage mark from the drawing set, and the List view sorts by each column.

**Package 25. Tools** (change 9)

Done when: the tray stands at the edge of the board with eleven tools from the drawing set. Each tool works by picking it and pressing on the board or a part, and by its shortcut. Resting on a tool plays its drawing once and shows the example. An agent's `tasktap project` call lights its tool once and labels the place. The Add menu is gone. A part's page shows only sections with content, each under its tool's drawing. Challenge stands in the tray and, until package 26, opens a stand-in that says no agent has challenged this part.

**Package 26. Challenge and roles** (changes 19, 23)

A challenge is a record in `.tasktap/project/` with a kind (gap, contradiction, assumption, unclear), words, the element it stands at, who raised it, and a state (open, answered, set aside with a reason, tried with the trial's finding). `tasktap project challenge` writes one, and the start brief of a challenging agent tells the agent to use that command. A trial runs in a copy of the project and leaves no code in the project. The fact "Tested" of package 22 reads these records.

Done when: the person starts a challenge of a part with the Challenge tool, the agent set as challenger (never the one that drew) marks its points at their place on the board, the person answers, sets aside or tries each, and the part's stage mark follows. A second challenge reads only what changed since the first. The four roles stand in Settings › Agents and every run takes its agent from them. One signed-in run on a cheap model (`claude-haiku-5-5`) shows the whole way in a recording. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the drawing agent answers the points, and the person may step in.*

**Package 27. Vision and Build** (changes 18, 21)

Done when: an empty folder asks its one question and the answer becomes the four lines. A folder with code shows the four lines as a draft with "Take draft". The four lines are edited in place on the board's vision card and agents read them through `tasktap project read`. The Build view is one table of all packages in the order the "leads to" connections give, with tabular figures for usage, and pressing a row opens the package. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): no Take draft.*

**Package 28. Record** (change 22)

Done when: every change to the plan and every run writes one line into a record in `.tasktap/project/` (who, which tool, which thing, when, and whether the line is a decision). The Record view shows the lines by day, newest first, with a "Decisions" filter, and pressing a line opens the thing. Agents add a decision with `tasktap project` and read the record with it.

**Package 29. Hands on the board** (added 2026-11-27 on the owner's word)

The owner asked what copying, pasting, dragging and dropping do on the board, and took this list. Before this package the board takes one pasted image and the first dropped file, and nothing else. The package owns the board's clipboard and drag handling (`ui/src/workspace/board.tsx` and the files beside it) and adds only a drop target to the terminal and the Composer.

1. Pasted text becomes a note at the pointer. A pasted link becomes a note whose link can be pressed.
2. Several pasted or dropped files land side by side and undo as one step.
3. Copy, cut, paste and duplicate (Command-C, X, V, D) work for everything selected on the board: notes, pictures, pen drawings, parts with their plan, and the connections between the selected things. Paste works in another project too. Option-drag duplicates.
4. While something is dragged over the board, the part under the pointer shows that the thing will attach to it. A thing the board cannot take is refused at the place with its reason, by the Refused sign. A large file shows its progress by the waiting rule.
5. A terminal selection or an agent's answer can be dragged onto the board or onto a part. The text becomes a note there that keeps which agent said it.
6. A part, a note or a picture can be dragged from the board into a terminal or onto the Composer. The agent gets a reference it can read with `tasktap project read`, not a copy of the text.
7. Copying a thing also puts plain text and, where the platform's clipboard allows it without new machinery, a picture of the thing on the system clipboard, so the thing pastes into a mail or a document. The owner: "where possible within limitations dont bend the board for this". If a picture needs the board to render differently, plain text is enough.

Done when: each of the seven points holds in Chromium, WebKit and the real Mac window, with a recording of points 3, 5 and 6. Every action is one undo step. Agents see pasted and dropped things through `tasktap project read` like any other pin. Text fields, the terminal and the Composer keep their own copy and paste.

**Package 30. Prism, the picked hand** (added 2026-11-27 on the owner's word)

The owner picked the hand "Prism" for drawings and motion: "absolutely gorgeous", "definitely the one we are building", with one condition: it fits the app's theming and colours. The source is one page, `docs/design/prism-hand.html` (the version in the app's colours), with its decisions in `docs/design/prism-hand.md`. The idea: white light draws what is there, colour draws what a tool makes. A thing arrives as split light that comes into focus and settles; everything leaves fast.

The package owns `ui/src/drawings/`, `ui/src/signs/`, the colour and motion values in `ui/src/tokens.css`, the look of the tray (`ui/src/workspace/tool-tray.*`) and the look of the stage mark and the three-stage line. In `board.tsx`, `part.tsx`, `project.tsx` and the popups it adds and does not rearrange: packages 26 to 29 work there at the same time.

1. Colours as named values in `tokens.css`: one new value `--patina:#9bcba7`, names for the stops `--lit` and `--bloom` already contain, and the six tool colours built from them (Flow, States, Look, Decision, Package, Challenge). No colour outside the token file. Amber stays "needs you" only, red stays "failed" only. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): amber means a terminal waits.*
2. The drawing set: the eleven tools at 24 px, their large drawing and their example play, replacing the provisional hand in `ui/src/drawings/index.tsx` with the same exports.
3. The seven signs in Prism's look. The table of signs still holds: nothing blinks, one shake for a refusal, "needs you" and "failed" stand still.
4. The stage mark and the three-stage line take the six-step ramp: a part further along shows more of it.
5. Motion: Prism's durations and curves become the app's motion values, mapped onto the existing names so every screen follows. A popup, menu or field takes keys from its first frame; no motion makes the person wait.
6. Effects, each started by an event and coming to rest: split light on an arriving popup and an arriving board card; sparks when something is kept, when a part reaches Built and where a challenge hits; the lamp under the pointer on the tray and the board; the large drawings leaning toward the pointer; the agent's light travelling from its tool to the place on the board; the dropped card settling. The breath of a working agent is the only endless motion. With reduced motion every effect has its still twin. The sparks' canvas exists only while sparks fly.
7. The checks follow the pick: `scripts/motion-check.cjs`, `value-check.cjs` and `docs/ui-rules.md` take Prism's values, and `scripts/ui-check.sh` stays green with an empty known list.

Done when: the tray, the tool examples, the signs, the stage marks and the stage line in the app match `docs/design/prism-hand.html` side by side at 24 px and at full size, in Chromium, WebKit and the real Mac window. Every motion of the page plays in the app at its place and is recorded. Reduced motion shows the still twin everywhere. All state pictures are made again, and contact sheets `output/rebuild/prism-sheet-1.jpg` and following show the owner the tray, a tool's example, the board with an arriving card, a popup arriving, the signs, the List with stage marks and the stage line.

### Package 31: the owner's read of the joined build (2026-11-27)

1. **One project toolbar.** Vision, Plan and Build take the width of their words, with their facts beside them. Board, List and Record sit at the other end. The project name stays available as a heading for screen readers. Part paths retain their title.
   **Done when** all four views share one row, the selected stage has a 2 px underline, and narrow panes keep every name and key with stage facts available on hover and to assistive technology.
2. **Fit.** Give Fit and its F shortcut one opaque key on the dotted ground.
   **Done when** the shortcut is muted text and the flat check rejects a framed shortcut inside a framed key.
3. **Signs.** A local spinner draws only its stroke. The board and card supply the ground for all seven signs.
   **Done when** every sign has been inspected on dots and on a card, including the spinner inside a transfer row.
4. **Ending running work.** Close an idle tab or project immediately. For a live process, show a ten-second row with Undo and a red immediate action. Esc in the pane cancels. A second press commits. Stop keeps the terminal history. Close tab removes the terminal. Close project ends sidebar sessions too. Move to sidebar keeps work running. Behaviour offers Count down 10 s, Ask and End at once. Discard questions and quitting follow their existing paths. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the countdown is the one behaviour.*
   **Done when** process tests cover idle close, Undo, Esc, a second press, expiry, all three preferences and overlapping deadlines. The guide describes the controls.
5. **Slats.** Home carries the chromatic band. Popups and small controls have plain grounds. Stripes that report voice or usage keep their meaning. *Superseded on 2026-11-28 by [Terminals first](#terminals-first-the-surface-shows-it-never-asks-2026-11-28): the band goes with Home.*
   **Done when** the inventory names removals and retained uses and pictures show Home both with and without a popup.
6. **Lit edges.** Keep the chromatic edge on white keys, selection, focus and the Composer. Separate ordinary rows with the neutral hairline.
   **Done when** the edge inventory names what each retained line marks and the pictures show plain dividers beside marked controls.
7. **Red.** Red marks a failure and the key that ends running work or discards work.
   **Done when** both rulebooks say so and the ending key carries red text.

## Terminals first: the surface shows, it never asks (2026-11-28)

The owner tried the joined build. An agent had written twelve proposals into the project's plan through `tasktap project`. Together with five open questions they stood on Home as "Needs you 17", each row a short sentence with a key (Answer, Look), and the board showed none of them. On a part's page five word keys (Point, Change, Decide, Try, Agree) stood beside the tool rail.

This section wins over every earlier section of this plan where the two differ. The earlier sections stay as history; each passage this section replaces carries one line that points here.

### The owner's words

> What I would want: working with the coding agents inside of terminal. The project surface is a way to express and show their plans to the user. That's what I want to see. The user in best cases should not need to confirm on anything. What the user can do is change things. The agent can assume the user is looking onto the project board and monitors it. They can agree about things in chat. A user is very quickly overwhelmed when asked 17 times to agree or to give permission. Agents have an auto mode for a reason, to have them run unattended. What this is about here is visibility of the work agents are doing inside the project and a place for agents to check if they themselves align. An extra button clicked to get work done is not a USP. This is like an artifact pinboard with extra workflows bringing agentic validation capabilities. So please, I never want to bombard the user with 17 questions on a home screen with short sentences and where he most likely never knows what to say. Align this now before it is too late. The main place to work is in the terminal CLIs. I never want to take that away, I want to combine it and give a level playing field. Sending workers off on packages or components, yes, that's something I get behind, but again it must open in a terminal panel for visibility.

About Home: it "has no use for us" and "visually I am starting to despise it a bit". About the part page: "it's not clear to me what those 5 options now do. And how I can utilize the tools in the sidebar when inside of an element. I think this might need better layout."

A few minutes later, when a Settings choice was offered for people who want to be asked before a finished package is kept:

> God, again: auto mode is the only mode. Non-blocking is the right way. An agent may stop and ask the user in a terminal "do you agree with this", but the app's surfaces should not enforce it. The project surface is meant as a toolset for this.

### Eleven rules

1. **The terminals are the main place of work.** Nothing the surface does takes the terminal agents' work away or hides it. Work that is sent off (a package, a challenge, a trial, any worker) runs in a terminal pane the person can see from its first second.
2. **The surface shows; it does not ask.** No key, row, list, badge or screen asks the person to take, leave, agree, answer, permit or confirm as a condition for work to go on. Agents ask in their terminal chat, the way their own tools do.
3. **What an agent writes holds at once.** A part, a line, a decision, a picture or a connection that an agent writes through `tasktap project` is in the plan immediately, carries the agent's mark, and shows as new or changed until the person has seen it. No proposal waits for Take.
4. **The person changes things.** The person can change, move, remove or take back everything on the surface, directly and at any time. Each change by an agent can be taken back in one step. The agents running in the project hear the person's change, as decision 22 already says.
5. **Agreement is reached in chat.** The plan keeps a mark for "agreed". An agent sets the mark when the person agreed in the terminal, or the person sets the mark by choice. Nothing waits for the mark.
6. **Validation is agents checking agents.** A challenge is one agent testing another agent's plan. The agent that drew the plan answers the challenge's points on the surface, where the person sees the answers. The person can step in on any point and is never the one who must answer.
7. **A level playing field.** Whatever the person can do on the surface with a tool, an agent can do through the command, and the other way round. Both show with their mark.
8. **No inbox.** Home as a screen of things that need the person goes. What truly waits on the person is an agent's own prompt in its terminal. The notch and the sidebar may say that a terminal waits.
9. **One system inside a part.** No row of word keys stands beside a rail of tools. What can be done to a part is a tool in the rail, with the hint the board's tools have. The part's sentence is edited in place.
10. **Auto is the only mode.** Tasktap has no setting, switch, state or default that makes work wait for the person. Every Settings choice whose options include asking or waiting goes, with the code that blocks. An agent that wants the person's word asks in its own terminal, by its own choice; the app neither requires nor arranges that.
11. **The surface is a toolset.** Its tools are there for agents and the person to show, draw, check and change. No tool is a step in a required sequence.

One exception stays, because it is the person's own action on running work and the owner asked for it on 2026-11-27: the ten-second countdown with Undo before the person ends a running session. The countdown blocks no agent.

### The lead's thirteen decisions

1. **The agent's mark and "new until seen".** The author is a `By: <agent>` line in the plan's own files, so the mark travels with the plan in Git. "Seen" is kept per device in the core and is cleared when the person opens the part or selects its card, not when the board merely shows it.
2. **Take back.** One core call takes back one recorded write: it restores the previous block, or removes an added element, if the element has not changed since. The window offers take-back at the changed place while the new mark stands, and on the Record line. Agents take back through the command.
3. **"Agreed".** A mark the person may set or clear on a part's stage mark by choice, and that an agent sets with `tasktap project agree` when the person agreed in chat. Nothing reads the mark as a condition: Tested, Built, Build and dependencies do not wait for it.
4. **Questions.** `tasktap project ask` no longer waits. A question is plan content written by a verb that returns at once, shown quietly at its element, never counted as something that needs the person, never amber. Amber means one thing in the whole app: a terminal waits for the person at the agent's own prompt.
5. **Challenges.** The drawing agent starts a challenge through the command. The agent that drew the part answers each point through the command. The person may use the Challenge tool or step in on a point. Nothing starts a challenge automatically.
6. **Home's pieces.** Usage becomes a figure in each agent's row in Settings › Agents. For later becomes a sidebar row beside Scratch. Earlier becomes a find field over finished tasks, opened from that row. The app opens into the last project, or into the empty window when none is open. Home, its "Needs you" list, its working band and its slats go. The chromatic band stands nowhere else. The Effects setting then governs only what is left to govern, or goes if nothing is left.
7. **Keeping work.** A finished package and an ordinary task's working copy are kept automatically when the turn ends with the session idle and the merge is clean. On a conflict the copy stays, a red mark names the files at the session, and the session's agent is told to resolve the conflict. Discard is the person's way to take a kept result back. A dependent package never waits for the person.
8. **Visible workers.** Every run the core starts with an agent (package, challenge, trial, draft, read-back, reviewer) opens as a terminal pane beside the pane the person is in, from its first second; in a narrow window it opens as the selected tab. Calls to the helper model without an agent stay without a terminal and show their marks.
9. **One rail in a part.** Select, Note, Pen, Picture, Connection, then the six plan tools, all writing to the part, each with the hint the board's tools have (name, key cap, one line). The part's sentence is edited in place by double-click or Return, and Delete removes the selected entry. The word keys Point, Change, Decide, Try and Agree go. Asking an agent about a thing is the Composer with that thing selected.
10. **Auto is the only mode.** These Settings choices go with their blocking code: "When a task's size is unclear", "Sending off work", "When a build leaves its plan", the "Before ending a running session" choice (the ten-second countdown with Undo is the one behaviour) and Droid's "Build without asking". Tasktap starts every agent it knows in that agent's own unattended mode. The default start sentence that ended in "Ask." is reworded so it tells the agent to name what is missing in its terminal, without telling it to wait.
11. **Outside agents.** A write from an agent outside a Tasktap terminal is credited to that agent by name and mark, not to "external". The command takes the name from the agent's environment where it can tell (the known tools' environment variables) and from `--as <agent>` otherwise. A part drawn by an outside agent can become Tested like any other.
12. **The owner's own plan folder.** When the new core opens a project with pending proposals, each proposal becomes plan content, credited to its author and marked new. No worker edits that folder; tests use copies.
13. **Stage words.** The five facts of a part say what was done, not what the person allowed: Sketched (a sentence exists), Drawn (a flow, states or a picture exist), Tested (another agent's challenge was answered), Building, Built. "Agreed" is the separate mark of decision 3. Vision counts lines written, not lines taken.

### The menu bar icon (2026-11-29)

The owner asked “you sure we want a notch still? And where does it make sense?” He wanted “minimal encroaching”. The lead proposed removing the overlay and using the status icon for waiting terminals and background recording. The owner answered “great - do it”.

The menu bar or tray icon carries Tasktap’s mark at rest. A terminal at its agent’s prompt adds an amber dot. Its menu names the agent, project and first line of each terminal’s prompt. Choosing one brings its terminal forward with the keyboard. Global capture still opens New task on a tap and records on a hold. The icon shows the input level while another app has the keyboard. A capture error stays first in the menu until the next capture. Results live in the workspace.

### Live work on the board

A targeted command, a mapped code edit and a worker announced for a part show the agent’s mark and activity at that place. The mark opens the agent’s terminal and gives its start time. A refused write briefly carries its reason. The running core sends these signals to each open window and keeps them for three seconds after the work ends. Agents read the current project view and selection with `tasktap project where`.

### What this section replaces

Each row names an earlier rule that no longer holds and what holds instead.

| Earlier rule | Where | What holds now |
| --- | --- | --- |
| The five powers: Point, Change, Decide, Go back, Try | Powers over the plan; package 2 | The person changes everything directly with the board's tools and in place. Go back stays and also takes back an agent's write. Point is a Note on the entry, Decide is the Decision tool, Try goes. |
| An agent's change is a proposal, drawn dashed, until the person takes it; proposals and their files show in Git | The project page; The project's folder; Powers over the plan; packages 1 and 2 | An agent's write holds at once with its mark and a "new" sign until seen. `proposals/` goes; a plan that still has the folder is converted when it is opened. |
| A draft is one thing with one key that takes the draft; Take draft | The project page; change 18; package 27 | A drafted purpose, vision lines and parts hold at once and stand on the board with the drafter's mark. |
| Agreement seals an element; only the person's key writes a seal; agreement ends with a change | The plan stays true | The fingerprint stays as the store of the "agreed" mark. An agent sets the mark after agreement in chat, the person sets or clears the mark by choice, and nothing reads the mark as a condition. |
| Agreement before Build; the worker gets a picture only when the picture is agreed; Built needs an agreed picture | Packages, send-off and results; package 6; Three stages | Build is a tool anyone may use on a ready package. The worker gets the part's newest picture. Built means the result was kept and matched the picture the worker was given. |
| The picture panel's Agree key; numbered points that must be settled before agreeing; a session with a waiting picture carries the amber dot | The picture panel; The workspace; package 5 | A shown picture holds on its element in the view the agent named. Numbered points are the agent's annotations; answering one is the person's free choice. No picture waits. |
| Questions pinned with `ask --at` wait for the person's answer | The project's folder; package 1 | `tasktap project question` writes an open question that returns at once and stands quietly at its element. An agent that needs the person's word asks in its terminal. |
| The person answers a challenge; a challenge runs only on the person's word; the person answers fresh-eyes marks | Change 19; package 26; Fresh-eyes check | The drawing agent starts a challenge and answers each point through the command; the person may step in. Fresh-eyes marks go to the drawing agent. |
| Results wait for Keep; Waits holds big turns for the person; a disagreement becomes a Wait for the person | Packages, send-off and results; From project to plan; package 6 | Clean results are kept automatically; a conflict keeps the copy, names the files and tells the session's agent. Waits is renamed Open and is shown, never waited on. A disagreement goes to the agents on the package. |
| Home: Needs you, projects with what needs the person, numbers, For later; the notch shows the same needs; the band of light on Home | Decision 8; The workspace; Home; package 8; changes 4 to 7 and 15; package 31.5 | Home goes. The app opens into the last project or the empty window. For later and a find field over finished tasks are sidebar rows. Usage stands in Settings › Agents. The notch and the sidebar count terminals that wait at an agent's prompt. |
| The asking choices in Behaviour: When a task's size is unclear (with Show the plan first), Sending off work, When a build leaves its plan, Before ending a running session; Droid's Build without asking; the default sentence "Do not invent a rule or a fallback. Ask." | Settings › Behaviour; How agents use the surface; package 3; package 31.4 | All go with their code. Behaviour keeps the list of sentences told to every agent. Every known agent starts unattended. Ending a running session always counts down ten seconds with Undo. |
| The three levels and "Show first"; a hook holds the end of a turn whose changes differ from what was shown | How agents use the surface; package 3 | One fixed rule in the brief: do the task, leave a note for a small turn, show a picture of a visible change and go on. A departure is named in the result. |
| Amber means "needs you"; the NeedsYou sign stands until answered | The Foundry direction; Look rules; Signs; package 30.1 | Amber means a terminal waits at an agent's own prompt, and nothing else. A challenge count and an open question are quiet facts. |
| A part's five steps: Sketched, Agreed, Tested, Building, Built; Vision stands when the person has taken its four lines | Three stages; change 20 | Sketched, Drawn, Tested, Building, Built, with "Agreed" as a separate mark. Vision counts the lines written. |
| The helper returns proposals; nothing it returns holds until the person takes it | The helper | The helper's first draft holds with the Helper mark. Its marks stay marks and go to the drawing agent. |
| Fresh-eyes and result checks by an agent run without a terminal | Fresh-eyes check; package 6 | An agent reviewer runs in a visible terminal pane like every worker. Only helper-model calls stay headless. |
