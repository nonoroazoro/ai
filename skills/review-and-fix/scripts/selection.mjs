import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';

const providers = ['codex', 'agy', 'claude'];
const hosts = ['codex', 'agy', 'claude', 'other'];

/**
 * Identify the active host agent so default CLI discovery picks a different
 * provider. Ignore CLAUDE_CODE_SSE_PORT because IDE extensions set it broadly.
 */
export function detectHost(explicit) {
  if (explicit !== undefined) {
    if (!hosts.includes(explicit)) throw new Error('Expected --host to be codex, agy, claude or other');
    return explicit;
  }
  if (process.env.CODEX_THREAD_ID || process.env.CODEX_SESSION_ID) return 'codex';
  if (process.env.ANTIGRAVITY_AGENT || process.env.ANTIGRAVITY_CONVERSATION_ID) return 'agy';
  if (process.env.CLAUDECODE) return 'claude';
  return null;
}

export function isSubagent(spec) {
  return spec === 'subagent' || spec.startsWith('subagent:');
}

/**
 * Check executable files only. Discovery must never launch an agent, contact
 * a provider or assume the user's credentials and quota are valid.
 */
export function selectReviewers(requested, preferred = [], host = detectHost()) {
  const available = providers.filter(name => _installed(name));
  const specs = requested ?? preferred;
  if (!Array.isArray(specs) || specs.length > 2) throw new Error('Choose one or two reviewers');
  for (const spec of specs) {
    if (typeof spec !== 'string' || !/^(?:(?:subagent|agy|codex|claude)(?::[a-zA-Z0-9._:/-]+)?|exec:\/[^\n\r\0]+)$/.test(spec)) {
      throw new Error('Expected subagent, codex, agy, claude, an optional :model, or exec:/absolute/path');
    }
  }

  let selected = specs.filter(spec => isSubagent(spec)
    ? true
    : spec.startsWith('exec:')
      ? _executable(spec.slice(5))
      : available.includes(spec.split(':')[0]));
  if (requested && selected.length !== specs.length) {
    throw new Error('Requested reviewer unavailable. Available CLIs: ' + (available.join(', ') || 'none'));
  }
  if (!requested) {
    const others = available.filter(name => name !== host && !selected.some(spec => spec.split(':')[0] === name));
    if (!selected.length) {
      selected = ['subagent', others[0] ?? 'subagent'];
    } else if (selected.length < specs.length) {
      selected = [...selected, ...others];
      while (selected.length < 2) selected.push('subagent');
      selected = selected.slice(0, 2);
    }
  }
  if (selected.length === 1) selected.push(selected[0]);
  return { host, available, reviewers: selected };
}

function _installed(name) {
  return (process.env.PATH ?? '').split(delimiter).some(dir => isAbsolute(dir) && _executable(join(dir, name)));
}

function _executable(path) {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}
