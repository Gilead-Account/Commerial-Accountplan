import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const accountId = '001000000000001';
const otherAccountId = '001000000000002';
const planId = 'a0X000000000001';
const otherPlanId = 'a0X000000000002';
const object = 'KPH_Post_Launch_Checklist_Item__c';
const relativeId = 'aPL000000000001';
const fixedId = 'aPL000000000002';
const dataModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const rules = () => ({ tier: 'Gold', rules: [
  { id: 'relative-rule', checklistItem: 'Relative checklist', tier: 'Gold', type: 'Relative', offsetDays: 30 },
  { id: 'fixed-rule', checklistItem: 'Fixed checklist', tier: 'Gold', type: 'Fixed', fixedDate: '2027-02-15' },
] });
const row = (id, description, overrides = {}) => ({
  Id: id, KPH_Account__c: accountId, KPH_Checklist_Function__c: 'Commercial/Market Access',
  KPH_Checklist_Item__c: description, KPH_Due_Date__c: '2000-01-01',
  KPH_Status__c: 'Completed', KPH_Comments__c: 'Retain my existing comments', ...overrides,
});
const rows = () => [row(relativeId, 'Relative checklist'), row(fixedId, 'Fixed checklist')];
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

const loadService = async (overrides = {}) => {
  const state = {
    selectedPlanId: planId,
    profile: 'Regional Operations',
    context: { planId, plan: { id: planId, accountId, approvalStatus: 'Draft' }, account: { id: accountId } },
    configuration: rules(),
    tier: 'Gold',
    certification: '2027-03-01',
    records: rows(), queries: [], writes: [],
    ...overrides,
  };
  const key = `dueDateWriteback${Math.random()}`;
  globalThis[key] = state;
  state.query = async (params) => {
    state.queries.push(structuredClone(params));
    await state.beforeQuery?.(params);
    if (state.runQuery) return state.runQuery(params);
    if (params.object === object) return structuredClone(state.records);
    if (params.object === 'Account') return [{ Id: accountId, MM_Certification_Date__c: state.certification,
      KPH_MM_ATC_Priority__c: state.tier,
      KPH_1st_MM_APH_Date__c: null, KPH_Account_KPI__c: 20, KPH_Interaction_KPI__c: 12,
      KPH_Trifecta_Call_KPI__c: 7, KPH_Trifecta_HCP_KPI__c: 20 }];
    throw new Error(`Unexpected query object: ${params.object}`);
  };
  state.update = async (targetObject, id, fields) => {
    state.writes.push({ object: targetObject, id, fields: structuredClone(fields) });
    const result = await state.onWrite?.(targetObject, id, fields) ?? { success: true };
    if (result.success !== false && result.data?.success !== false) {
      const record = state.records.find((candidate) => candidate.Id === id);
      if (record) Object.assign(record, structuredClone(fields));
    }
    return result;
  };
  const client = dataModule(`export const isOnline = () => false; export const ds = {
    runQuery: async params => ({ data: await globalThis['${key}'].query(params) }),
    updateRecord: ({ object, id, fields }) => globalThis['${key}'].update(object, id, fields),
  };`);
  const querySource = await readFile(new URL('../src/lib/dataservice/query.js', import.meta.url), 'utf8');
  const query = dataModule(querySource.replace("'@/lib/dataservice/client'", JSON.stringify(client)));
  const shared = dataModule(`
    export const requireCurrentAccountPlanId = async () => globalThis['${key}'].selectedPlanId;
    export const resolveShellContextForPlanId = async id => globalThis['${key}'].resolveContext
      ? globalThis['${key}'].resolveContext(id) : globalThis['${key}'].context;
    export const getCurrentUserProfileName = async () => globalThis['${key}'].profile;
  `);
  const catalog = dataModule(`export default globalThis['${key}'].configuration;`);
  const source = (await readFile(new URL('../src/lib/dataservice/accountPlan/postCallExecution.js', import.meta.url), 'utf8'))
    .replaceAll("'@/lib/dataservice/query'", JSON.stringify(query))
    .replaceAll("'@/lib/dataservice/accountPlan/shared'", JSON.stringify(shared))
    .replaceAll("'@/config/postLaunchDueDateRules.json'", JSON.stringify(catalog))
    .replaceAll('"@/config/postLaunchDueDateRules.json"', JSON.stringify(catalog))
    .replaceAll("'@/lib/postLaunchChecklist'", JSON.stringify(new URL('../src/lib/postLaunchChecklist.js', import.meta.url).href))
    .replaceAll("'@/lib/postLaunchKpis'", JSON.stringify(new URL('../src/lib/postLaunchKpis.js', import.meta.url).href))
    .replaceAll("'@/lib/approvalProfileAccess'", JSON.stringify(new URL('../src/lib/approvalProfileAccess.js', import.meta.url).href));
  const service = await import(dataModule(source));
  assert.equal(typeof service.saveCalculatedPostLaunchDueDates, 'function');
  return { service, state, save: () => service.saveCalculatedPostLaunchDueDates({ planId, accountId }) };
};

