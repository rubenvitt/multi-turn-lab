// Plays one scripted conversation against a model. `call({system, user, schema})` is the only
// provider-specific part and returns {parsed, ...meta}. The app logic here only validates and stores.
import { SYSTEM_PROMPT, OUTPUT_SCHEMA, EMPTY_DRAFT, userContent, validate } from './prompts.mjs';

export async function runConversation({ scenario, condition, call, single = false, onTurn = () => {} }) {
  const messages = single ? [scenario.single] : scenario.turns.map((t) => t.user);
  const promptCondition = single ? 'A' : condition; // one message: there is no history and no draft yet
  const history = [];
  const turns = [];
  let draft = EMPTY_DRAFT;
  let current = null;
  for (const [i, message] of messages.entries()) {
    const user = userContent({ condition: promptCondition, history, draft, current, message });
    const { parsed, ...meta } = await call({ system: SYSTEM_PROMPT, user, schema: OUTPUT_SCHEMA });
    const errors = validate(parsed);
    const out = errors.length ? null : parsed;
    if (out) {
      if (out.proposal) current = out.proposal;
      draft = out.draft; // stored as written: no merging, no correction
    }
    const turn = { i, message, user, parsed, errors, reply: out?.reply ?? null, proposal: out?.proposal ?? null, current, draft: out?.draft ?? null, ...meta };
    turns.push(turn);
    onTurn(turn);
    history.push({ role: 'user', text: message }, { role: 'assistant', text: out?.reply ?? '(keine gültige Antwort)', proposal: out?.proposal ?? null });
  }
  return turns;
}
