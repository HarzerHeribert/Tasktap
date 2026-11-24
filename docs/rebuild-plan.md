# Tasktap rebuild plan 2

Written 2026-11-24. This plan replaces the first rebuild plan of 2026-11-17. The first plan's last text is in git: `git show 284694c:docs/rebuild-plan.md`. Source comments in `ui/src` that cite a section by name ("Where Tasktap shows itself", "Keys on Windows", "design decision 9") mean that text.

**Starting point.** Tasktap 2.1.0 is released and `main` is the branch this plan is built on. The app as released is taken as sound. This plan takes parts of it apart; fine-tuning comes after the rebuild, not before.

Every screen named here is drawn on the owner's plan canvas, "Tasktap Workspace" (a private page, fourteen boards). This file says the same in words, so an agent can work from it alone.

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
5. **The agreed picture** now exists outside both heads. Every agent builds to the agreed picture.
6. **The agent builds.**
7. **The result is checked against the agreed picture.**

The same works the other way round: an agent that wants to do something shows a picture of its plan before it acts.

The picture takes whatever form helps: a flow, a sketch, a before and after, a metaphor.

## Decisions by the owner, 2026-11-24

1. **Planning, not guardrails.** An agent that knows the desired outcome, and whose roadblocks were cleared in the plan, has no reason to invent a rule or a fallback. Tasktap does not police agents.
2. **The project is the lasting thing.** Sessions are short-lived hands. Nothing on the surface goes blank when no agent runs.
3. **Every agent.** The surface works with Claude Code, Codex and any other agent, so its content lives as plain files in the project folder.
4. **Nothing in the person's own setup is touched.** An agent learns about the surface in what Tasktap passes when it starts the run. Tasktap gives a run its hooks for that run only, as the released app already does to hear what a session is doing, and writes nothing into the person's own agent settings or project. A session started outside Tasktap gets no hook and feels nothing. (First said as "no hooks"; reworded by the owner on 2026-11-24: the reason was never the hook, it was the person's setup.)
5. **Agents use the surface on their own,** and only when the task needs it. The person never has to say "plan this".
6. **No token burner.** No feature may spend the working agent's own Claude tokens. Local tools come first. The ChatGPT plan is free to use.
7. **Routing across projects goes.** A person wants to be intentional about where a thought goes. Project level is enough.
8. **Home becomes the view across all projects,** with a few numbers.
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
20. **Work is not cut small for the app's sake.** An agent can change ten thousand lines in one sitting. Tasktap does not need to know which part a running agent is on, and does not pass a change of the plan into a running agent. A change of the plan reaches an agent with its next run.
21. **How agents behave is the person's to set.** Settings gets a Behaviour section that nudges agents to behave a certain way, and the person changes it to their liking.

## Words

| Word | Means |
| --- | --- |
| Home | The view across all projects. |
| Project | A folder. A project lasts and owns the plan. An open project is what the first plan and the app's code call a workspace. |
| Part, package | Pieces of the plan. Parts and packages are on the Project page. |
| Session | One agent or one shell in a terminal. A session is short-lived. A session belongs to a project and, when sent off from a package, to that package. |
| Scratch | Loose terminals with no project and no plan. |

"Workspace" stays only as the name of the window.

## The workspace

Terminals stay the workspace. A click on a project's name opens the project where the person left it, with the cursor in the terminal.

**Everything is a tab.** A project's view is tabs and nested splits, as today (`ui/src/workspace/layout.ts`), and a preview is already a tab that opens beside its terminal (`ui/src/workspace/preview.tsx`). This plan adds:

1. **The Project tab.** The Project page is a tab of its project, first in the tab row, one per project. A project with nothing running shows its Project tab.
2. **Pictures.** A picture opens beside the terminal of the agent that showed it, the way a preview does today. Nothing opens until an agent shows something or the person presses Draw. A session with a picture waiting carries the amber dot. On a narrow window the picture is a tab next to the terminal.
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

- Home, with the count of what needs the person.
- Each open project by its name, foldable. A folded project shows how many of its sessions need the person.
- Under a project, its sessions only: the agent's own mark, what the session works on, and its state. A session sent off from a package carries the package's name; any other keeps its own title, as today.
- Scratch, last.

Parts, packages, pictures and Look are not in the sidebar: they are on the Project page. A worker's copy of a project never appears as an entry of its own.

Where everything else lives:

| Thing | Place |
| --- | --- |
| Purpose, parts, decisions, open questions | Project page |
| Look (theme, mood, rules, previews) | A strip on the Project page that zooms open |
| Flow, states, looks, decisions of one part | Inside the part, after opening the part |
| Agreed pictures | On the part they belong to |
| Packages ready to build | On their part, each with a Build key |
| Results, things that need the person | Home and the notch |
| Messages between agents | On the package or terminal they concern |

Not offered: a chat window, a kanban, a screen about agents.

## The project page

The project page is what an AGENTS.md says, visualized. It shows, top to bottom: the purpose in one sentence, the parts, the look strip, the open questions and what is decided. Agents get the same content as text in their start brief.

A part opens into its own views: Flow, States, Looks, Decisions and Packages. The notation is loose (boxes, arrows, groups, sketches) with plain text underneath, so every agent can read and write it. The same views carry over to other kinds of work with different words.

Both sides handle the same things. An agent's change is drawn dashed and carries the agent's mark until the person takes it.

## The project's folder

The content of the Project page lives in `.tasktap/project/` in the project folder (`purpose.md`, `parts.md`, `flow/<part>.md`, `decided.md`, `open.md`, `packages/<name>.md`, `scratch/`, `look/`). Agents use the content through one command: `tasktap project read`, `propose part`, `propose step`, `ask --at`, `show <file>`.

- **In git by default** when the project folder is a repository. Tasktap never commits: the files show up as changes, to be committed with the work.
- **The same without git.** The Project page works unchanged when the folder is no repository, when the project's own ignore file leaves `.tasktap` out, and when the option is off.
- **The option is in Settings › Projects,** per project. When the option is off, Tasktap keeps the folder out of git with an ignore file inside `.tasktap`, and touches none of the person's files.
- **In the folder:** everything that is the plan. That includes scribbles and an agent's proposals the person has not taken yet.
- **Not in the folder:** which sessions run, the records of runs, messages between running agents, and usage. These are about one machine and stay in Tasktap's own data there.

Three consequences, proposed and not built:

- **Worker copies.** A worker runs in its own copy of the project on its own branch (`core/src/isolate.rs`), and that copy carries its own `.tasktap`. The `tasktap project` command always reads and writes the project's main folder, never the copy.
- **Branches.** The plan follows the branch that is checked out. A change to the plan made on a branch reaches `main` with the merge, so the Project page changes when the person switches branches.
- **Proposals show in git.** Because proposals are in the folder, an agent's proposal shows as a changed file before the person has taken it.

To settle while building step 1: whether large media (video, renders) goes into git.

## The plan stays true

The rules are the owner's (decisions 17 and 18). The details of how Tasktap enforces them are proposed.

### Plan and page

- **One source.** The purpose, parts, steps, decisions, open questions and packages on the Project page are drawn from the plan's files. There is no second copy: changing an element on the page writes its file, and changing the file redraws the element.
- **No picture without a place.** A picture, scribble, render or component shows only through an entry in the plan's text. The entry names the picture's file and says in one sentence what the picture shows, so an agent that cannot see the picture can still read the plan.
- **Refused at once.** Agents change the plan through the `tasktap project` command. The command refuses a picture without a place and a sentence, and a changed picture whose sentence did not change. The refusal says what is missing, so the agent can put it right in the same turn. The start brief names the rule in one sentence.
- **A write around the command is refused too, where the agent's tool takes a hook for one run.** The hook sees the write to `.tasktap/project/` before it happens, refuses it, and gives the agent the reason and the command to use. The table under "How agents use the surface" says which tools allow this.
- **Agreement seals an element.** When the person takes or agrees to an element, Tasktap records a fingerprint of the element's text and of every picture the element points to. A write that no hook caught (a tool without hooks, a write hidden in a shell command, the person's own editor) breaks the seal: the element is drawn as changed and not agreed until the person takes the element again. Tasktap computes the fingerprint on the Mac, with no tokens. Only the person's key writes a seal.
- **The limit.** Tasktap can tell that an element changed and that its agreement no longer holds. Tasktap cannot tell whether the new sentence describes the new picture truthfully. That is what the person's look and the fresh-eyes check are for.

