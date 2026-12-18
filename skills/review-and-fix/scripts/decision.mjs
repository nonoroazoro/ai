const outcomes = ['accept', 'dismiss', 'preserve', 'defer'];

/**
 * Record decisions before editing. A dependency risk can only be
 * disproved, referred to a settled risk or put to the user.
 */
export function decide(run, input) {
  _validateObject(input, [...outcomes, 'repeat', 'ask']);
  const risks = new Set(run.reports.flatMap(report => Object.keys(report.risks)));
  const pending = new Set([...risks, ...run.reports.flatMap(report => Object.keys(report.findings))]);
  const decision = { accept: {}, dismiss: {}, preserve: {}, defer: {}, repeat: {}, ask: {} };
  const question = run.attempt + '.question';
  if (Object.hasOwn(input.ask ?? {}, question)) pending.add(question);
  _record(input, pending, (action, id, reason) => {
    if (risks.has(id) && !['dismiss', 'repeat', 'ask'].includes(action)) {
      throw new Error('Ask before acting on a dependency risk: ' + id);
    }
    if (action === 'repeat') {
      const prior = _priorOutcome(run.history, reason);
      if (prior === 'accept') {
        decision.ask[id] = 'The failure fixed under ' + reason + ' recurred. Reassess the cause and agree on a repair.';
        return;
      }
      if (!prior || (risks.has(id) && !reason.includes('.risk'))) {
        throw new Error('Reference a prior decision for the same issue: ' + reason);
      }
    }
    decision[action][id] = reason;
  });
  run.decision = decision;
  if (Object.keys(decision.ask).length) run.status = 'awaiting_user';
  else _ready(run);
}

/**
 * The user can revise any decision before edits. Require an explicit outcome
 * for each proposed fix so an omitted withdrawal cannot silently authorize it.
 */
export function resolve(run, input) {
  _validateObject(input, ['userReply', 'blocked', ...outcomes]);
  const { userReply, blocked, ...answers } = input;
  if (!_text(userReply)) throw new Error('Record the explicit user decision in userReply');
  if (blocked !== undefined) {
    if (!_text(blocked) || Object.keys(answers).length) throw new Error('Give only userReply and a reason in blocked');
    run.status = 'blocked';
    run.stopReason = blocked;
  } else {
    const { ask, accept, ...unchanged } = run.decision;
    const required = new Set([...Object.keys(ask), ...Object.keys(accept)]);
    const decision = { ...structuredClone(unchanged), accept: {} };
    const optional = new Set(Object.values(unchanged).flatMap(Object.keys));
    _record(answers, required, (action, id, reason) => {
      for (const group of Object.values(decision)) delete group[id];
      decision[action][id] = reason;
    }, optional);
    run.decision = { ...decision, questions: ask };
    _ready(run);
  }
  run.decision.userReply = userReply;
}

/**
 * Bind verification to the tree captured before checks. Keep the original
 * review digest separate so repairs still require a fresh review.
 */
export function verify(run, input, digest) {
  const changed = digest !== run.digest;
  _validateObject(input, ['checks', 'scopeCheck', 'verified', 'fixed']);
  const { checks, scopeCheck, verified, fixed = {} } = input;
  if (!_text(checks) || !_text(scopeCheck) || typeof verified !== 'boolean') {
    throw new Error('Provide verified, checks and scopeCheck against the original request');
  }
  _validateObject(fixed);
  const pending = new Set(Object.keys(run.decision.accept));
  const repaired = pending.size > 0;
  for (const [id, description] of Object.entries(fixed)) {
    if (!pending.delete(id)) throw new Error('Fix was not accepted: ' + id);
    if (!_text(description)) throw new Error('Missing fix description for ' + id);
  }
  if (repaired && digest !== run.checkpoint) {
    run.status = 'blocked';
    run.stopReason = 'The worktree changed during verification. Inspect the changes before reviewing again.';
    return;
  }
  if (!verified) {
    run.status = 'blocked';
    run.stopReason = checks + ' ' + scopeCheck;
  } else if (pending.size) throw new Error('Missing fixes: ' + [...pending].join(', '));
  else if (!repaired) {
    if (changed) throw new Error('Worktree changed without accepted fixes. Review again with retry ' + run.id);
    run.status = 'converged';
  } else {
    if (!changed) throw new Error('No worktree change for accepted fixes');
    const previous = run.history.find(round => round.verification?.verified && round.digest === digest);
    if (previous) {
      run.status = 'blocked';
      run.stopReason = 'Returned to the worktree reviewed in round ' + previous.round +
        '. Explain the conflicting decisions and ask the user before further edits.';
    } else {
      run.status = run.round >= run.maxRounds ? 'limit' : 'round_complete';
    }
  }

  recordReview(run, input);
  run.digest = digest;
}

/**
 * Retain explicit user decisions when a changed worktree supersedes an
 * unverified review. Its evidence must be checked again on the new tree.
 */
export function recordReview(run, verification = null) {
  run.history.push({
    round: run.round,
    attempt: run.attempt,
    digest: run.digest,
    decision: run.decision,
    verification,
    paths: run.reports.map(report => report.path)
  });
}

function _ready(run) {
  run.status = Object.keys(run.decision.accept).length ? 'awaiting_fix' : 'awaiting_verification';
}

function _record(groups, pending, record, optional = new Set()) {
  for (const [action, entries] of Object.entries(groups)) {
    _validateObject(entries);
    for (const [id, reason] of Object.entries(entries)) {
      if (!pending.delete(id) && !optional.delete(id)) throw new Error('Unexpected or duplicate ID: ' + id);
      if (!_text(reason)) throw new Error('Missing reason for ' + id);
      record(action, id, reason);
    }
  }
  if (pending.size) throw new Error('Undecided: ' + [...pending].join(', '));
}

function _priorOutcome(history, id) {
  const round = history.find(entry => entry.attempt === id.split('.')[0]);
  return round && outcomes.find(action => Object.hasOwn(round.decision[action], id));
}

function _validateObject(value, keys) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a JSON object');
  }
  if (keys) {
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) throw new Error('Unexpected key: ' + key);
    }
  }
}

function _text(value) {
  return typeof value === 'string' && value.trim().length > 0;
}
