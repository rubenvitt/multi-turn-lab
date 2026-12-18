// Runner for the recorded measurement.
//   node src/run.mjs freeze            write prompts/v1/system.txt and output-schema.json
//   node src/run.mjs plan [--set main] calls the plan would make, against the budget
//   node src/run.mjs run  [--set main] [--models a,b] [--reps n]   resumable
//   node src/run.mjs smoke             technical test on the toy scenario, data/raw/smoke/
//   node src/run.mjs freeze-state      freeze conditions D/E (site/core/provenance.mjs), prompts/v1/freeze-provenance.json
//   node src/run.mjs smoke --set provenance   toy scenario in D/E, data/raw/smoke-provenance/
// Every conversation lands in data/raw/<set>/<model>/<scenario>/<condition>/rNN.json as soon as it ends.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../site/core/scenarios.mjs';
import { SYSTEM_PROMPT, OUTPUT_SCHEMA, PROMPT_VERSION } from '../site/core/prompts.mjs';
import { runConversation } from '../site/core/conversation.mjs';
import { runStateConversation, SYSTEM_PROMPT_STATE } from '../site/core/provenance.mjs';
import { PROVIDERS, RateLimitError } from './models.mjs';
import { TOY } from './toy-scenario.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROMPT_DIR = join(ROOT, 'prompts', PROMPT_VERSION);
export const PARAMS = JSON.parse(readFileSync(join(PROMPT_DIR, 'params.json'), 'utf8'));
export const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};

// Everything that decides what a run means: prompt, scenarios, transcript format, grader.
const CORE_FILES = ['calendar.mjs', 'scenarios.mjs', 'prompts.mjs', 'conversation.mjs', 'grade.mjs'];
export const coreSha = () => sha(CORE_FILES.map((f) => readFileSync(join(ROOT, 'site', 'core', f), 'utf8')).join('\n'));

// Conditions D/E live outside the v1 core and have their own freeze (tag prereg-v3).
const STATE_CONDITIONS = new Set(['D', 'E']);
export const stateSha = () => sha(readFileSync(join(ROOT, 'site', 'core', 'provenance.mjs'), 'utf8'));
const conditionsFor = (set) => PARAMS.conditions_by_set?.[set] ?? [...PARAMS.conditions, ...(PARAMS.single ? ['single'] : [])];

function checkFrozenState() {
  const file = join(PROMPT_DIR, 'freeze-provenance.json');
  const frozen = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (!frozen || frozen.provenance_sha !== stateSha() || frozen.system_state_sha !== sha(SYSTEM_PROMPT_STATE)) {
    throw new Error(`site/core/provenance.mjs differs from the frozen state in ${file}.`);
  }
}

function checkFrozen() {
  const file = join(PROMPT_DIR, 'freeze.json');
  const frozen = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (!frozen || frozen.core_sha !== coreSha() || frozen.system_sha !== sha(SYSTEM_PROMPT) || readFileSync(join(PROMPT_DIR, 'system.txt'), 'utf8') !== SYSTEM_PROMPT) {
    throw new Error(`site/core differs from the frozen state in ${file}. Freeze again only before measured runs, and document it.`);
  }
}

// Fixed-seed shuffle so the order of conditions within one repetition is not always A, B, C.
function shuffled(list, seed) {
  const out = [...list];
  let x = seed;
  for (let i = out.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) % 2147483648;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function jobs({ set, models, reps, scenarios, conditions = conditionsFor(set), dir = set }) {
  const out = [];
  for (let rep = 1; rep <= reps; rep++) {
    const block = [];
    for (const m of models) {
      if (rep > (m.reps ?? reps)) continue; // a model may have fewer planned reps (params.json)
      for (const sc of scenarios) {
        for (const condition of conditions) {
          const file = join(ROOT, 'data', 'raw', dir, m.key, sc.id, condition, `r${String(rep).padStart(2, '0')}.json`);
          block.push({ set, model: m, scenario: sc, condition, rep, file, calls: condition === 'single' ? 1 : sc.turns.length });
        }
      }
    }
    out.push(...shuffled(block, rep));
  }
  return out;
}

function writeAtomic(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(`${file}.tmp`, file);
}

function withRetry(m, log) {
  return async ({ system, user, schema }) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return { ...(await PROVIDERS[m.provider]({ model: m.model, system, user, schema, effort: m.effort })), attempt };
      } catch (e) {
        if (e instanceof RateLimitError || attempt >= 3) throw e;
        log({ retry: attempt, model: m.key, error: String(e.message).slice(0, 300) });
      }
    }
  };
}

// A conversation that fails for good after retries is stored as aborted and graded as failed,
// so the denominator stays fixed. Only a rate limit leaves no file (the run resumes later).
async function execute(job, log) {
  const started = new Date().toISOString();
  const turns = [];
  let error = null;
  try {
    if (STATE_CONDITIONS.has(job.condition)) await runStateConversation({ scenario: job.scenario, condition: job.condition, call: withRetry(job.model, log), onTurn: (t) => turns.push(t) });
    else await runConversation({ scenario: job.scenario, condition: job.condition === 'single' ? 'A' : job.condition, single: job.condition === 'single', call: withRetry(job.model, log), onTurn: (t) => turns.push(t) });
  } catch (e) {
    if (e instanceof RateLimitError) throw e;
    error = String(e.message).slice(0, 1000);
  }
  writeAtomic(job.file, {
    set: job.set, model_key: job.model.key, provider: job.model.provider, model: job.model.model, effort: job.model.effort,
    scenario: job.scenario.id, condition: job.condition, rep: job.rep, prompt_version: PROMPT_VERSION, system_sha: sha(SYSTEM_PROMPT), core_sha: coreSha(),
    ...(STATE_CONDITIONS.has(job.condition) ? { provenance_sha: stateSha(), system_state_sha: sha(SYSTEM_PROMPT_STATE) } : {}),
    started_at: started, finished_at: new Date().toISOString(), aborted: Boolean(error), error,
    cost_usd: turns.reduce((s, t) => s + (t.cost_usd ?? 0), 0),
    turns,
  });
  if (error) throw new Error(`aborted: ${error}`);
}

