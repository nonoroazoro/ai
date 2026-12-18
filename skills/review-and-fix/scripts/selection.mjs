import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';

const providers = ['codex', 'agy', 'claude'];

/**
 * Check executable files only. Discovery must never launch an agent, contact
 * a provider or assume the user's credentials and quota are valid.
 */
export function selectReviewers(requested, preferred = []) {
  const available = providers.filter(name => _installed(name));
  const specs = requested ?? preferred;
  if (!Array.isArray(specs) || specs.length > 2) throw new Error('Choose one or two reviewers');
  for (const spec of specs) {
    if (typeof spec !== 'string' || !/^(?:(?:agy|codex|claude)(?::[a-zA-Z0-9._:/-]+)?|exec:\/[^\n\r\0]+)$/.test(spec)) {
      throw new Error('Expected codex, agy, claude, an optional :model, or exec:/absolute/path');
    }
  }

  let selected = specs.filter(spec => spec.startsWith('exec:')
    ? _executable(spec.slice(5))
    : available.includes(spec.split(':')[0]));
  if (requested && selected.length !== specs.length) {
    throw new Error('Requested reviewer unavailable. Available CLIs: ' + available.join(', '));
  }
  if (!requested && (!selected.length || selected.length < specs.length)) {
    const others = available.filter(name => !selected.some(spec => spec.split(':')[0] === name));
    selected = [...selected, ...others].slice(0, 2);
  }
  if (selected.length === 1) selected.push(selected[0]);
  return { available, reviewers: selected };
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