test('calculated due-date writes target only changed Commercial dates and preserve Status and Comments', async () => {
  const { save, state } = await loadService({ records: [...rows(),
    row('aPL000000000003', 'Relative checklist', { KPH_Checklist_Function__c: 'Medical' }),
    row('aPL000000000004', 'Relative checklist', { KPH_Account__c: otherAccountId }),
  ] });
  const result = await save();
  assert.deepEqual([...state.writes].sort((a, b) => a.id.localeCompare(b.id)), [
    { object, id: relativeId, fields: { KPH_Due_Date__c: '2027-03-31' } },
    { object, id: fixedId, fields: { KPH_Due_Date__c: '2027-02-15' } },
  ]);
  assert.deepEqual([...result.saved].sort((a, b) => a.id.localeCompare(b.id)), [
    { id: relativeId, accountId, dueDate: '2027-03-31' },
    { id: fixedId, accountId, dueDate: '2027-02-15' },
  ]);
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.notApplicable, []);
  assert.equal(result.tier, 'Gold');
  assert.deepEqual(result.milestones, { mmCertificationDate: '2027-03-01', mmCertificationDateStatus: 'ready' });
  assert.deepEqual([...result.datePatches].sort((a, b) => a.id.localeCompare(b.id)), [
    { id: relativeId, dueDate: '2027-03-31', dueDatePendingCertification: false, dueDateNotApplicable: false },
    { id: fixedId, dueDate: '2027-02-15', dueDatePendingCertification: false, dueDateNotApplicable: false },
  ]);
  for (const record of state.records) {
    assert.equal(record.KPH_Status__c, 'Completed');
    assert.equal(record.KPH_Comments__c, 'Retain my existing comments');
  }
  assert.equal(state.records[2].KPH_Due_Date__c, '2000-01-01');
  assert.equal(state.records[3].KPH_Due_Date__c, '2000-01-01');
});

test('loading or preloading the checklist never writes due dates', async () => {
  const fixture = await loadService();
  await fixture.service.loadPostCallExecution();
  assert.equal(fixture.state.writes.length, 0);
  assert.ok(fixture.state.records.every((record) => record.KPH_Due_Date__c === '2000-01-01'));
});

test('saved Silver dates survive reload despite a Gold sample configuration', async () => {
  const sampleConfiguration = rules();
  sampleConfiguration.rules.push(...rules().rules.map((rule) => ({
    ...rule, id: `silver-${rule.id}`, tier: 'Silver', ...(rule.type === 'Relative' ? { offsetDays: 60 } : {}),
  })));
  const fixture = await loadService({ configuration: sampleConfiguration, tier: 'Silver' });
  await fixture.save();
  const reloaded = await fixture.service.loadPostCallExecution();
  assert.equal(sampleConfiguration.tier, 'Gold');
  assert.equal(reloaded.checklistItems.find((item) => item.id === relativeId).dueDate, '2027-04-30');
  assert.equal(reloaded.checklistItems.find((item) => item.id === fixedId).dueDate, '2027-02-15');
  assert.equal(fixture.state.writes.length, 2);
});

