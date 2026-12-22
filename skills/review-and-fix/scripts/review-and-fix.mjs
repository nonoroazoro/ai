#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, unlinkSync, writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { decide, recordReview, resolve, verify } from './decision.mjs';
import { root, resolveBase, snapshot } from './repository.mjs';
import { recordSubagentReports, resolveSkill, review, subagentPrompt } from './reviewer.mjs';
import { detectHost, isSubagent, selectReviewers } from './selection.mjs';

const help = `node review-and-fix.mjs plan|start [--host codex|agy|claude|other] [--skill DIR|SKILL.md] [--base REF] [--focus TEXT]
                           --scope "Authorized behavior and exclusions" [--snapshot HASH] (start)
                           [-r REVIEWER[:MODEL] -r REVIEWER[:MODEL]] [--max-rounds 5] [--timeout 900]
node review-and-fix.mjs next RUN ATTEMPT [--snapshot HASH]
node review-and-fix.mjs submit RUN ATTEMPT   # JSON report object or [report1, report2] array
node review-and-fix.mjs status RUN
node review-and-fix.mjs decide RUN ATTEMPT   # accept, dismiss, preserve, defer, repeat or ask by ID
node review-and-fix.mjs resolve RUN ATTEMPT  # userReply with outcomes for questions and proposed fixes, or blocked
node review-and-fix.mjs checkpoint RUN ATTEMPT  # capture the repaired tree before running checks
node review-and-fix.mjs verify RUN ATTEMPT   # verified, checks, scopeCheck and fixed by accepted ID
node review-and-fix.mjs retry RUN [--snapshot HASH]

Run in the target Git repository. Install code-review beside review-and-fix or use --skill.
Use the returned attempt ID for ATTEMPT. A retry replaces it within the same round.
Plan discovers codex, agy and claude without launching them, preferring subagent plus one
different installed CLI (or two subagents when none is available). Choose two reviewers
with -r (subagent, codex, agy, claude, optional :MODEL, or exec:/absolute/path), or name
one twice via a single -r option. Timeout is in seconds.`;

process.umask(0o077);
// Keep discovery and execution consistent after changing into an untrusted checkout.
process.env.PATH = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute).join(delimiter);
const runFormat = 5;
const commands = {
  awaiting_subagent: 'submit',
  awaiting_decision: 'decide',
  awaiting_user: 'resolve',
  awaiting_fix: 'checkpoint',
  awaiting_verification: 'verify',
  round_complete: 'next',
  failed: 'retry'
};
const stateDir = join(_home('XDG_STATE_HOME', '.local/state'), 'review-and-fix');
const configFile = join(_home('XDG_CONFIG_HOME', '.config'), 'review-and-fix/config.json');

try {
  await _main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

async function _main([command, ...args]) {
  if (!command || ['-h', '--help', 'help'].includes(command)) return console.log(help);
  const cwd = process.cwd();
  process.chdir(root());
  const config = ['start', 'plan', 'retry', 'next'].includes(command) ? _config() : {};
  let run, expected;
  if (command === 'plan' || command === 'start') {
    const { snapshot: planned, ...plan } = _plan(args, config, cwd);
    if (command === 'plan') {
      const { empty, digest } = await snapshot(plan.base);
      const output = {
        ...plan,
        snapshot: digest,
        hasChanges: !empty,
        ...(plan.reviewers.some(isSubagent) ? { subagentPrompt: subagentPrompt(plan) } : {})
      };
      return console.log(JSON.stringify(output, null, 2));
    }
    if (!plan.scope) throw new Error('Pass --scope with the original task and its boundaries before starting');
    if (plan.reviewers.length !== 2) throw new Error('Expected two reviewers');
    expected = planned;
    run = { ...plan, id: randomBytes(8).toString('hex'), format: runFormat, version: 0, round: 1, history: [] };
  } else {
    if (command === 'next' || command === 'retry') {
      const parsed = parseArgs({ args, allowPositionals: true, options: { snapshot: { type: 'string' } } });
      args = parsed.positionals;
      expected = parsed.values.snapshot;
    }
    const needsAttempt = ['submit', 'decide', 'resolve', 'checkpoint', 'verify', 'next'].includes(command);
    if ((!needsAttempt && !['retry', 'status'].includes(command)) || args.length !== (needsAttempt ? 2 : 1)) {
      throw new Error(help);
    }
    run = _load(args[0]);
    if (command === 'status') return _show(run);
    if (command !== 'retry') {
      if (commands[run.status] !== command || args[1] !== run.attempt) {
        throw new Error('Stale attempt or wrong state. Check status ' + run.id);
      }
      if (command !== 'next') {
        await _advance(run, command);
        _save(run);
        return _show(run);
      }
      run.round++;
    }
  }
  await _collect(run, config.agyProxy, command === 'retry', expected ?? run.digest);
  _show(run);
}

function _home(key, fallback) {
  const dir = process.env[key];
  return dir && isAbsolute(dir) ? dir : join(homedir(), fallback);
}

function _config() {
  if (!existsSync(configFile)) return {};
  let config;
  try {
    config = JSON.parse(readFileSync(configFile, 'utf8'));
  } catch {
    throw new Error('Cannot read JSON settings from ' + configFile);
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)
    || (config.agyProxy !== undefined && typeof config.agyProxy !== 'string')) {
    throw new Error('Invalid settings in ' + configFile);
  }
  return config;
}

