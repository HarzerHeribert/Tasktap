export function drawingInstructions(at: string | undefined, point: {kind: string; x: number; y: number; question: string; answers: string[]}) {
  return [
    'First identify the kind of drawing: a screen, a flow, a decision tree, a sequence between actors, a set of states, a structure or a metaphor. Then draw it cleanly in the same kind.',
    'Keep every arrow pointing in its original direction. Keep a tree a tree, with its condition written on each branch. Preserve typed labels, relationships and colours. If you choose a different kind, explain that change in a numbered point.',
     'Classify by the connections, before choosing a tab. When a single decision fans out along separately labelled conditions, use data-kind="Decision tree" and data-view="Flow". Draw a parent and one distinct child per branch. Put the original condition text beside its own connecting arrow. A linear chain of actions uses data-kind="Flow". The view names a tab and is independent of the drawing kind.',
    'In the root SVG put data-kind="<kind>" and data-view="<view>". Use data-view="looks" for Screen drawings, States for a set of states, Flow for a flow, decision tree, sequence or structure. For a metaphor choose the view it explains.',
    'Write the clean SVG to a new file in the root of your working copy. The original scratch and .align52/project are read-only for agents.',
    'Run align52 project show <your-new-file.svg> --at ' + (at ?? '<chosen-part>') +
      ' --says "<what the drawing shows>" to post the drawing beside this terminal.',
    'Use SVG metadata with a JSON array of numbered points. Each point has kind ("Misread", "Made up" or "Left out"), x and y as percentages of the drawing, question, and answers (choices or [] for free text). Put each point on the branch, arrow, label or shape it refers to.',
    'Example: <metadata id="align52-points">' + JSON.stringify([point]) + '</metadata>.',
    // “Realignment”, rules 2 and 10: the picture holds once shown. An agent that needs the person's word asks in its terminal.
    'The picture holds on its element as soon as it is shown. Continue with the task; if you need an answer from the person, ask in your terminal.',
  ].join('\n');
}
