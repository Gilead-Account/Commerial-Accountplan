import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStoredPostLaunchKpi, calculatePostLaunchKpis, canViewCommercialPostLaunchKpis, formatPostLaunchKpi } from '../src/lib/postLaunchKpis.js';

const accountId = '001000000000001';
const otherAccountId = '001000000000002';
const hcpId = '001000000000011';
const otherHcpId = '001000000000012';
const now = '2027-04-05';
const hcp = (id = hcpId, changes = {}) => ({
  accountId, hcpId: id, isMmTarget: true, isCarTTreater: true, isDeleted: false, ...changes,
});
const interaction = (id = hcpId, changes = {}) => ({
  accountId, hcpId: id, date: '2027-04-04', isSubmitted: true, isCommercial: true,
  discussionTopics: ['MM'], hasTrifectaKeyMessage: false, mmIvaSummaryAccessed: false,
  productToolsUsed: [], ...changes,
});
const calculate = (changes = {}) => calculatePostLaunchKpis({
  accountId, hcps: [hcp()], interactions: [], now, includeDay60: false, ...changes,
});

test('requires explicit scope, normalized collections, a valid current date, and a boolean date policy when supplied', () => {
  assert.throws(() => calculatePostLaunchKpis(), /Account identifier/);
  for (const value of [null, '', '   ', 123]) assert.throws(() => calculate({ accountId: value }), /Account identifier/);
  for (const value of [null, 'false', 0]) assert.throws(() => calculate({ includeDay60: value }), /includeDay60/);
  for (const value of [undefined, null, {}]) assert.throws(() => calculate({ hcps: value }), /arrays/);
  assert.throws(() => calculate({ interactions: null }), /arrays/);
  for (const value of [null, 'not a date', '2027-02-30', new Date('invalid')]) {
    assert.throws(() => calculate({ now: value }), /current calendar date/);
  }
  assert.throws(() => calculate({ hcps: [hcp('')] }), /HCP has no valid identifier/);
});

test('both KPIs require submitted Commercial calls, with MM topics specific to Reach', () => {
  const qualifying = calculate({ interactions: [interaction()] });
  assert.deepEqual(qualifying, {
    reach: { reached: 1, total: 1, status: 'ready' },
    trifecta: { reached: 0, total: 1, status: 'ready' },
  });
  for (const changes of [
    { isSubmitted: false }, { isSubmitted: 'true' }, { isCommercial: false }, { isCommercial: 'true' },
    { discussionTopics: [] }, { discussionTopics: ['DLBCL'] }, { discussionTopics: ['MM follow-up'] },
    { discussionTopics: 'MM' },
  ]) assert.equal(calculate({ interactions: [interaction(hcpId, changes)] }).reach.reached, 0);
  assert.equal(calculate({ interactions: [interaction(hcpId, { discussionTopics: ['DLBCL', ' mm '] })] }).reach.reached, 1);
  const trifectaOnly = calculate({ interactions: [interaction(hcpId, {
    isSubmitted: false, discussionTopics: [], hasTrifectaKeyMessage: true,
  })] });
  assert.equal(trifectaOnly.reach.reached, 0);
  assert.equal(trifectaOnly.trifecta.reached, 0, 'Unsubmitted calls cannot count for either KPI');
  assert.equal(calculate({ interactions: [interaction(hcpId, {
    discussionTopics: [], hasTrifectaKeyMessage: true,
  })] }).trifecta.reached, 1, 'A submitted Commercial Trifecta call does not need the Reach-specific MM topic');
  assert.equal(calculate({ interactions: [interaction(hcpId, { isCommercial: false, hasTrifectaKeyMessage: true })] }).trifecta.reached, 0);
});