function _plan(args, config, cwd) {
  const { values } = parseArgs({ args, options: {
    reviewer: { type: 'string', multiple: true, short: 'r' },
    host: { type: 'string' },
    skill: { type: 'string' },
    base: { type: 'string' },
    scope: { type: 'string' },
    snapshot: { type: 'string' },
    focus: { type: 'string' },
    'max-rounds': { type: 'string', default: '5' },
    timeout: { type: 'string', default: '900' }
  } });
  return {
    ...selectReviewers(values.reviewer, config.reviewers, detectHost(values.host)),
    root: process.cwd(),
    base: resolveBase(values.base),
    snapshot: values.snapshot,
    skill: resolveSkill(values.skill, cwd),
    // Scope guides the original agent. Only focus is sent to fresh reviewers.
    scope: values.scope?.trim(),
    focus: values.focus,
    maxRounds: _number(values['max-rounds'], 100),
    timeout: _number(values.timeout, 86400)
  };
}

async function _advance(run, command) {
  if (command === 'checkpoint') {
    run.checkpoint = (await snapshot(run.base)).digest;
    run.status = 'awaiting_verification';
    return;
  }
  if (process.stdin.isTTY) throw new Error('Pipe JSON on stdin');
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const { digest } = await snapshot(run.base);
  if (command === 'verify') return verify(run, input, digest);
  if (command === 'submit') {
    if (digest !== run.digest) throw new Error('Worktree changed during review. Review again with retry ' + run.id);
    return _submit(run, input);
  }
  // A concurrent edit must not erase a pending question or transfer consent
  // from the reviewed revision to a different change.
  if (command === 'resolve') {
    resolve(run, input);
    if (digest !== run.digest) {
      run.status = 'blocked';
      run.stopReason = 'The worktree changed while awaiting the user. Review the new diff before applying any fixes.';
    }
    return;
  }
  if (digest !== run.digest) throw new Error('Worktree changed before approval. Review again with retry ' + run.id);
  decide(run, input);
}

async function _collect(run, proxy, retry, expected) {
  if (stateDir === run.root || stateDir.startsWith(run.root + '/')) {
    throw new Error('Set XDG_STATE_HOME outside the reviewed repository');
  }
  const before = await snapshot(run.base);
  if (retry) {
    const interrupted = run.status === 'reviewing' && !_alive(run.pid);
    const stale = !run.checkpoint && ['awaiting_decision', 'awaiting_verification'].includes(run.status)
      && before.digest !== run.digest;
    if (!['failed', 'awaiting_subagent'].includes(run.status) && !interrupted && !stale) {
      throw new Error('Can only retry a failed, interrupted, awaiting_subagent or stale review');
    }
    if (stale && run.decision?.userReply) recordReview(run);
  }
  if (expected !== undefined && before.digest !== expected) {
    throw new Error('Worktree changed. Inspect the new diff and untracked files before sharing. ' +
      'Only if authorized, repeat this command with --snapshot ' + before.digest);
  }
  if (before.empty && run.round === 1) throw new Error('No changes. Specify --base for committed work.');
  // The saved version distinguishes retries even if both reports reuse the same item numbers.
  run.checkpoint = null;
  run.attempt = retry ? run.round + 'r' + run.version : String(run.round);
  const externalIndices = [];
  const subagentNumbers = [];
  run.reviewers.forEach((spec, i) => {
    if (isSubagent(spec)) subagentNumbers.push(i + 1);
    else externalIndices.push(i);
  });
  const dir = join(stateDir, run.id);
  mkdirSync(dir, { recursive: true });
  Object.assign(run, {
    pid: process.pid,
    status: 'reviewing',
    decision: null,
    reports: [],
    errors: [],
    digest: before.digest,
    attemptDir: null,
    pendingSubagents: subagentNumbers
  });
  _save(run);
  console.error('Run ' + run.id + ' | round ' + run.round + '/' + run.maxRounds + ' | ' + run.reviewers.join(', '));
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once('SIGINT', cancel);
  process.once('SIGTERM', cancel);
  try {
    resolveSkill(run.skill, run.root);
    const attemptPath = mkdtempSync(join(dir, 'round-' + run.round + '-'));
    run.attemptDir = basename(attemptPath);
    if (externalIndices.length) {
      const results = await Promise.allSettled(externalIndices.map(i =>
        review(run, i, attemptPath, proxy, controller.signal)));
      results.forEach((result, offset) => {
        const i = externalIndices[offset];
        if (result.status === 'fulfilled') run.reports.push(result.value);
        else run.errors.push(run.reviewers[i] + ': ' + result.reason.message);
      });
    }
    if (externalIndices.length && (await snapshot(run.base)).digest !== run.digest) throw new Error('Worktree changed during review');
    controller.signal.throwIfAborted();
  } catch (error) {
    run.errors.push(error.message);
  } finally {
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
  }
  run.status = run.errors.length ? 'failed' : run.pendingSubagents.length ? 'awaiting_subagent' : 'awaiting_decision';
  _save(run);
  if (run.errors.length) process.exitCode = 1;
}