test('reload reads a changed certification date while retaining CRM due dates until synchronization runs', async () => {
  const fixture = await loadService();
  await fixture.save();
  fixture.state.certification = '2027-04-01';
  const beforeSave = await fixture.service.loadPostCallExecution();
  assert.equal(beforeSave.milestones.mmCertificationDate, '2027-04-01');
  assert.equal(beforeSave.checklistItems.find((item) => item.id === relativeId).dueDate, '2027-03-31');
  assert.equal(fixture.state.records[0].KPH_Due_Date__c, '2027-03-31');
  assert.equal(fixture.state.writes.length, 2);
  await fixture.save();
  const afterSave = await fixture.service.loadPostCallExecution();
  assert.equal(afterSave.checklistItems.find((item) => item.id === relativeId).dueDate, '2027-05-01');
  assert.equal(fixture.state.writes.length, 3);
});

test('identical calendar dates are unchanged and repeated saves do not rewrite records', async () => {
  const { save, state } = await loadService({ records: [
    row(relativeId, 'Relative checklist', { KPH_Due_Date__c: '2027-03-31T08:00:00.000Z' }),
    row(fixedId, 'Fixed checklist', { KPH_Due_Date__c: '2027-02-15' }),
  ] });
  const result = await save();
  assert.deepEqual(state.writes, []);
  assert.deepEqual([...result.unchanged].sort(), [relativeId, fixedId].sort());
  await save();
  assert.equal(state.writes.length, 0);
});

test('a changed CRM certification date recalculates only relative dates on the next save', async () => {
  const { save, state } = await loadService();
  await save();
  state.certification = '2027-03-15';
  const result = await save();
  assert.deepEqual(result.saved, [{ id: relativeId, accountId, dueDate: '2027-04-14' }]);
  assert.deepEqual(result.unchanged, [fixedId]);
  assert.equal(state.writes.length, 3);
  assert.equal(state.records[0].KPH_Due_Date__c, '2027-04-14');
});

test('the CRM Account tier chooses only its approved rules', async () => {
  const fixture = await loadService({ tier: 'Silver', configuration: { rules: [...rules().rules,
    { ...rules().rules[0], id: 'silver-relative', tier: 'Silver', offsetDays: 15 },
  ] } });
  const result = await fixture.save();
  assert.deepEqual(result.saved, [{ id: relativeId, accountId, dueDate: '2027-03-16' }]);
  assert.deepEqual(result.skipped, [{ id: fixedId, reason: 'missing-rule' }]);
  assert.equal(fixture.state.records[1].KPH_Due_Date__c, '2000-01-01');
});

test('each synchronization uses the current CRM tier rather than a previous or shell value', async () => {
  const fixture = await loadService({ configuration: { rules: [...rules().rules,
    { ...rules().rules[0], id: 'silver-relative', tier: 'Silver', offsetDays: 60 },
    { ...rules().rules[1], id: 'silver-fixed', tier: 'Silver' },
  ] } });
  fixture.state.context.account.mmAtcPriority = 'Bronze';
  await fixture.save();
  fixture.state.tier = 'Silver';
  const result = await fixture.save();
  assert.deepEqual(result.saved, [{ id: relativeId, accountId, dueDate: '2027-04-30' }]);
  assert.equal(result.tier, 'Silver');
  assert.deepEqual(result.unchanged, [fixedId]);
  assert.equal(fixture.state.records[0].KPH_Due_Date__c, '2027-04-30');
  assert.equal(fixture.state.writes.length, 3);
  assert.equal(fixture.state.queries.filter((query) => query.object === 'Account'
    && query.fields.includes('KPH_MM_ATC_Priority__c')).length, 2);
});