test('transcript: each of the three Trifecta methods independently qualifies an HCP in a separate Account Plan context', () => {
  const cases = [
    { account: '001000000000101', person: '001000000000111', tags: { hasTrifectaKeyMessage: true } },
    { account: '001000000000102', person: '001000000000112', tags: { mmIvaSummaryAccessed: true } },
    { account: '001000000000103', person: '001000000000113', tags: { productToolsUsed: ['Anito-cel Leave Behind (print)'] } },
  ];
  const hcps = cases.map(({ account, person }) => hcp(person, { accountId: account }));
  const interactions = cases.map(({ account, person, tags }) => interaction(person, { accountId: account, ...tags }));
  for (const { account } of cases) {
    const result = calculate({ accountId: account, hcps, interactions });
    assert.deepEqual(result.trifecta, { reached: 1, total: 1, status: 'ready' });
  }
});

test('transcript: two qualifying HCPs in one Account add to two, regardless of interaction method', () => {
  const result = calculate({
    hcps: [hcp(), hcp(otherHcpId)],
    interactions: [interaction(hcpId, { hasTrifectaKeyMessage: true }), interaction(otherHcpId, { mmIvaSummaryAccessed: true })],
  });
  assert.deepEqual(result.reach, { reached: 2, total: 2, status: 'ready' });
  assert.deepEqual(result.trifecta, { reached: 2, total: 2, status: 'ready' });
});

test('transcript: repeated calls and multiple Trifecta tags for the same HCP count only once', () => {
  const result = calculate({
    hcps: [hcp(), hcp(`${hcpId}AAA`)],
    interactions: [
      interaction(hcpId, { hasTrifectaKeyMessage: true }),
      interaction(`${hcpId}AAA`, { mmIvaSummaryAccessed: true }),
      interaction(hcpId, { productToolsUsed: ['Anito-cel Leave Behind (digital)'] }),
      interaction(hcpId, { hasTrifectaKeyMessage: true, mmIvaSummaryAccessed: true,
        productToolsUsed: ['Anito-cel IVA (digital only)', 'Anito-cel Leave Behind (print)'] }),
    ],
  });
  assert.deepEqual(result.reach, { reached: 1, total: 1, status: 'ready' });
  assert.deepEqual(result.trifecta, { reached: 1, total: 1, status: 'ready' });
});

test('only the exact designated materials or explicit boolean tags qualify as Trifecta', () => {
  for (const material of ['Anito-cel IVA (digital only)', 'Anito-cel Leave Behind (digital)', 'Anito-cel Leave Behind (print)']) {
    assert.equal(calculate({ interactions: [interaction(hcpId, { productToolsUsed: [material] })] }).trifecta.reached, 1);
  }
  for (const tags of [
    { hasTrifectaKeyMessage: 'true' }, { mmIvaSummaryAccessed: 1 },
    { productToolsUsed: ['Other Leave Behind'] }, { productToolsUsed: ['Anito-cel IVA'] },
    { productToolsUsed: ['Anito-cel Leave Behind (print) - draft'] },
    { productToolsUsed: 'Anito-cel Leave Behind (print)' },
  ]) assert.equal(calculate({ interactions: [interaction(hcpId, tags)] }).trifecta.reached, 0);
});

test('eligibility and counts stay inside the selected Account and deduplicate 15/18-character IDs', () => {
  const result = calculate({
    accountId: `${accountId}AAA`,
    hcps: [
      hcp(), hcp(`${hcpId}AAA`), hcp(otherHcpId),
      hcp('001000000000013', { isMmTarget: false }), hcp('001000000000014', { isCarTTreater: false }),
      hcp('001000000000015', { isDeleted: true }), hcp('001000000000016', { accountId: otherAccountId }),
      hcp('001000000000017', { isMmTarget: 'true' }), hcp('001000000000018', { isCarTTreater: 1 }),
      hcp('001000000000019', { isDeleted: undefined }),
    ],
    interactions: [
      interaction(`${hcpId}AAA`, { accountId: `${accountId}AAA`, hasTrifectaKeyMessage: true }),
      ...['001000000000013', '001000000000014', '001000000000015', '001000000000016', '001000000000017', '001000000000018', '001000000000019']
        .map((id) => interaction(id, { hasTrifectaKeyMessage: true })),
      interaction(otherHcpId, { accountId: otherAccountId, hasTrifectaKeyMessage: true }),
    ],
  });
  assert.deepEqual(result.reach, { reached: 1, total: 2, status: 'ready' });
  assert.deepEqual(result.trifecta, { reached: 1, total: 2, status: 'ready' });
  assert.deepEqual(calculate({ hcps: [], interactions: [] }), {
    reach: { reached: 0, total: 0, status: 'ready' }, trifecta: { reached: 0, total: 0, status: 'ready' },
  });
});

