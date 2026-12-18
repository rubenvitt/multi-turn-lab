// Runner for the recorded measurement.
//   node src/run.mjs freeze            write prompts/v1/system.txt and output-schema.json
//   node src/run.mjs plan [--set main] calls the plan would make, against the budget
//   node src/run.mjs run  [--set main] [--models a,b] [--reps n]   resumable
//   node src/run.mjs smoke             technical test on the toy scenario, data/raw/smoke/
// Every conversation lands in data/raw/<set>/<model>/<scenario>/<condition>/rNN.json as soon as it ends.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../site/core/scenarios.mjs';
import { SYSTEM_PROMPT, OUTPUT_SCHEMA, PROMPT_VERSION } from '../site/core/prompts.mjs';
import { runConversation } from '../site/core/conversation.mjs';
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

function checkFrozen() {
  const sys = join(PROMPT_DIR, 'system.txt');
  const schema = join(PROMPT_DIR, 'output-schema.json');
  if (!existsSync(sys) || readFileSync(sys, 'utf8') !== SYSTEM_PROMPT || readFileSync(schema, 'utf8') !== `${JSON.stringify(OUTPUT_SCHEMA, null, 2)}\n`) {
    throw new Error(`prompt ${PROMPT_VERSION} differs from the frozen copy in ${PROMPT_DIR}. Run "freeze" only before the first measured run.`);
  }
}

export function jobs({ set, models, reps, scenarios }) {
  const out = [];
  for (let rep = 1; rep <= reps; rep++) {
    for (const m of models) {
      for (const sc of scenarios) {
        for (const condition of [...PARAMS.conditions, ...(PARAMS.single ? ['single'] : [])]) {
          const file = join(ROOT, 'data', 'raw', set, m.key, sc.id, condition, `r${String(rep).padStart(2, '0')}.json`);
          out.push({ set, model: m, scenario: sc, condition, rep, file, calls: condition === 'single' ? 1 : sc.turns.length });
        }
      }
    }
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

async function execute(job, log) {
  const started = new Date().toISOString();
  const turns = await runConversation({ scenario: job.scenario, condition: job.condition === 'single' ? 'A' : job.condition, single: job.condition === 'single', call: withRetry(job.model, log) });
  writeAtomic(job.file, {
    set: job.set, model_key: job.model.key, provider: job.model.provider, model: job.model.model, effort: job.model.effort,
    scenario: job.scenario.id, condition: job.condition, rep: job.rep, prompt_version: PROMPT_VERSION, system_sha: sha(SYSTEM_PROMPT),
    started_at: started, finished_at: new Date().toISOString(),
    cost_usd: turns.reduce((s, t) => s + (t.cost_usd ?? 0), 0),
    turns,
  });
}

async function runJobs(list, { budget, set }) {
  const logFile = join(ROOT, 'data', 'raw', set, 'run-log.jsonl');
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
    console.log(`frozen ${PROMPT_VERSION}, system ${sha(SYSTEM_PROMPT)}`);
    return 0;
  }
  checkFrozen();
  const set = arg('set', cmd === 'smoke' ? 'smoke' : 'main');
  const wanted = arg('models', null)?.split(',');
  const models = PARAMS.models.filter((m) => !wanted || wanted.includes(m.key));
  const scenarios = cmd === 'smoke' ? [TOY] : SCENARIOS;
  const reps = Number(arg('reps', cmd === 'smoke' ? 1 : PARAMS.reps));
  const list = jobs({ set, models, reps, scenarios });
  if (cmd === 'plan') {
    const calls = list.reduce((s, j) => s + j.calls, 0);
    const open = list.filter((j) => !existsSync(j.file)).reduce((s, j) => s + j.calls, 0);
    console.log(`${list.length} conversations, ${calls} calls (${open} open), budget ${PARAMS.budget}`);
    for (const m of models) console.log(`  ${m.key}: ${list.filter((j) => j.model === m).reduce((s, j) => s + j.calls, 0)} calls`);
    return 0;
  }
  if (cmd === 'run' || cmd === 'smoke') return runJobs(list, { budget: PARAMS.budget, set });
  console.error('usage: node src/run.mjs freeze|plan|run|smoke');
  return 1;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await main();