test('the complete CRM catalog writes nine Gold, nine Silver, and eight Bronze dates for each certification date', async () => {
  const configuration = JSON.parse(await readFile(new URL('../src/config/postLaunchDueDateRules.json', import.meta.url), 'utf8'));
  const labels = [
    'Send “Ready to Go” Email following Site Authorization',
    'Confirm Exception Availability (add exception process in MM profile section)',
    'Deliver Value Proposition (Verbal Presentation)',
    'Validate Formulary Inclusion', 'Validate Confirmed EMR Order Set Inclusion',
    'Send national broadcast invitation to P1 / P2 (Gold / Silver)',
    'Identify 1st Patient', 'Post Launch 1st POD call', 'Account Awareness of Kite Konnect Offerings',
  ];
  const expectedByCertification = {
    '2027-01-04': {
      Gold: ['2027-01-15', '2027-02-15', '2027-02-03', '2027-05-04', '2027-05-04', '2027-01-19', '2027-02-03', '2027-01-11', '2027-02-03'],
      Silver: ['2027-01-15', '2027-02-15', '2027-03-05', '2027-05-04', '2027-05-04', '2027-01-19', '2027-02-03', '2027-01-11', '2027-02-03'],
      Bronze: ['2027-01-15', '2027-02-15', '2027-07-03', '2027-05-04', '2027-05-04', '2027-01-19', '2027-02-18', '2027-02-03', '2000-01-01'],
    },
    '2027-03-01': {
      Gold: ['2027-01-15', '2027-02-15', '2027-03-31', '2027-06-29', '2027-06-29', '2027-03-16', '2027-03-31', '2027-03-08', '2027-03-31'],
      Silver: ['2027-01-15', '2027-02-15', '2027-04-30', '2027-06-29', '2027-06-29', '2027-03-16', '2027-03-31', '2027-03-08', '2027-03-31'],
      Bronze: ['2027-01-15', '2027-02-15', '2027-08-28', '2027-06-29', '2027-06-29', '2027-03-16', '2027-04-15', '2027-03-31', '2000-01-01'],
    },
  };
  for (const [certification, tiers] of Object.entries(expectedByCertification)) {
    for (const [tier, expectedDates] of Object.entries(tiers)) {
      const records = labels.map((label, index) => row(`aPL${String(index + 1).padStart(12, '0')}`, label));
      const awarenessId = records[8].Id;
      records.push(row('aPL000000000099', labels[8], { KPH_Checklist_Function__c: 'Medical' }));
      const fixture = await loadService({ tier, certification, configuration, records });
      const result = await fixture.save();
      const applicableCount = tier === 'Bronze' ? 8 : 9;
      assert.equal(result.saved.length, applicableCount, `${tier} ${certification}`);
      assert.equal(fixture.state.writes.length, applicableCount);
      assert.deepEqual(fixture.state.records.slice(0, 9).map((record) => record.KPH_Due_Date__c), expectedDates);
      assert.deepEqual(result.skipped, []);
      assert.deepEqual(result.pending, []);
      assert.deepEqual(result.failed, []);
      assert.deepEqual(result.notApplicable, tier === 'Bronze' ? [awarenessId] : []);
      assert.equal(result.datePatches.length, 9);
      assert.ok(result.datePatches.every((patch) => Object.keys(patch).sort().join(',')
        === 'dueDate,dueDateNotApplicable,dueDatePendingCertification,id'));
      assert.equal(result.datePatches.find((patch) => patch.id === awarenessId).dueDateNotApplicable, tier === 'Bronze');
      assert.equal(fixture.state.records[9].KPH_Due_Date__c, '2000-01-01');
      assert.ok(fixture.state.records.every((record) => record.KPH_Status__c === 'Completed'
        && record.KPH_Comments__c === 'Retain my existing comments'));
      assert.ok(fixture.state.writes.every((write) => Object.keys(write.fields).join(',') === 'KPH_Due_Date__c'
        && /^\d{4}-\d{2}-\d{2}$/.test(write.fields.KPH_Due_Date__c)));
      if (tier === 'Bronze') assert.ok(fixture.state.writes.every((write) => write.id !== awarenessId));
    }
  }
});

test('Bronze Awareness is preserved and becomes applicable again when the CRM tier changes', async () => {
  const configuration = JSON.parse(await readFile(new URL('../src/config/postLaunchDueDateRules.json', import.meta.url), 'utf8'));
  for (const applicableTier of ['Gold', 'Silver']) {
    const fixture = await loadService({ tier: 'Bronze', configuration, records: [
      row(relativeId, 'Account Awareness of Kite Konnect Offerings'),
    ] });
    const bronze = await fixture.save();
    assert.deepEqual(bronze.notApplicable, [relativeId]);
    assert.deepEqual(bronze.skipped, []);
    assert.deepEqual(bronze.datePatches, [{ id: relativeId, dueDate: '2000-01-01',
      dueDatePendingCertification: false, dueDateNotApplicable: true }]);
    assert.equal(fixture.state.writes.length, 0);
    fixture.state.tier = applicableTier;
    const applicable = await fixture.save();
    assert.deepEqual(applicable.notApplicable, []);
    assert.deepEqual(applicable.datePatches, [{ id: relativeId, dueDate: '2027-03-31',
      dueDatePendingCertification: false, dueDateNotApplicable: false }]);
    assert.equal(fixture.state.writes.length, 1);
    fixture.state.tier = 'Bronze';
    fixture.state.certification = null;
    const bronzeWithoutCertification = await fixture.save();
    assert.deepEqual(bronzeWithoutCertification.notApplicable, [relativeId]);
    assert.deepEqual(bronzeWithoutCertification.pending, []);
    assert.deepEqual(bronzeWithoutCertification.skipped, []);
    assert.deepEqual(bronzeWithoutCertification.datePatches, [{ id: relativeId, dueDate: '2027-03-31',
      dueDatePendingCertification: false, dueDateNotApplicable: true }]);
    assert.equal(fixture.state.writes.length, 1);
    assert.equal(fixture.state.records[0].KPH_Due_Date__c, '2027-03-31');
    assert.equal(fixture.state.records[0].KPH_Status__c, 'Completed');
    assert.equal(fixture.state.records[0].KPH_Comments__c, 'Retain my existing comments');
  }
});

