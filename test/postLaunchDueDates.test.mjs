import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCommercialChecklistDueDates, calculateChecklistDueDate,
  formatChecklistDate, formatChecklistDueDate, isChecklistDueDatePending, isChecklistItemOverdue, sortChecklistItems,
} from '../src/lib/postLaunchChecklist.js';

const item = (description, overrides = {}) => ({
  id: description, description, functionName: 'Commercial/Market Access',
  status: 'Not Started', dueDate: '2000-01-01', ...overrides,
});
const relative = (offsetDays) => ({ type: 'Relative', offsetDays });
const launchDate = '2027-03-01';
const valueProposition = 'Deliver Value Proposition (Verbal Presentation)';
// Acceptance examples are test data, not a production rule catalog.
const rules = [
  ...[['Gold', 30], ['Silver', 60], ['Bronze', 180]].map(([tier, offsetDays]) => ({
    id: `value-${tier}`, checklistItem: valueProposition, tier, ...relative(offsetDays),
  })),
  ...['Gold', 'Silver', 'Bronze'].map((tier) => ({
    id: `exception-${tier}`, checklistItem: 'Confirm Exception Availability', tier,
    type: 'Fixed', fixedDate: '2027-02-15',
  })),
  { checklistItem: 'Ensure Seamless ATC Activation', tier: 'Gold', ...relative(30) },
  { checklistItem: 'Validate Confirmed EMR Order Set Inclusion', tier: 'Bronze', ...relative(120) },
  { checklistItem: 'Send National Broadcast Invitation to P1 / P2', tier: 'Bronze', ...relative(15) },
];
const apply = (items, options = {}) => applyCommercialChecklistDueDates(items, {
  rules, tier: 'Gold', mmCertificationDate: launchDate, ...options,
});

test('relative rules count L as day zero and use calendar days across month and DST boundaries', () => {
  for (const [offset, expected] of [
    [0, '2027-03-01'], [1, '2027-03-02'], [15, '2027-03-16'],
    [30, '2027-03-31'], [60, '2027-04-30'], [120, '2027-06-29'], [180, '2027-08-28'],
  ]) {
    assert.equal(calculateChecklistDueDate(relative(offset), launchDate), expected);
  }
  assert.equal(calculateChecklistDueDate(relative(1), '2028-02-28'), '2028-02-29');
  assert.equal(calculateChecklistDueDate(relative(2), '2028-02-28'), '2028-03-01');
  assert.equal(calculateChecklistDueDate(relative(1), '2027-12-31'), '2028-01-01');
});

test('fixed rules ignore missing, changed, or invalid certification dates', () => {
  const rule = { type: 'Fixed', fixedDate: '2027-02-15' };
  for (const date of [null, '', 'invalid', launchDate, '2027-04-01']) {
    assert.equal(calculateChecklistDueDate(rule, date), '2027-02-15');
  }
  assert.equal(calculateChecklistDueDate({ ...rule, fixedDate: '2027-02-30' }, launchDate), null);
  assert.equal(calculateChecklistDueDate({ ...rule, fixedDate: '2027-02-15T23:00:00Z' }, launchDate), null);
});

test('each checklist item links to its own tier rule and recalculates when the tier changes', () => {
  const original = item(valueProposition);
  for (const [tier, expected] of [['Gold', '2027-03-31'], ['Silver', '2027-04-30'], ['Bronze', '2027-08-28']]) {
    const [calculated] = apply([original], { tier });
    assert.equal(calculated.dueDate, expected);
    assert.equal(calculated.dueDateRule.id, `value-${tier}`);
  }
  assert.equal(original.dueDate, '2000-01-01', 'calculation does not mutate loaded records');
  assert.equal(apply([item('Ensure Seamless ATC Activation')])[0].dueDate, '2027-03-31');
  const bronze = apply([
    item('Validate Confirmed EMR Order Set Inclusion'), item('Send National Broadcast Invitation to P1 / P2'),
  ], { tier: 'Bronze' });
  assert.deepEqual(bronze.map(({ dueDate }) => dueDate), ['2027-06-29', '2027-03-16']);
});

test('dates use each ATC certification date and recalculate after it is added or changed', () => {
  const items = [item(valueProposition), item('Confirm Exception Availability')];
  const missing = apply(items, { mmCertificationDate: null });
  assert.deepEqual(missing.map(({ dueDate }) => dueDate), [null, '2027-02-15']);
  const atcA = apply(missing, { mmCertificationDate: launchDate });
  const atcB = apply(missing, { mmCertificationDate: '2027-04-01' });
  assert.deepEqual(atcA.map(({ dueDate }) => dueDate), ['2027-03-31', '2027-02-15']);
  assert.deepEqual(atcB.map(({ dueDate }) => dueDate), ['2027-05-01', '2027-02-15']);
  assert.equal(formatChecklistDate(missing[0].dueDate, ''), '');
  assert.equal(formatChecklistDate(atcA[0].dueDate), '03-31-2027');
});

