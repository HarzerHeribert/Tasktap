// “Realignment” (docs/build/z0.md): the helper's first draft holds at once through `plan.write_draft`. Until package
// A's handler is joined the core answers `not_built`; the checks then write the same draft through the old calls in
// one step, without any key in the window. The join deletes the fallback.
async function writtenDraft(rpc, args) {
  try {
    return await rpc('plan.write_draft', args);
  } catch (e) {
    if (!/not built yet/.test(String(e?.message ?? e))) throw e;
    await rpc('plan.draft', args);
    const page = await rpc('plan.read', { project_id: args.project_id });
    return rpc('plan.take_draft', { project_id: args.project_id, if_rev: page.rev });
  }
}
/** One write that holds at once, as the person's or an agent's; the stand-in is the old device write. */
async function writtenEdit(rpc, args) {
  try {
    return await rpc('plan.write', args);
  } catch (e) {
    if (!/not built yet/.test(String(e?.message ?? e))) throw e;
    return rpc('plan.change', args);
  }
}
/** Decision 5: start a challenge or settle a point through `challenge.change`; the stand-in is the old device call. */
async function changedChallenge(rpc, project_id, part, action) {
  try {
    return await rpc('challenge.change', { project_id, action: action.do === 'start' ? { do: 'start', part } : action });
  } catch (e) {
    if (!/not built yet/.test(String(e?.message ?? e))) throw e;
    return rpc('challenge.act', { project_id, part, action });
  }
}
module.exports = { writtenDraft, writtenEdit, changedChallenge };