test('loader applicability flags follow the current tier without persisting or retaining an old exclusion', async () => {
  const configuration = JSON.parse(await readFile(new URL('../src/config/postLaunchDueDateRules.json', import.meta.url), 'utf8'));
  const fixture = await loadService({ configuration, records: [
    row(relativeId, 'Account Awareness of Kite Konnect Offerings'),
  ] });
  for (const tier of ['Bronze', 'Gold', 'Silver', 'Bronze']) {
    fixture.state.tier = tier;
    fixture.state.context.account.mmAtcPriority = tier;
    const loaded = await fixture.service.loadPostCallExecution();
    assert.equal(loaded.checklistItems[0].dueDateNotApplicable, tier === 'Bronze');
    assert.equal(loaded.checklistItems[0].dueDate, '2000-01-01');
  }
  assert.equal(fixture.state.writes.length, 0);
  assert.equal(fixture.state.records[0].KPH_Due_Date__c, '2000-01-01');
});

test('missing certification leaves relative CRM dates untouched and still saves configured fixed dates', async () => {
  const { save, state } = await loadService({ certification: null });
  const result = await save();
  assert.deepEqual(result.pending, [relativeId]);
  assert.deepEqual(state.writes, [{ object, id: fixedId, fields: { KPH_Due_Date__c: '2027-02-15' } }]);
  assert.equal(state.records[0].KPH_Due_Date__c, '2000-01-01');
  assert.deepEqual(result.datePatches.find((item) => item.id === relativeId), {
    id: relativeId, dueDate: '2000-01-01', dueDatePendingCertification: true, dueDateNotApplicable: false,
  });
});

test('synchronization refreshes pending flags and certification metadata even when no date needs writing', async () => {
  const fixture = await loadService();
  await fixture.save();
  fixture.state.certification = null;
  const pending = await fixture.save();
  assert.deepEqual(pending.saved, []);
  assert.deepEqual(pending.pending, [relativeId]);
  assert.equal(pending.milestones.mmCertificationDate, null);
  assert.deepEqual(pending.datePatches.find((item) => item.id === relativeId), {
    id: relativeId, dueDate: '2027-03-31', dueDatePendingCertification: true, dueDateNotApplicable: false,
  });
  fixture.state.certification = '2027-03-01';
  const restored = await fixture.save();
  assert.deepEqual(restored.saved, []);
  assert.deepEqual([...restored.unchanged].sort(), [relativeId, fixedId].sort());
  assert.equal(restored.milestones.mmCertificationDate, '2027-03-01');
  assert.deepEqual(restored.datePatches.find((item) => item.id === relativeId), {
    id: relativeId, dueDate: '2027-03-31', dueDatePendingCertification: false, dueDateNotApplicable: false,
  });
  assert.equal(fixture.state.writes.length, 2);
});

test('inaccessible certification prevents all date writes', async () => {
  const noCertificationAccess = await loadService({ runQuery: async ({ object: target }) => target === object
    ? rows() : [{ Id: accountId, KPH_MM_ATC_Priority__c: 'Gold' }] });
  await assert.rejects(noCertificationAccess.save);
  assert.equal(noCertificationAccess.state.writes.length, 0);
});