### The code registry

- **What the registry holds.** For each piece of code: the element of the plan the code serves, the code's fingerprint when the element was last agreed, and whether the last change came from a run inside Tasktap.
- **Code is named, not numbered.** A piece of code is a folder, a file, or a named thing in a file (a function, a component, a type). Tasktap finds the lines of a named thing when the code is shown. Line numbers are not stored, because every edit above a piece moves its lines and a stored number would be stale after the first change.
- **Tasktap keeps the registry, not the agent.** The run's hooks already tell Tasktap every tool call of a session, so Tasktap knows which session changed which file as the change happens. When a turn ends with changed code that has no part, the hook holds the end of the turn and lists that code, so the agent places it at once.
- **A big sitting stays cheap.** A package or a session may reach across several parts. Changed code in a file that has a part keeps that part. A new file in a folder that has a part takes that part. A worker's new code in a place no part owns takes the part of its package when the package names one part. Only what is left has to be named by the agent, so the list at the end of a turn stays short however much was changed.
- **One owner.** A piece of code serves one element. Code that several parts use belongs to a part of its own.
- **Changed outside Tasktap.** When a piece's fingerprint differs and no run inside Tasktap accounts for the change, the part shows "changed outside Tasktap" with a Reconcile key. Reconcile starts an agent that reads what changed and proposes the change to the plan. The reconciling agent does not spend the working agent's Claude tokens (decision 6).
- **Existing code.** In a project that Tasktap meets for the first time, code starts as "no part yet". The Project page counts that code and nothing is blocked. When a project opens with code that has no part or that changed outside Tasktap, the Project page offers to map or reconcile it with the agent the person chooses. The offer is never a block. Files that git ignores stay out of the registry.
- **Where the registry lives.** Which code serves which element is part of the plan and lives in the project's folder. Which run changed what is about one machine and stays in Tasktap's own data.