test('configuration changes take effect without changing calculator code', () => {
  const items = [item(valueProposition), item('Confirm Exception Availability')];
  const changedRules = rules.map((rule) => rule.type === 'Relative'
    ? { ...rule, offsetDays: 1 } : { ...rule, fixedDate: '2027-02-20' });
  assert.deepEqual(apply(items, { rules: changedRules }).map(({ dueDate }) => dueDate), ['2027-03-02', '2027-02-20']);
});

test('missing, ambiguous, or invalid rules never reuse stale dates or another tier', () => {
  for (const options of [
    { tier: null }, { tier: 'Unknown' }, { rules: [] },
    { rules: [...rules, rules[0]] },
    { mmCertificationDate: '2027-02-30' },
  ]) {
    assert.equal(apply([item(valueProposition)], options)[0].dueDate, null);
  }
  assert.equal(apply([item('Unconfigured checklist item')])[0].dueDate, null);
  for (const offset of [null, '', '30', -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(calculateChecklistDueDate(relative(offset), launchDate), null);
  }
  assert.equal(calculateChecklistDueDate({ type: 'Other' }, launchDate), null);
  assert.equal(calculateChecklistDueDate(null, launchDate), null);
  assert.throws(() => apply([item(valueProposition)], { rules: undefined }), /rules are required/);
});

test('medical checklist items retain their existing dates and are not commercially highlighted', () => {
  const medical = item(valueProposition, { functionName: 'Medical' });
  assert.equal(apply([medical])[0], medical);
  assert.equal(isChecklistItemOverdue(medical, '2027-03-01'), false);
});

test('only incomplete commercial items with a due date strictly before today are overdue', () => {
  const due = item(valueProposition, { dueDate: '2027-03-31' });
  assert.equal(isChecklistItemOverdue(due, '2027-03-30'), false);
  assert.equal(isChecklistItemOverdue(due, '2027-03-31'), false);
  assert.equal(isChecklistItemOverdue(due, '2027-04-01'), true);
  assert.equal(isChecklistItemOverdue({ ...due, status: 'Completed' }, '2027-04-01'), false);
  assert.equal(isChecklistItemOverdue({ ...due, status: 'Not Completed' }, '2027-04-01'), true);
  assert.equal(isChecklistItemOverdue({ ...due, dueDate: null }, '2027-04-01'), false);
  assert.equal(isChecklistItemOverdue({ ...due, dueDate: 'invalid' }, '2027-04-01'), false);
  assert.equal(isChecklistItemOverdue(due, 'invalid'), false);
});

test('pending certification presentation applies only to relative Commercial rules and never appears overdue', () => {
  const relativeItem = item(valueProposition);
  assert.equal(isChecklistDueDatePending(relativeItem, { mmCertificationDate: null, mmCertificationDateStatus: 'ready' }), true);
  assert.equal(isChecklistDueDatePending(relativeItem, { mmCertificationDate: '2027-01-04' }), false);
  assert.equal(isChecklistDueDatePending(relativeItem, { mmCertificationDateStatus: 'unavailable' }), false);
  assert.equal(isChecklistDueDatePending(item('Confirm Exception Availability')), false);
  assert.equal(isChecklistDueDatePending(item('Send “Ready to Go” Email following Site Authorization')), false);
  assert.equal(isChecklistDueDatePending(item('New item', { dueDateRule: { type: 'Relative' } })), true);
  assert.equal(isChecklistDueDatePending(item(valueProposition, { dueDateRule: { type: 'Fixed' } })), false);
  assert.equal(isChecklistDueDatePending(item(valueProposition, { functionName: 'Medical' })), false);
  const pending = { ...relativeItem, dueDatePendingCertification: true };
  assert.equal(formatChecklistDueDate(pending), 'Due date pending certification date');
  assert.equal(isChecklistItemOverdue(pending, '2027-04-01'), false);
  const fixed = item('Fixed', { dueDate: '2027-02-15' });
  assert.equal(formatChecklistDueDate(fixed), '02-15-2027');
  assert.equal(sortChecklistItems([pending, fixed], 'dueDate', 'asc')[0], fixed);
  assert.equal(sortChecklistItems([pending, fixed], 'dueDate', 'desc')[0], fixed);
});