test('an inaccessible or mismatched CRM tier read prevents all date writes', async () => {
  for (const tierResult of [undefined, [{ Id: accountId }], [{ Id: otherAccountId, KPH_MM_ATC_Priority__c: 'Gold' }]]) {
    const fixture = await loadService({ runQuery: async ({ object: target, fields }) => {
      if (target === object) return rows();
      if (fields.includes('KPH_MM_ATC_Priority__c')) {
        if (tierResult === undefined) throw new Error('MM ATC Priority is inaccessible');
        return tierResult;
      }
      return [{ Id: accountId, MM_Certification_Date__c: '2027-03-01' }];
    } });
    await assert.rejects(fixture.save);
    assert.equal(fixture.state.writes.length, 0);
  }
});

test('Medical, unresolved, and read-only users cannot write calculated dates', async () => {
  for (const profile of ['Medical Profile', 'KPH-Medical Science Liaison', null, '']) {
    const fixture = await loadService({ profile });
    await assert.rejects(fixture.save);
    assert.equal(fixture.state.writes.length, 0, String(profile));
  }
  const locked = await loadService({ context: {
    planId, account: { id: accountId }, plan: { id: planId, accountId, approvalStatus: 'Submitted for Approval' },
  } });
  await assert.rejects(locked.save);
  assert.equal(locked.state.writes.length, 0);
});

test('selected Plan and owning Account must still match before date writes begin', async () => {
  for (const overrides of [
    { selectedPlanId: otherPlanId },
    { context: { planId, account: { id: otherAccountId }, plan: { id: planId, accountId: otherAccountId } } },
    { context: { planId, account: { id: accountId }, plan: { id: planId, accountId: otherAccountId } } },
    { context: { planId, account: { id: accountId }, plan: { id: planId } } },
    { beforeQuery: async function(params) {
      if (params.object === object) this.selectedPlanId = otherPlanId;
    } },
  ]) {
    const fixture = await loadService(overrides);
    await assert.rejects(fixture.save);
    assert.equal(fixture.state.writes.length, 0);
  }
});

test('remaining date writes stop when the selected Plan changes during a save', async () => {
  const fixture = await loadService({ onWrite: async function() {
    this.selectedPlanId = otherPlanId;
    return { success: true };
  } });
  const result = await fixture.save();
  assert.equal(fixture.state.writes.length, 1);
  assert.equal(result.saved.length, 1);
  assert.equal(result.failed.length, 1);
  assert.equal(fixture.state.records.filter((record) => record.KPH_Due_Date__c === '2000-01-01').length, 1);
});

test('unknown, duplicate, and invalid rules do not clear or overwrite existing CRM dates', async () => {
  for (const configuration of [
    { tier: 'Gold', rules: [{ ...rules().rules[0], checklistItem: 'Unknown relative' },
      { ...rules().rules[1], checklistItem: 'Unknown fixed' }] },
    { tier: 'Gold', rules: [...rules().rules, ...rules().rules] },
    { tier: 'Gold', rules: [
      { ...rules().rules[0], offsetDays: -1 }, { ...rules().rules[1], fixedDate: '2027-02-30' },
    ] },
  ]) {
    const fixture = await loadService({ configuration });
    const result = await fixture.save();
    assert.equal(fixture.state.writes.length, 0);
    assert.deepEqual(result.skipped.map(({ id }) => id).sort(), [relativeId, fixedId].sort());
    assert.ok(result.skipped.every(({ reason }) => typeof reason === 'string' && reason));
    assert.ok(fixture.state.records.every((record) => record.KPH_Due_Date__c === '2000-01-01'));
    assert.deepEqual([...result.datePatches].sort((a, b) => a.id.localeCompare(b.id)), [
      { id: relativeId, dueDate: '2000-01-01', dueDatePendingCertification: false, dueDateNotApplicable: false },
      { id: fixedId, dueDate: '2000-01-01', dueDatePendingCertification: false, dueDateNotApplicable: false },
    ]);
  }
  const unknownTier = await loadService({ tier: 'Unknown' });
  await assert.rejects(unknownTier.save);
  assert.equal(unknownTier.state.writes.length, 0);
});

test('a missing or empty approved catalog prevents date writes', async () => {
  for (const configuration of [null, {}, { rules: [] }]) {
    const fixture = await loadService({ configuration });
    await assert.rejects(fixture.save);
    assert.equal(fixture.state.writes.length, 0);
  }
});