### From project to plan

A change in the project reaches the plan by one of three routes:

1. **A package comes back.** The result brings its changes to the plan: what was built and where the worker turned. Keep takes the code and the plan change together.
2. **A session changes something without a package.** The note of "Do it and note it" is a proposed change on the plan, not a line in the terminal.
3. **The change comes from outside Tasktap:** the person's own edit, a pull, another tool. The registry shows the change on its part, and Reconcile brings the plan back in line.

## The picture panel

The panel shows one picture at a time: the person's scratch, an agent's draw-back, or a preview an agent posted.

**The scratch pad.** The person draws roughly, with one color per component, to say where something goes. The agent draws the scratch back clean in the same colors, with numbered points to settle and an Agree key. A color with no name is the agent's first question.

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
| Do it and note it | A small turn was taken; the note makes it undoable. Proposed as the default when unclear |
| Show first | See below |

**Show first** when the task adds or removes a part, changes how parts work together, changes what a person sees, touches something decided, touches money, user data, secrets or a public interface, or would need an invented rule or fallback.

**While a run is going,** its hooks tell Tasktap each tool call, and Tasktap may answer through them. Three answers are planned: refuse a direct write to the plan folder, hold the end of a turn that leaves changed code without a part, and hold the end of a turn whose changes differ from what was shown. A hook says nothing when there is nothing to refuse, so a quiet run costs no tokens. A hook that cannot reach Tasktap lets everything through.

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

**The accepted cost:** a task that turns out bigger than it looked is caught at the end of its turn, not while it runs. With an agent whose tool takes no hook it is caught on the result.

## Settings › Behaviour

The section is the owner's (decision 21). Its rows and their first settings are proposed.

Behaviour is a section of Settings, in the place the Placing section leaves when routing across projects goes. What is set there goes into the start brief of every run Tasktap starts, for every agent. A project's own rules are not set here: they are part of that project's plan.

