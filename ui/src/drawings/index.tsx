// “Tools” and “Three stages”. The drawings use one 24-unit hand. The tool
// reveals its last stroke once per play, leaving the completed drawing at rest.
import type { PartStage, ProjectStage, StageFacts } from '../../../core/proto/protocol.ts';

const drawings = {
  select: (
    <>
      <path d="M5 3v16l4-4 3.5 6 2.5-1.5-3.5-6L18 13z" />
    </>
  ),
  note: (
    <>
      <path d="M5 3h14v12l-6 6H5zM19 15h-6v6" />
      <path d="M8 8h8m-8 4h5" />
    </>
  ),
  pen: (
    <>
      <path d="M2 16c3-9 6-10 8-3s5 6 7 1 3-7 5-6" />
    </>
  ),
  picture: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <circle cx="16.5" cy="8.5" r="1.5" />
      <path d="m3 16 5-5 4 4 3-3 6 6" />
    </>
  ),
  connection: (
    <>
      <circle cx="4" cy="18" r="1.5" />
      <path d="M5.5 18c6 0 7-12 15-12m-3-3 3 3-3 3" />
    </>
  ),
  flow: (
    <>
      <rect x="2.5" y="8" width="6" height="8" rx="1.5" />
      <rect x="15.5" y="8" width="6" height="8" rx="1.5" />
      <path d="M8.5 12h7M13 9.5l2.5 2.5-2.5 2.5" />
    </>
  ),
  states: (
    <>
      <circle cx="6.5" cy="12" r="3.5" fill="currentColor" />
      <circle cx="17.5" cy="12" r="3.5" />
      <path d="M9 8.5q3-2.5 6 0M15 15.5q-3 2.5-6 0" />
    </>
  ),
  look: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M3 9h18M14 12.5h4M14 16h2.5" />
      <rect x="6" y="12" width="5" height="4.5" rx=".75" />
    </>
  ),
  decision: (
    <>
      <path d="M12 3l4.5 4.5L12 12 7.5 7.5z" />
      <path d="M12 12v3.5H6V20" opacity=".4" />
      <path d="M12 15.5h6V20" />
    </>
  ),
  package: (
    <>
      <rect x="4" y="8" width="16" height="12" rx="1.5" />
      <path d="M4 12h16M10 15.5h4M8 8l1.5-3.5h5L16 8" />
    </>
  ),
  challenge: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="1.5" />
      <path d="M13 5l-2.5 4.5 3.5 2.5-3 7" />
    </>
  ),
  board: (
    <>
      <rect x="3" y="5" width="7" height="5" rx="1" />
      <rect x="14" y="14" width="7" height="5" rx="1" />
      <path d="M10 7.5c4 0 0 9 4 9" />
    </>
  ),
};
export type ToolName = Exclude<keyof typeof drawings, 'board'>;
export const tools = Object.keys(drawings).filter((n): n is ToolName => n !== 'board');

export function Drawing({ name, play = 0 }: { name: keyof typeof drawings; play?: number }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class="tool-drawing"
      data-drawing={name}
    >
      <g key={play} data-play={play || undefined}>
        {drawings[name]}
      </g>
    </svg>
  );
}

const steps = ['sketched', 'agreed', 'tested', 'building', 'built'] as const;
export function StageMark({ facts }: { facts?: PartStage }) {
  const label = facts ? steps.map((s) => s + (facts[s] ? ' yes' : ' no')).join(', ') : 'Part stages unavailable';
  return (
    <svg width="53" height="24" viewBox="0 0 53 24" role="img" aria-label={label}>
      <title>{label}</title>
      {steps.map((s, i) => (
        <rect key={s} x={i * 11} y="10" width="9" height="4" rx="1" fill={facts?.[s] ? 'var(--fg)' : 'var(--line2)'} />
      ))}
    </svg>
  );
}

export function StageLine({ facts, selected = facts.current, open }: { facts: StageFacts; selected?: ProjectStage; open: (stage: ProjectStage) => void }) {
  const labels = {
    vision: facts.vision_lines_taken + ' of 4 lines taken',
    plan: facts.tested_parts + ' of ' + facts.total_parts + (facts.total_parts === 1 ? ' part tested' : ' parts tested'),
    build: facts.building_packages + ' building, ' + facts.returned_packages + ' returned',
  };
  return (
    <nav class="stage-line" aria-label="Project stages">
      {(['vision', 'plan', 'build'] as const).map((stage) => (
        <button key={stage} aria-current={selected === stage ? 'step' : undefined} onClick={() => open(stage)}>
          <b>{stage[0]!.toUpperCase() + stage.slice(1)}</b>
          <span title={labels[stage]}>{labels[stage]}</span>
        </button>
      ))}
    </nav>
  );
}