test('missing or invalid CRM tiers prevent all date writes', async () => {
  for (const tier of [undefined, null, '', 'Unknown', 'Platinum', 'P1']) {
    const fixture = await loadService({ tier });
    await assert.rejects(fixture.save);
    assert.equal(fixture.state.writes.length, 0, String(tier));
  }
});

test('caller-supplied tier and rules cannot override CRM and the approved catalog', async () => {
  const fixture = await loadService();
  for (const override of [{ tier: 'Silver' }, { rules: [
    { checklistItem: 'Relative checklist', tier: 'Gold', type: 'Fixed', fixedDate: '2099-01-01' },
  ] }]) {
    await assert.rejects(() => fixture.service.saveCalculatedPostLaunchDueDates({ planId, accountId, ...override }));
  }
  assert.equal(fixture.state.writes.length, 0);
  assert.ok(fixture.state.records.every((record) => record.KPH_Due_Date__c === '2000-01-01'));
});

test('missing selected identifiers and malformed API options reject before any write', async () => {
  const fixture = await loadService();
  for (const options of [undefined, null, [], '', 1, {}, { planId }, { accountId }]) {
    await assert.rejects(() => fixture.service.saveCalculatedPostLaunchDueDates(options));
  }
  assert.equal(fixture.state.writes.length, 0);
});

test('date write failures are reported per item and successful records are retained', async () => {
  for (const fail of [
    async () => ({ success: false }),
    async () => ({ data: { success: false } }),
    async () => { throw new Error('CRM denied this date update'); },
  ]) {
    const fixture = await loadService({ onWrite: async (target, id) => id === relativeId
      ? fail() : { success: true } });
    const result = await fixture.save();
    assert.deepEqual(result.saved, [{ id: fixedId, accountId, dueDate: '2027-02-15' }]);
    assert.equal(result.failed.length, 1);
    assert.equal(result.failed[0].id, relativeId);
    assert.ok(result.failed[0].message);
    assert.equal(fixture.state.records[0].KPH_Due_Date__c, '2000-01-01');
    assert.equal(fixture.state.records[1].KPH_Due_Date__c, '2027-02-15');
    assert.deepEqual(result.datePatches.find((item) => item.id === relativeId), {
      id: relativeId, dueDate: '2000-01-01', dueDatePendingCertification: false, dueDateNotApplicable: false,
    });
  }
});

test('concurrent and repeated calculated-date saves avoid duplicate writes', { timeout: 5000 }, async () => {
  const started = deferred(), gate = deferred();
  const fixture = await loadService({ onWrite: async () => {
    started.resolve(); await gate.promise; return { success: true };
  } });
  const first = fixture.save();
  await started.promise;
  const second = fixture.save();
  await Promise.resolve();
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(fixture.state.writes.length, 2);
  const repeated = await fixture.save();
  assert.equal(fixture.state.writes.length, 2);
  assert.deepEqual([...repeated.unchanged].sort(), [relativeId, fixedId].sort());
});

test('date synchronization and a concurrent comment edit retain both persisted fields', { timeout: 5000 }, async () => {
  const started = deferred(), gate = deferred();
  const fixture = await loadService({ onWrite: async (target, id, fields) => {
    if (id === relativeId && 'KPH_Due_Date__c' in fields) {
      started.resolve(); await gate.promise;
    }
    return { success: true };
  } });
  const savingDates = fixture.save();
  await started.promise;
  const savingComment = fixture.service.savePostLaunchChecklistItem({ id: relativeId, accountId }, { comments: 'Concurrent comment' });
  gate.resolve();
  await Promise.all([savingDates, savingComment]);
  const refreshed = await fixture.service.fetchPostLaunchChecklist(accountId);
  const relative = refreshed.find((record) => record.id === relativeId);
  assert.equal(relative.dueDate, '2027-03-31');
  assert.equal(relative.comments, 'Concurrent comment');
  assert.equal(relative.status, 'Completed');
  assert.deepEqual(fixture.state.writes.find((write) => write.id === relativeId && 'KPH_Due_Date__c' in write.fields).fields,
    { KPH_Due_Date__c: '2027-03-31' });
});
