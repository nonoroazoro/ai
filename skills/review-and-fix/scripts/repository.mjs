import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, readlinkSync } from 'node:fs';

const diffArgs = ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--ignore-submodules=none'];

export function root() {
  return _git('rev-parse', '--show-toplevel').toString().trimEnd();
}

export function resolveBase(ref) {
  if (!ref && !_git('rev-parse', '--revs-only', 'HEAD').length) return null;
  return _git('rev-parse', '--verify', '--end-of-options', (ref ?? 'HEAD') + '^{commit}').toString().trim();
}

/**
 * Compare the actual worktree to a pinned base. Git diff omits untracked files.
 */
export async function snapshot(base) {
  const hash = createHash('sha256');
  const args = [...diffArgs, '--binary'];
  const diff = _git(...args, ...(base ? [base] : []), '--');
  const staged = base ? Buffer.alloc(0) : _git(...args, '--cached', '--');
  hash.update(diff).update(staged);
  const names = _untrackedFiles();
  for (const name of names) {
    const stat = lstatSync(name);
    hash.update(JSON.stringify([name, stat.mode, stat.size]));
    if (stat.isSymbolicLink()) hash.update(readlinkSync(name, 'buffer'));
    else if (stat.isFile()) {
      for await (const chunk of createReadStream(name)) hash.update(chunk);
    } else throw new Error('Unsupported untracked entry: ' + name);
  }
  return { digest: hash.digest('hex'), empty: !diff.length && !staged.length && !names.length };
}

/**
 * Print mode can deny shell commands even in a successful agy session.
 * Supply a patch and untracked paths so built-in file reads suffice.
 */
export function brief(base) {
  return [
    'Untracked files to read in the project root: ' + JSON.stringify(_untrackedFiles()),
    'Tracked changes:',
    ...(base ? [_git(...diffArgs, base, '--')] : [_git(...diffArgs, '--cached', '--'), _git(...diffArgs, '--')])
  ].join('\n');
}

/**
 * The parent diff collapses all local submodule edits into the same dirty
 * marker. Porcelain v2 distinguishes changed commits (C) from local work (M/U).
 */
function _untrackedFiles() {
  const status = _git('status', '--porcelain=v2', '-z', '--no-renames', '--untracked-files=all', '--ignore-submodules=none');
  const names = [];
  for (const entry of status.toString().split('\0')) {
    if (entry.startsWith('? ')) names.push(entry.slice(2));
    if (/^[1u] .. S.(M.|.U) /.test(entry)) {
      throw new Error('Review local submodule changes inside the submodule first. The parent diff cannot verify them.');
    }
  }
  return names;
}

function _git(...args) {
  return execFileSync('git', ['--no-optional-locks', ...args], { maxBuffer: 128 * 1024 * 1024 });
}