test('the launch minimum, today, future dates, and either explicit 60th-day policy apply to both KPIs', () => {
  const check = (date, expected, changes = {}) => {
    const result = calculate({ interactions: [interaction(hcpId, { date, hasTrifectaKeyMessage: true })], ...changes });
    assert.equal(result.reach.reached, expected, `${date}: Reach`);
    assert.equal(result.trifecta.reached, expected, `${date}: Trifecta`);
    assert.equal(result.reach.total, 1, 'the denominator is independent of dates');
  };
  check('2027-04-05', 1);
  check('2027-04-06', 0);
  check('2027-02-05', 1); // 59 calendar days old.
  check('2027-02-04', 0); // Exactly 60 days old, explicitly excluded.
  check('2027-02-04', 1, { includeDay60: true });
  check('2027-02-03', 0, { includeDay60: true });
  check('2027-01-03', 0, { now: '2027-01-05' });
  check('2027-01-04', 1, { now: '2027-01-05' });
  check('2027-01-04', 0, { now: '2027-01-03' });
  check('2026-11-28', 0, { now: '2026-11-28' });
  const defaultPolicy = calculatePostLaunchKpis({
    accountId, hcps: [hcp()], interactions: [interaction(hcpId, { date: '2027-02-04', hasTrifectaKeyMessage: true })], now,
  });
  assert.equal(defaultPolicy.reach.reached, 1, 'the user-confirmed default includes exactly 60 days');
  assert.equal(defaultPolicy.trifecta.reached, 1);
});

test('invalid dates for eligible scoped interactions fail explicitly, without unrelated-account data breaking the result', () => {
  for (const date of [null, '', '2027-02-30', '2027-04-04Tinvalid', new Date('invalid')]) {
    assert.throws(() => calculate({ interactions: [interaction(hcpId, { date })] }), /invalid calendar date/);
  }
  const result = calculate({ interactions: [interaction(hcpId, { accountId: otherAccountId, date: 'invalid' })] });
  assert.equal(result.reach.reached, 0);
});

test('CRM-enabled non-Medical profile names are not restricted to a Commercial allowlist', () => {
  for (const profile of [
    'Commercial Profile', 'Sales Representative', 'KPH-CTAM', 'Customer Engagement',
    'Account Manager', 'Account Director', 'Therapy Account', 'Market Access', 'KPH-Key Account Director',
    'KPH-CAD', 'KPH-RAD', 'KPH-KAD', 'KPH-NAD', 'KPH-CTAM Manager',
    'System Administrator', 'Regional Operations', 'Custom Org Profile', 'Support User',
  ]) assert.equal(canViewCommercialPostLaunchKpis(profile), true, profile);
  for (const profile of [
    null, undefined, '', '   ', 'Unknown', 'Unknown Profile', 'Medical Profile', 'MSL',
    'Science', 'Scientific Affairs', 'Scientist', 'HEOR', 'Commercial Medical', 'Sales / MSL', 'Market Access HEOR',
  ]) assert.equal(canViewCommercialPostLaunchKpis(profile), false, String(profile));
  assert.equal(canViewCommercialPostLaunchKpis('  market_access  '), true);
});

