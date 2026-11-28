// Fixture writers use the same calls as the window.
const writtenDraft = (rpc, args) => rpc('plan.write_draft', args);
const writtenEdit = (rpc, args) => rpc('plan.write', args);
const changedChallenge = (rpc, project_id, part, action) => rpc('challenge.change', {
  project_id, action: action.do === 'start' ? { do: 'start', part } : action,
});
module.exports = { writtenDraft, writtenEdit, changedChallenge };
