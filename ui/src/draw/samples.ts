// Samples from easy to nasty, written the way an agent would write them.
export const SAMPLES: Record<string, string> = {
  'core-lifetime': `states "How long the Core runs."
  Not running -> Running : a window opens
  Running -> Waiting 60 s : nothing runs
  Waiting 60 s -> Running : something starts
  Waiting 60 s -> Not running : 60 s pass`,

  'core-architecture': `architecture "What talks to the Core."
  subject Core
  Workspace window -> Core : local
  Menu bar icon -> Core : local
  Core -> Agents' terminals : runs
  Core -> Plan files : reads, writes
  Core -> Device records : keeps`,

  'speech-flow': `flow "What happens when the person speaks."
  Hold key -> Listening -> Transcribing
  Transcribing -> Words go into the field : heard
  Transcribing -> Heard words stay : failed`,

  'package-states': `states "A work package from draft to done."
  Drafted -> Ready : the plan settles
  Ready -> Claimed : an agent takes it
  Claimed -> Building : work starts
  Building -> Waiting : asks the person
  Waiting -> Building : answered
  Building -> Checking : hands in
  Checking -> Building : a check fails
  Checking -> Done : every check holds
  Claimed -> Ready : given back
  Done -> Drafted : reopened
  Ready -> Dropped : left out
  Dropped -> Drafted : brought back`,

  'pairing-both-ways': `states "Pairing a device."
  Unpaired -> Paired : the person confirms the six-digit code on both screens
  Paired -> Unpaired : the device is removed in Settings or is not seen for 30 days`,

  'hub-seven': `architecture "What the Core starts and keeps."
  subject Core
  Core -> Claude Code : starts
  Core -> Codex : starts
  Core -> Plan files : writes
  Core -> Device records : keeps
  Core -> Speech : feeds
  Core -> Release feed : reads
  Core -> Menu bar icon : updates`,

  'flow-twelve': `flow "From a sketch to a checked result."
  Sketch
  Name the parts
  Draw states
  Agree the look
  Write packages
  Hand out
  Build
  Ask the person
  Check
  Join the work
  Review build
  Release`,

  'long-names': `architecture "Where a spoken sentence goes."
  subject The speech recogniser that runs on the person's own Mac
  The microphone of the person's Mac or the headset they plugged in -> The speech recogniser that runs on the person's own Mac : streams sound
  The speech recogniser that runs on the person's own Mac -> The text field of the agent's terminal that has the focus : types the words
  The speech recogniser that runs on the person's own Mac -> tasktap-speech-recogniser-model-cache-directory : loads its model from`,

  'single-node': `states "The Site has one state."
  Published`,

  'disconnected-pairs': `architecture "Two things that never talk."
  Site -> Release feed : reads
  Speech -> Microphone : listens to`,

  'two-groups': `architecture "What runs where."
  group "On the person's Mac": Workspace window, Menu bar icon, Core, Plan files
  group "In each agent's terminal": Claude Code, Codex, Project command
  Workspace window -> Core : asks
  Menu bar icon -> Core : asks
  Core -> Plan files : writes
  Claude Code -> Project command : runs
  Codex -> Project command : runs
  Project command -> Core : sends changes
  Core -> Claude Code : starts`,

  'loop-and-twins': `states "A terminal's attention."
  Quiet -> Working : output arrives
  Working -> Working : more output
  Working -> Waiting : asks a question
  Working -> Waiting : stops with a prompt
  Waiting -> Working : the person answers
  Waiting -> Quiet : the terminal closes`,

  'dense-five': `architecture "Everything talks to everything."
  Board -> Record : writes
  Board -> Challenges : opens
  Board -> Build : starts
  Record -> Challenges : feeds
  Record -> Build : informs
  Challenges -> Build : blocks
  Build -> Record : logs
  Challenges -> Board : shows
  Build -> Board : shows`,
};

const sample = (name: string): string => SAMPLES[name] ?? '';

/** Before and after pairs for stability: one node or one edge added. */
export const PAIRS: Record<string, [string, string]> = {
  'lifetime+state': [sample('core-lifetime'), sample('core-lifetime') + `\n  Running -> Updating : a new version arrives\n  Updating -> Running : restarted`],
  'architecture+component': [sample('core-architecture'), sample('core-architecture') + `\n  Speech -> Core : sends words`],
  'packages+edge': [sample('package-states'), sample('package-states') + `\n  Waiting -> Dropped : the person says no`],
};

/** The person dragged two nodes; the rest lays out around them (move from the laid-out place, by name). */
export const PINNED: Record<string, { text: string; pins: Record<string, [number, number]> }> = {
  'core-architecture': { text: sample('core-architecture'), pins: { 'Device records': [-70, 0], 'Menu bar icon': [0, 90] } },
  'package-states': { text: sample('package-states'), pins: { Dropped: [0, -80], Done: [60, 60] } },
};