| Row | Choices | Proposed first setting |
| --- | --- | --- |
| When a task's size is unclear | Just do it, Do it and note it, Show first | Do it and note it |
| Sending off work | Agents never, Agents ask you, Agents decide | Agents ask you |
| When a build leaves its plan | Finish and say so, Stop and wait | Finish and say so |
| Told to every agent at its start | A list of sentences. Each can be switched off, reworded or removed, and the person adds their own | See below |

The sentences Tasktap brings:

- On: "When you leave the plan, say so in your result, not in a comment or a new document."
- On: "A correction applies to the thing it was given on. Do not make a general rule of it."
- On: "Bring a screenshot or recording of what you built."
- On: "Do not invent a rule or a fallback. Ask."
- Off: "Write no comment that explains or justifies a change. The reason goes in your result."

The row shows how many words its sentences add to each run's start, so the list stays short (decision 6). The first three sentences and the one that is off come from Lauren Tan's talk "All Code Is Slop (Except Mine)" (AI Engineer CODE, 2026-11-11).

**Not on this page:** the rule that a change to the plan needs its text (decision 17). The app enforces that rule, and it cannot be switched off.

## Powers over the plan

Proposed; the owner's answer is pending.

- **The person can** Point (a question or mark on a thing), Change, Decide, Go back, and Try (draft edits to discuss first).
- **A change by the person holds at once.** The agent gets the difference and only reports a collision: the change contradicts a decision, breaks a dependency, or makes a ready brief stale. The agent cannot revert the change.
- **A change by an agent is a proposal** until the person takes it.
- **A running agent keeps the plan it started with** (decision 20). A change of the plan reaches an agent with its next run.

## Packages, send-off and results

A package holds four things: the outcome, what the package is not handling, what was cleared first, and pieces to reuse.

Each ready package has a Build key, and saying it does the same. Tasktap writes the brief from the project and starts the worker in its own copy, cleaned up afterwards. A package that depends on another is held until the other is done.

A run comes back as: Built, Learned, Turned (small turns the worker took, noted and undoable) and Waits (big turns wait for the person). The result is shown beside its agreed picture, with Keep, Discard and Open.

Messages between agents are tied to a package. There are three kinds: Handoff, Heads-up and Claim. Agents do not hold discussions; a disagreement becomes a Wait for the person. Posting goes through the `tasktap` command.

## Fresh-eyes check

When a plan is marked ready and is more than a small change, two or three fresh reviewers read it. They see only the plan and the code the plan names. Ideally they are a different agent, on the ChatGPT plan.

Findings are a handful of marks on the plan ("unclear", "undecided", "touches user data"), answered in place. There are no report files. Edge cases appear only as "which cases does this plan leave undecided?", at most three. Security is one angle of the review, not a worker of its own. After a build, the same check compares plan and code.

The reviewer prompts of Google's Elephant-Goldfish Model plugin are Apache 2.0 and may be reused with notice.

## Routing

**Goes:** placing a thought across projects by a model, the placing question and the placing record, the hold with Undo before a start, and "Auto" in the Composer. With them go the small placing models and the consent step for them.

**Stays:**

- A thought goes to the project the person is in.
- Inside a project, where the person types decides: a terminal's own line means that session, the Composer means a new run.
- One hint, with no model: when a running session already works on the part the thought concerns, the Composer offers that session beside a new run.
- Saying or typing a project's name switches the project, matched on the machine.

**Measured** ([projects-design.md](projects-design.md)): a thought that names its project was placed right 38 times of 38, on the machine, with no model. A thought that only describes the work was placed right 10 times of 16. Routing worked exactly when the person was already intentional.

**The cost:** a thought can no longer be spoken from anywhere without choosing a place. A thought with no project lands in "For later" on Home.

## Home

Home stops being where tasks start and becomes the view across all projects:

1. **Needs you,** across all projects.
2. **Projects,** each with its state.
3. **Numbers, each one to act on:** usage against each plan and its limit; agents waiting on the person; results that matched their agreed picture; results kept and discarded.
4. **For later:** thoughts without a project.

The Composer on Home names its project on a chip, set to the last project.

