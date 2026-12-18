// The only place that talks to a model from Node. Both CLIs bring their own harness; what it
// injects is documented in docs/spec.md ("Harness"). The codex part follows memory-lab's
// src/engine/call-model.mjs (github.com/rubenvitt/memory-lab).
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export class RateLimitError extends Error {}
export class ModelError extends Error {}

const RATE_LIMIT = /rate.?limit|usage.?limit|spend.?cap|too many requests|\b429\b|quota|overloaded|403 Forbidden/i;

function run(cmd, args, { input, cwd, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.stdin.on('error', () => {}); // a dying child must surface as exit code, not EPIPE
    child.stdin.end(input);
    child.on('error', reject);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr, timedOut }); });
  });
}

const fail = (detail) => (RATE_LIMIT.test(detail) ? new RateLimitError(detail) : new ModelError(detail));

// claude -p: own system prompt, no tools, no settings, no MCP, no session files.
// Structured output comes back in `structured_output`; cost is the CLI's list-price figure.
export function claudeArgs({ model, system, schema, effort }) {
  return ['-p', '--model', model, '--effort', effort, '--tools', '', '--strict-mcp-config', '--setting-sources', '',
    '--no-session-persistence', '--system-prompt', system, '--json-schema', JSON.stringify(schema), '--output-format', 'json'];
}

export function interpretClaude({ code, stdout, stderr, timedOut }) {
  if (timedOut) throw new ModelError('timeout');
  let d;
  try { d = JSON.parse(stdout); } catch { throw fail(`claude exit ${code}: ${stdout.slice(0, 500)} ${stderr.slice(0, 1500)}`); }
  if (d.is_error || d.subtype !== 'success' || !d.structured_output) throw fail(`claude: ${JSON.stringify({ subtype: d.subtype, api_error_status: d.api_error_status, result: String(d.result).slice(0, 800) })}`);
  return {
    parsed: d.structured_output,
    raw: d.result,
    model_reported: Object.keys(d.modelUsage ?? {}),
    usage: d.usage ? { input_tokens: d.usage.input_tokens, cache_creation_input_tokens: d.usage.cache_creation_input_tokens, cache_read_input_tokens: d.usage.cache_read_input_tokens, output_tokens: d.usage.output_tokens } : null,
    cost_usd: d.total_cost_usd ?? null,
    num_turns: d.num_turns,
    stop_reason: d.stop_reason,
    tainted: (d.permission_denials?.length ?? 0) > 0,
  };
}

export async function callClaude({ model, system, user, schema, effort = 'low', timeoutMs = 180_000 }) {
  const cwd = await mkdtemp(join(tmpdir(), 'mtl-'));
  try {
    const started = Date.now();
    const res = await run('claude', claudeArgs({ model, system, schema, effort }), { input: user, cwd, timeoutMs });
    return { ...interpretClaude(res), duration_ms: Date.now() - started };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

// codex exec: our system prompt replaces codex's base instructions; tool features are switched off
// where codex allows it. Tool-related items in the answer mark the record as tainted.
const CODEX_OFF = ['apps', 'browser_use', 'browser_use_external', 'in_app_browser', 'shell_tool', 'image_generation', 'multi_agent',
  'goals', 'memories', 'plugins', 'computer_use', 'view_image', 'unified_exec', 'hooks', 'sleep_tool', 'tool_suggest',
  'model_catalog_in_context', 'skill_mcp_dependency_install', 'chronicle'];
const CLEAN_ITEMS = new Set(['agent_message', 'reasoning']);

export function codexArgs({ model, effort, instructionsFile, schemaFile }) {
  return ['exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--ignore-rules', '-s', 'read-only', '-m', model,
    '-c', `model_reasoning_effort="${effort}"`, '-c', 'approval_policy="never"', '-c', 'web_search="disabled"',
    '-c', `model_instructions_file="${instructionsFile}"`, ...CODEX_OFF.flatMap((f) => ['--disable', f]),
    '--json', '--output-schema', schemaFile, '-'];
}

export function interpretCodex({ code, stdout, stderr, timedOut }) {
  if (timedOut) throw new ModelError('timeout');
  const events = stdout.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  const messages = events.filter((e) => e.type === 'item.completed' && e.item?.type === 'agent_message');
  if (code !== 0 || events.some((e) => e.type === 'turn.failed') || !messages.length) {
    const detail = [...events.filter((e) => e.type === 'error' || e.type === 'turn.failed').map((e) => JSON.stringify(e)), stderr].join('\n').slice(0, 2000);
    throw fail(`codex exit ${code}: ${detail}`);
  }
  const text = messages.at(-1).item.text;
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new ModelError(`no valid JSON: ${text.slice(0, 500)}`); }
  const items = events.filter((e) => e.type === 'item.completed').map((e) => e.item?.type);
  return {
    parsed,
    raw: text,
    usage: events.find((e) => e.type === 'turn.completed')?.usage ?? null,
    cost_usd: null,
    items,
    // `error` items are codex warnings (e.g. a disabled feature), not tool use
    tainted: items.some((t) => !CLEAN_ITEMS.has(t) && t !== 'error'),
  };
}

export async function callCodex({ model, system, user, schema, effort = 'low', timeoutMs = 180_000 }) {
  const cwd = await mkdtemp(join(tmpdir(), 'mtl-'));
  try {
    const instructionsFile = join(cwd, 'instructions.md');
    const schemaFile = join(cwd, 'schema.json');
    await writeFile(instructionsFile, system);
    await writeFile(schemaFile, JSON.stringify(schema));
    const started = Date.now();
    const res = await run('codex', codexArgs({ model, effort, instructionsFile, schemaFile }), { input: user, cwd, timeoutMs });
    return { ...interpretCodex(res), duration_ms: Date.now() - started };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

// The gateway provider is `claude -p` too. Base URL and token come from the environment
// of the runner process (ANTHROPIC_BASE_URL, ANTHROPIC_AUTH_TOKEN), never from this repo. Separate
// name only so that it gets its own concurrency in params.json.
export const PROVIDERS = { claude: callClaude, 'claude-gateway': callClaude, codex: callCodex };