test('formats stored A/B counts and percentages without losing 18-digit precision', () => {
  const format = (reached, total) => formatPostLaunchKpi({ reached, total, status: 'ready' });
  assert.deepEqual(format(7, 20), { counts: '7 / 20', percentage: '35%' });
  assert.deepEqual(format(1, 3), { counts: '1 / 3', percentage: '33.3%' });
  assert.deepEqual(format(2, 3), { counts: '2 / 3', percentage: '66.7%' });
  assert.deepEqual(format(1, 16), { counts: '1 / 16', percentage: '6.3%' });
  assert.deepEqual(format(0, 0), { counts: '0 / 0', percentage: null });
  assert.deepEqual(format(0, 20), { counts: '0 / 20', percentage: '0%' });
  assert.deepEqual(format(null, 20), { counts: '0 / 20', percentage: '0%' });
  assert.deepEqual(format('', null), { counts: '0 / 0', percentage: null });
  assert.deepEqual(format(1, null), { counts: '1 / 0', percentage: null });
  assert.deepEqual(format(3, 2), { counts: '3 / 2', percentage: '150%' });
  assert.deepEqual(format(' 0001 ', '0002'), { counts: '1 / 2', percentage: '50%' });
  assert.deepEqual(format('123456789012345678', '246913578024691356'), {
    counts: '123456789012345678 / 246913578024691356', percentage: '50%',
  });
  assert.deepEqual(format('999999999999999999', '999999999999999999'), {
    counts: '999999999999999999 / 999999999999999999', percentage: '100%',
  });
  assert.equal(format(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER).percentage, '100%');
});

test('unready, negative, noninteger, unsafe, or malformed stored counts are unavailable', () => {
  for (const metric of [
    null, {}, { reached: 1, total: 2, status: 'pending' }, { reached: 1, total: 2, status: 'unavailable' },
  ]) assert.equal(formatPostLaunchKpi(metric), null);
  for (const [reached, total] of [
    [-1, 2], [1, -2], [1.5, 2], [1, Infinity], [NaN, 2], [Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER + 1],
    ['-1', '2'], ['1.0', '2'], ['1', '1e2'], ['1000000000000000000', '1000000000000000000'],
    [true, 2], [undefined, 2], [1n, 2n],
  ]) assert.equal(formatPostLaunchKpi({ reached, total, status: 'ready' }), null, `${String(reached)} / ${String(total)}`);
});

test('stored KPI pairs remain independent, distinguish blank values from failed reads, and retain 18 digits', () => {
  const field = (value) => ({ value, status: 'ready' });
  const reach = buildStoredPostLaunchKpi(field(12), field(20));
  const trifecta = buildStoredPostLaunchKpi(field(7), field(20));
  assert.equal(formatPostLaunchKpi(reach).counts, '12 / 20');
  assert.equal(formatPostLaunchKpi(trifecta).counts, '7 / 20');
  assert.equal(formatPostLaunchKpi(trifecta).percentage, '35%');
  assert.deepEqual(buildStoredPostLaunchKpi(field(null), field(20)), { reached: 0, total: 20, status: 'ready' });
  assert.deepEqual(buildStoredPostLaunchKpi(field(12), field(null)), { reached: 12, total: 0, status: 'ready' });
  assert.deepEqual(buildStoredPostLaunchKpi(field(null), field(null)), { reached: 0, total: 0, status: 'ready' });
  assert.equal(buildStoredPostLaunchKpi({ value: null, status: 'unavailable' }, field(20)).status, 'unavailable');
  assert.equal(buildStoredPostLaunchKpi(field(12), undefined).status, 'unavailable');
  assert.equal(formatPostLaunchKpi(buildStoredPostLaunchKpi(field('123456789012345678'), field('246913578024691356'))).counts,
    '123456789012345678 / 246913578024691356');
});

test('non-primary ATC affiliations contribute to the eligible denominator without requiring an interaction', () => {
  const result = calculate({ hcps: [hcp(hcpId, { primaryAccountId: otherAccountId })], interactions: [] });
  assert.deepEqual(result.reach, { reached: 0, total: 1, status: 'ready' });
  assert.deepEqual(result.trifecta, { reached: 0, total: 1, status: 'ready' });
});