To check before the usage numbers are built: whether each agent reports its usage to Tasktap, and whether a plan's limit can be read.

## Build order

Rules that carry over from the first plan: no features outside this plan, and the user guide changes in the same change as the behavior.

| Step | Work | Done when |
| --- | --- | --- |
| 1. Project page from plain files | The Project tab and its page: purpose, parts, open questions, read from `.tasktap/project/` in the project folder. The option in Settings › Projects. | Tasktap's own project opens on its purpose, parts and open questions. A part added in the files appears on the page. `tasktap project read` gives an agent the same content, from a worker's copy too. A project that is no repository shows its page the same. |
| 2. Start brief and run hooks | The project brief, the three levels and the command, passed when Tasktap starts a run. The run's hooks answer as well as listen. Settings › Behaviour, whose rows go into the brief. | A run in Claude Code and a run in Codex both show they know the purpose and what is decided. A direct write to the plan folder by each is refused with the reason. A sentence switched off in Settings › Behaviour is missing from the next run's brief, and a sentence the person added is in it. Nothing was written into the person's own agent settings, and a session started outside Tasktap runs no Tasktap hook. |
| 3. Pictures and windows | A picture beside its terminal, with SVG, one-file HTML and stills, and `tasktap project show`. The Project tab side by side and in its own window. | An agent posts each of the three and each appears beside its terminal, without taking the keyboard. Agent-written HTML cannot reach the network or Tasktap. The Project tab pops out to a second window and folds back in. `tasktap project show` refuses a picture without a place and a sentence, and says what is missing. |
| 4. Draw and draw-back | The Draw key, the scratch pad with one color per component, the draw-back with numbered points, Agree. | The person scribbles, an agent draws back, the person settles the points and agrees. The agreed picture is kept on its part. A change to an agreed picture ends its agreement until the person takes the picture again. |
| 5. Look strip | Theme read from the project's own token file, mood images, rules, previews. | Tasktap's own look shows from `ui/src/tokens.css`. A preview posted by an agent appears on the strip. |
| 6. Packages and send-off | Packages on a part, Build by key or voice, the worker in its own copy, the result with its four fields. | A ready package is built by a worker that never touched the person's working folder. The result is shown beside its agreed picture. |
| 7. Code registry | Code tied to the plan's elements by folder, file and named thing. The mark for code changed outside Tasktap, and Reconcile. | The code of a kept result that reached across three parts has its parts without the agent naming anything, where the files or folders had a part before. A file edited outside Tasktap marks its part, and Reconcile proposes the plan change. A note that leaves changed code without a part is refused and lists the code. |
| 8. Fresh-eyes check | Reviewers with fresh eyes, their marks on the plan, the comparison after a build. | Marking a plan ready returns a handful of marks. No Claude tokens of the working agent were spent. |
| 9. More to render | Audio with Slats, shaders with their cost, motion, before and after, all states, example cases. | Each renders in the panel from a file an agent posted. |
| 10. Home and the routing cut | Home across all projects with its numbers. Placing across projects is removed. | A thought typed in a project starts there with no placing step. Home shows what needs the person across every project. |

After this plan: computer use, as a separately signed helper built on trycua's cua-driver (MIT), without its AGPL perception extension. No code from cmux (GPL-3.0).

## Cut list

- The model router in `core/src/route.rs`, and the placing record in `core/src/placings.rs` with its replay tool.
- The placing question and the hold with Undo.
- "Auto" on the Composer's destination chip. The chip stays and names the project.
- Home as the place where every task starts.
- The Placing section of Settings. Behaviour takes its place.

The name matcher stays, as the way to switch project by name.

## Open with the owner

1. Does a change by the person hold at once, with the agent only reporting collisions?
2. Are the first settings of Settings › Behaviour right: do it and note it, agents ask before they send off work, and a build that leaves its plan finishes and says so?
3. Should Tasktap also write an AGENTS.md file, so agents started outside Tasktap read the project too?
4. With routing across projects gone, how much of the map of projects ([projects-design.md](projects-design.md)) is still needed beyond the name matcher and the list of projects on Home?