function _submit(run, input) {
  if (!run.attemptDir || run.attemptDir === '.' || run.attemptDir === '..' || /[/\\]/.test(run.attemptDir)) {
    throw new Error('Missing or invalid attempt directory for ' + run.id);
  }
  run.reports = recordSubagentReports(run, join(stateDir, run.id, run.attemptDir), input);
  run.pendingSubagents = [];
  run.status = 'awaiting_decision';
}

function _show(run) {
  const result = {
    run: run.id,
    round: run.round,
    attempt: run.attempt,
    status: run.status,
    host: run.host,
    scope: run.scope,
    reviewers: run.reviewers,
    skill: run.skill,
    base: run.base,
    directory: join(stateDir, run.id),
    paths: run.status === 'awaiting_subagent' ? [] : run.reports.map(report => report.path),
    errors: run.errors,
    history: run.history
  };
  if (run.status === 'reviewing' && !_alive(run.pid)) {
    result.status = 'interrupted';
    result.next = ['retry', run.id];
  }
  const hasSubagent = run.reviewers.some(isSubagent);
  if (run.status === 'awaiting_subagent') {
    result.pendingSubagents = run.pendingSubagents;
    result.subagentPrompt = subagentPrompt(run);
    result.instruction = run.pendingSubagents.length === 1
      ? 'Pipe the fresh subagent JSON report object to submit. Do not include parent context or modify findings.'
      : 'Pipe a JSON array of both fresh subagent reports ([report1, report2]) to submit. Do not include parent context or modify findings.';
  }
  if (run.status === 'round_complete') {
    if (hasSubagent) {
      result.subagentPrompt = subagentPrompt(run);
      result.instruction = 'Give a brief round recap, then launch fresh read-only subagent review(s) in parallel with next.';
    } else {
      result.instruction = 'Give a brief round recap, then continue immediately.';
    }
  }
  if ((result.status === 'failed' || result.status === 'interrupted') && hasSubagent) {
    result.subagentPrompt = subagentPrompt(run);
  }
  if (run.stopReason) result.stopReason = run.stopReason;
  if (run.status === 'awaiting_decision') {
    result.reports = run.reports;
    result.instruction = 'Verify each claim and its proposed repair separately. Compare failure paths with history. Ask about doubts and serious dependencies.';
  }
  if (run.status === 'awaiting_user') {
    result.questions = run.decision.ask;
    result.proposedFixes = run.decision.accept;
    result.afterUserReply = ['resolve', run.id, run.attempt];
    result.instruction = 'Pause all edits. Wait for the user. Resolve every question and proposed fix, including any withdrawals.';
  }
  if (['awaiting_fix', 'awaiting_verification', 'blocked'].includes(run.status)) {
    result.decision = run.decision;
  }
  if (run.status === 'awaiting_fix') {
    result.instruction = 'Fix only decision.accept. Pause before expanding scope. Run checkpoint after edits and before checks.';
  }
  if (run.status === 'awaiting_verification') result.instruction = 'Verify the original outcome and preserved behavior without editing any files.';
  if (run.status === 'limit') {
    result.instruction = 'Round limit reached without convergence. Report completed rounds, unreviewed final edits, and remaining risk. Never claim convergence.';
  }
  if (commands[run.status] && run.status !== 'awaiting_user') {
    result.next = [commands[run.status], run.id];
    if (run.status !== 'failed') result.next.push(run.attempt);
  }
  console.log(JSON.stringify(result, null, 2));
}

// Publish a complete revision exclusively. Concurrent decisions cannot both advance.
function _save(run) {
  const dir = join(stateDir, run.id);
  const tmp = join(dir, '.tmp-' + process.pid);
  run.version++;
  writeFileSync(tmp, JSON.stringify(run, null, 2));
  try {
    linkSync(tmp, join(dir, run.version + '.json'));
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Run already advanced. Check status ' + run.id);
    throw error;
  } finally {
    unlinkSync(tmp);
  }
}

function _load(id) {
  if (!/^[0-9a-f]{16}$/.test(id)) throw new Error('Invalid run ID');
  const dir = join(stateDir, id);
  if (!existsSync(dir)) throw new Error('Unknown run: ' + id);
  const versions = readdirSync(dir).filter(name => /^\d+\.json$/.test(name)).map(Number.parseFloat);
  const run = JSON.parse(readFileSync(join(dir, Math.max(...versions) + '.json'), 'utf8'));
  if (run.id !== id || run.root !== process.cwd()) throw new Error('Wrong repository for ' + id);
  if (run.format !== runFormat) {
    throw new Error('Incompatible run format. Inspect prior reports in ' + dir + ' before starting a new run.');
  }
  return run;
}

function _number(value, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error('Expected integer between 1 and ' + max);
  return n;
}

function _alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}