async function runJobs(list, { budget, dir }) {
  const logFile = join(ROOT, 'data', 'raw', dir, 'run-log.jsonl');
  mkdirSync(dirname(logFile), { recursive: true });
  const log = (o) => appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), ...o })}\n`);
  const todo = list.filter((j) => !existsSync(j.file));
  const planned = todo.reduce((s, j) => s + j.calls, 0);
  console.log(`${todo.length} conversations open (${list.length - todo.length} done), ${planned} calls, budget ${budget}`);
  if (planned > budget) throw new Error('plan exceeds budget');
  let stopped = null;
  let done = 0;
  const byProvider = Object.groupBy(todo, (j) => j.model.provider);
  await Promise.all(Object.entries(byProvider).map(async ([provider, queue]) => {
    const workers = Array.from({ length: PARAMS.concurrency[provider] ?? 4 }, async () => {
      while (queue.length && !stopped) {
        const job = queue.shift();
        try {
          await execute(job, log);
          done++;
          if (done % 10 === 0) console.log(`${done}/${todo.length}`);
        } catch (e) {
          log({ failed: job.file.replace(ROOT, ''), error: String(e.message).slice(0, 500) });
          if (e instanceof RateLimitError) stopped = `rate limit (${provider})`;
          else console.error(`failed ${job.file.replace(ROOT, '')}: ${String(e.message).slice(0, 200)}`);
        }
      }
    });
    await Promise.all(workers);
  }));
  log({ finished: done, of: todo.length, stopped });
  console.log(`done ${done}/${todo.length}${stopped ? `, stopped: ${stopped}` : ''}`);
  return stopped ? 3 : done < todo.length ? 2 : 0;
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === 'freeze') {
    writeFileSync(join(PROMPT_DIR, 'system.txt'), SYSTEM_PROMPT);
    writeFileSync(join(PROMPT_DIR, 'output-schema.json'), `${JSON.stringify(OUTPUT_SCHEMA, null, 2)}\n`);
    writeFileSync(join(PROMPT_DIR, 'freeze.json'), `${JSON.stringify({ frozen_at: new Date().toISOString(), system_sha: sha(SYSTEM_PROMPT), core_sha: coreSha(), files: CORE_FILES }, null, 2)}\n`);
    console.log(`frozen ${PROMPT_VERSION}, system ${sha(SYSTEM_PROMPT)}, core ${coreSha()}`);
    return 0;
  }
  if (cmd === 'freeze-state') {
    writeFileSync(join(PROMPT_DIR, 'system-state.txt'), SYSTEM_PROMPT_STATE);
    writeFileSync(join(PROMPT_DIR, 'freeze-provenance.json'), `${JSON.stringify({ frozen_at: new Date().toISOString(), provenance_sha: stateSha(), system_state_sha: sha(SYSTEM_PROMPT_STATE), core_sha: coreSha() }, null, 2)}\n`);
    console.log(`frozen D/E, provenance ${stateSha()}, system ${sha(SYSTEM_PROMPT_STATE)}`);
    return 0;
  }
  checkFrozen();
  const set = arg('set', cmd === 'smoke' ? 'smoke' : 'main');
  const dir = cmd === 'smoke' && set !== 'smoke' ? `smoke-${set}` : set;
  if (conditionsFor(set).some((c) => STATE_CONDITIONS.has(c))) checkFrozenState();
  const wanted = arg('models', null)?.split(',');
  // Extra sets (e.g. `small`) bring their own model list; everything else uses the main models.
  const models = (PARAMS.sets?.[set] ?? PARAMS.models).filter((m) => !wanted || wanted.includes(m.key));
  const scenarios = cmd === 'smoke' ? [TOY] : SCENARIOS;
  const reps = Number(arg('reps', cmd === 'smoke' ? 1 : PARAMS.reps));
  const list = jobs({ set, models, reps, scenarios, dir });
  if (cmd === 'plan') {
    const calls = list.reduce((s, j) => s + j.calls, 0);
    const open = list.filter((j) => !existsSync(j.file)).reduce((s, j) => s + j.calls, 0);
    console.log(`${list.length} conversations, ${calls} calls (${open} open), budget ${PARAMS.budget}`);
    for (const m of models) console.log(`  ${m.key}: ${list.filter((j) => j.model === m).reduce((s, j) => s + j.calls, 0)} calls`);
    return 0;
  }
  if (cmd === 'run' || cmd === 'smoke') return runJobs(list, { budget: PARAMS.budget, dir });
  console.error('usage: node src/run.mjs freeze|plan|run|smoke');
  return 1;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await main();
