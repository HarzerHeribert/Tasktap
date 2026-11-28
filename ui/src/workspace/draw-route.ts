// “The picture panel”: the project owns the ink. Only this machine knows which
// agent was asked, which terminal it used and which posted picture answered.
import type { PlanPicture, Preview } from '../../../core/proto/protocol.ts';
import type { DrawIntent } from '../capture.tsx';
import { records, redraw } from '../page.ts';
import { placedFile, reviewPlacement } from './picture-data.ts';

export type DrawingRoute = {
  intent: DrawIntent;
  terminal?: string;
  part?: string;
  request?: string;
  savedAnswer?: {part:string; text:string; request:string};
  before?: Record<string, number>;
  answer?: { id: string; rev: number; picture: PlanPicture; at: string; proposal: string | null };
};
const prefix = 'tasktap.draw-route.';
const routes = new Map<string, DrawingRoute>();
export function drawRoute(project: string): DrawingRoute {
  let route = routes.get(project);
  if (!route) {
    route = JSON.parse(localStorage.getItem(prefix + project) ?? 'null') ?? { intent: { draft: '', current: null } };
    routes.set(project, route!);
  }
  return route!;
}
export function rememberRoute(project: string, route: DrawingRoute) {
  routes.set(project, route);
  localStorage.setItem(prefix + project, JSON.stringify(route));
}
addEventListener('storage', (e) => {
  if (e.key?.startsWith(prefix)) {
    routes.delete(e.key.slice(prefix.length));
    redraw();
  }
});

export function answersPad(project: string, preview: Preview) {
  const route = drawRoute(project);
  if (route.answer) {
    if (route.answer.id !== preview.id) return false;
    if (route.answer.rev === preview.rev) return true;
    // A corrected export from the same terminal keeps its original name.
    // A separately named SVG is a new picture with a tab of its own.
    if (placedFile(project, preview).split('/').at(-1) !== route.answer.picture.file.split('/').at(-1)) return false;
  }
  if (!route.request || preview.rev <= (route.before?.[preview.id] ?? -1)) return false;
  const session = route.intent.current
    ? records.sessions.get(route.intent.current)
    : [...records.sessions.values()].find((s) => s.thought_id === route.request);
  if (!session?.terminal_id || session.terminal_id !== preview.terminal_id || !placedFile(project, preview).endsWith('.svg'))
    return false;
  const panel = reviewPlacement(preview);
  if (panel === null || (panel && !panel.shown)) return false;
  const placed = panel?.shown;
  if (placed && (route.part ? placed.at !== route.part : !placed.at.startsWith('part/'))) return false;
  if (placed) rememberRoute(project, { ...route, answer: { ...placed, id: preview.id, rev: preview.rev } });
  return true;
}
