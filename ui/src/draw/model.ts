// Types of the diagram layout: the model an agent's diagram is read into, the intermediate
// layouts the engine builds and compares, and the finished layout the app draws.

export type Kind = 'states' | 'architecture' | 'flow';
export type Font = { size: number; weight: number; lh: number };
export type Measure = ((text: string, f: Font) => number) & {
  metrics: (f: Font) => { asc: number; desc: number };
};

export type ModelNode = { id: string; idx: number; name: string; subject?: boolean; group?: string; pin?: { x: number; y: number };
  /** A flow step's sentence, shown as its card's second line when it fits whole. */
  note?: string };
export type ModelEdge = { id: string; idx: number; from: string; to: string; words: string; dashed: boolean };
export type ModelGroup = { id: string; idx: number; name: string };
export type Model = { kind: Kind; title: string; nodes: ModelNode[]; edges: ModelEdge[]; groups: ModelGroup[] };

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
/** A node's shape: centre, size and corner radius. */
export type Shape = { x: number; y: number; w: number; h: number; rx?: number };

/** Path pieces of a line: move, line, cubic and quadratic curve. */
export type Seg =
  | { t: 'M'; x: number; y: number }
  | { t: 'L'; x: number; y: number }
  | { t: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { t: 'Q'; x1: number; y1: number; x: number; y: number };

export type Dir = 'LR' | 'TB';
export type Style = 'curved' | 'orthogonal';
export type Family = 'layered' | 'ring' | 'compound' | 'rows';
export type Uniform = 'rank' | 'all';

/** One way to lay a diagram out. */
export type Candidate = {
  family: Family;
  dir?: Dir;
  style?: Style;
  flip?: string[];
  bands?: boolean;
  uniform?: Uniform;
  wrap?: number;
  rowGap?: number;
  inner?: Dir;
};

/** The words of a line, measured and wrapped. */
export type Words = { w: number; h: number; lines: string[] };
/** A word box placed on the drawing. */
export type Label = Rect & { lines: string[] };

// Measured input of the engine.
export type PNode = {
  id: string;
  idx: number;
  name: string;
  lines: string[];
  w: number;
  h: number;
  rx: number;
  subject: boolean;
  group?: string;
  band: number;
  pin?: Pt;
  /** A flow step's card: its words start at the card's left inset (flow.ts CARD), the name in the step role. */
  start?: boolean;
  /** The card's second line. */
  note?: string;
};
export type PEdge = { id: string; idx: number; from: string; to: string; label: Words | null; dashed: boolean };
export type PGroup = { id: string; name: string; band: number; labelW: number };
export type Prepared = { kind: Kind; nodes: PNode[]; edges: PEdge[]; groups: PGroup[] };

// Intermediate layouts.
export type WorkNode = PNode & { x: number; y: number; pinned?: boolean };
export type WorkEdge = {
  id: string;
  from: string;
  to: string;
  segs: Seg[];
  label: Label | null;
  needsLabel: boolean;
  e: PEdge;
  head: Pt[];
  inward?: boolean;
  loop?: boolean;
  done?: boolean;
  follower?: boolean;
};
export type WorkGroup = { id: string; name: string; x: number; y: number; w: number; h: number; labelW: number; nameX?: number };

/** What the engine records about the layout it chose. */
export type Meta = {
  crossings?: number;
  rows?: number;
  layerCount?: number;
  layerOf?: Record<string, number>;
  rowGap?: number;
  compound?: boolean;
  family?: Family;
  dir?: Dir;
  style?: Style;
  uniform?: Uniform;
  inner?: Dir;
  tried?: Tried[];
};
export type Tried = Quality & { family: Family; dir?: Dir; style?: Style; uniform?: Uniform; inner?: Dir; rowGap?: number };

export type Layout = {
  kind: Kind;
  nodes: WorkNode[];
  edges: WorkEdge[];
  groups: WorkGroup[];
  center: Pt | null;
  meta: Meta;
  style?: Style;
  uniform?: Uniform;
  offset: Pt;
  width: number;
  height: number;
};

// The finished layout.
export type LaidNode = {
  id: string;
  idx: number;
  name: string;
  /** Centre. */
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
  lines: string[];
  subject: boolean;
  group: string | undefined;
  pinned: boolean;
  /** A flow step's card (flow.ts): words from the left inset, the name in the step role, a second line. */
  start?: boolean;
  note?: string;
};
export type LaidLabel = { x: number; y: number; w: number; h: number; lines: string[] };
export type LaidEdge = {
  id: string;
  from: string;
  to: string;
  segs: Seg[];
  /** Three points of the arrow head: one side, the tip, the other side. */
  head: Pt[];
  label: LaidLabel | null;
  loop: boolean;
  dashed: boolean;
};
export type LaidGroup = { id: string; name: string; x: number; y: number; w: number; h: number; nameX: number; labelW: number };
export type Laid = {
  kind: Kind;
  nodes: LaidNode[];
  edges: LaidEdge[];
  groups: LaidGroup[];
  width: number;
  height: number;
  /** How far the drawing moved to start at its margin. */
  offset: Pt;
  meta: Meta;
};

export type Quality = {
  score: number;
  nodeHits: number;
  wordHits: number;
  crossings: number;
  bends: number;
  jogs: number;
  width: number;
  height: number;
};

/** What the engine reads of an earlier layout, so a changed diagram keeps its shape. */
export type Previous = {
  family: Family;
  dir: Dir | null;
  rowGap: number | null;
  nodes: { name: string; x: number; y: number }[];
  layerOf: Record<string, number> | null;
};

export type Limits = { maxWidth: number; maxHeight: number; maxNodes: number; maxEdges: number };
export type LayoutOptions = Partial<Limits> & { previous?: Previous | null; statesLines?: 'arcs' | 'elbows' };
export type LayoutResult = { refused: string } | { laid: Laid; quality: Quality; previous: Previous };
