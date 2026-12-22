import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { formatChecklistDueDate, isChecklistItemOverdue, sortChecklistItems } from '../src/lib/postLaunchChecklist.js';

// Regression coverage at the former write-back entry point: uploaded CRM dates
// remain read-only while Status and Comments remain editable.
const accountId = '001000000000001';
const planId = 'a0X000000000001';
const object = 'KPH_Post_Launch_Checklist_Item__c';
const itemId = (index) => `aPL${String(index).padStart(12, '0')}`;
const dataModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const emailLabel = 'Send “Ready to Go” Email following Site Authorization';
const oldEmailLabel = 'Deliver “Now Approved” Email (Billing code, P&T Monograph, etc.)';
const valueLabel = 'Deliver Value Proposition (Verbal Presentation)';
const awarenessLabel = 'Account Awareness of Kite Konnect Offerings';
const row = (id, description, dueDate, overrides = {}) => ({
  Id: id, KPH_Account__c: accountId, KPH_Checklist_Function__c: 'Commercial/Market Access',
  KPH_Checklist_Item__c: description, KPH_Due_Date__c: dueDate,
  KPH_Status__c: 'Not Started', KPH_Comments__c: 'Uploaded schedule retained', ...overrides,
});
const rows = () => [
  [emailLabel, '2028-01-05'],
  ['Confirm Exception Availability (add exception process in MM profile section)', '2028-02-25'],
  [valueLabel, '2028-05-22'],
  ['Validate Formulary Inclusion', '2028-11-30'],
  ['Validate Confirmed EMR Order Set Inclusion', null],
  ['Send national broadcast invitation to P1 / P2 (Gold / Silver)', '2028-08-14'],
  ['Identify 1st Patient', '2028-04-20'],
  ['Post Launch 1st POD call', '2028-04-11'],
  [awarenessLabel, '2028-06-03'],
].map(([label, date], index) => row(itemId(index + 1), label, date));
const dueDates = (items) => Object.fromEntries(items.map((item) => [item.id, item.dueDate]));
const rawDueDates = (records) => Object.fromEntries(records.map((record) => [record.Id, record.KPH_Due_Date__c]));
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

const loadService = async (overrides = {}) => {
  const state = {
    selectedPlanId: planId, tier: 'Gold', certification: '2027-01-04',
    records: rows(), queries: [], writes: [], ...overrides,
  };
  const key = `uploadedDueDates${Math.random()}`;
  globalThis[key] = state;
  state.query = async (params) => {
    state.queries.push(structuredClone(params));
    if (state.runQuery) return state.runQuery(params);
    if (params.object === object) return structuredClone(state.records);
    if (params.object === 'Account') {
      const account = { Id: accountId, KPH_MM_ATC_Priority__c: state.tier,
        KPH_1st_MM_APH_Date__c: '2027-02-10', KPH_Account_KPI__c: 20, KPH_Interaction_KPI__c: 12,
        KPH_Trifecta_Call_KPI__c: 7, KPH_Trifecta_HCP_KPI__c: 20 };
      if (!state.certificationUnavailable) account.MM_Certification_Date__c = state.certification;
      return [account];
    }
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
    export const resolveShellContextForPlanId = async id => ({ planId: id,
      plan: { id, accountId: '${accountId}', approvalStatus: 'Draft' },
      account: { id: '${accountId}', mmAtcPriority: globalThis['${key}'].tier },
    });
  `);
  const source = (await readFile(new URL('../src/lib/dataservice/accountPlan/postCallExecution.js', import.meta.url), 'utf8'))
    .replaceAll("'@/lib/dataservice/query'", JSON.stringify(query))
    .replaceAll("'@/lib/dataservice/accountPlan/shared'", JSON.stringify(shared))
    .replaceAll("'@/lib/postLaunchChecklist'", JSON.stringify(new URL('../src/lib/postLaunchChecklist.js', import.meta.url).href))
    .replaceAll("'@/lib/postLaunchKpis'", JSON.stringify(new URL('../src/lib/postLaunchKpis.js', import.meta.url).href));
  return { service: await import(dataModule(source)), state };
};

test('the calculated due-date persistence API is removed', async () => {
  const { service, state } = await loadService();
  assert.equal('saveCalculatedPostLaunchDueDates' in service, false);
  assert.deepEqual(state.writes, []);
});

test('loading, preloading, and reloading retain uploaded dates without writes or sync tier queries', async () => {
  const { service, state } = await loadService();
  const original = structuredClone(state.records);
  const expectedDates = rawDueDates(original);
  for (const [tier, certification] of [
    ['Gold', '2027-01-04'], ['Silver', '2027-03-01'], ['Bronze', null], [null, '2029-12-31'],
  ]) {
    state.tier = tier;
    state.certification = certification;
    const loaded = await service.loadPostCallExecution();
    assert.deepEqual(dueDates(loaded.checklistItems), expectedDates);
    assert.equal(loaded.checklistItems.length, 9);
    assert.ok(loaded.checklistItems.every((item) => !item.dueDateNotApplicable && !item.dueDatePendingCertification));
  }
  assert.deepEqual(state.records, original);
  assert.deepEqual(state.writes, []);
  assert.ok(state.queries.every((query) => !query.fields.includes('KPH_MM_ATC_Priority__c')),
    'the checklist must not read a tier for due-date synchronization');
});

test('a later Excel upload is displayed without recalculating from tier or certification', async () => {
  const { service, state } = await loadService();
  await service.loadPostCallExecution();
  const uploaded = state.records.find((record) => record.KPH_Checklist_Item__c === valueLabel);
  uploaded.KPH_Due_Date__c = '2029-09-17';
  state.tier = 'Bronze';
  state.certification = '2027-03-01';
  const reloaded = await service.loadPostCallExecution();
  assert.equal(reloaded.checklistItems.find((item) => item.id === uploaded.Id).dueDate, '2029-09-17');
  assert.deepEqual(state.writes, []);
});

test('missing or inaccessible certification does not hide uploaded dates', async () => {
  for (const certificationUnavailable of [false, true]) {
    const { service, state } = await loadService({ certification: null, certificationUnavailable, tier: 'Bronze' });
    const loaded = await service.loadPostCallExecution();
    const item = loaded.checklistItems.find((candidate) => candidate.description === valueLabel);
    assert.equal(item.dueDate, '2028-05-22');
    assert.equal(formatChecklistDueDate(item), '05-22-2028');
    assert.equal(Boolean(item.dueDatePendingCertification), false);
    assert.equal(loaded.milestones.mmCertificationDateStatus, certificationUnavailable ? 'unavailable' : 'ready');
    assert.deepEqual(state.writes, []);
  }
});

test('Bronze Awareness and Medical rows retain uploaded dates and stored content', async () => {
  const records = [...rows(), row(itemId(99), 'Medical checklist', '2028-12-12', { KPH_Checklist_Function__c: 'Medical' })];
  const { service, state } = await loadService({ tier: 'Bronze', records });
  const original = structuredClone(records);
  const loaded = await service.loadPostCallExecution();
  const awareness = loaded.checklistItems.find((item) => item.description === awarenessLabel);
  assert.ok(awareness);
  assert.equal(awareness.dueDate, '2028-06-03');
  assert.equal(Boolean(awareness.dueDateNotApplicable), false);
  assert.equal(awareness.comments, 'Uploaded schedule retained');
  assert.equal(loaded.checklistItems.find((item) => item.id === itemId(99)).dueDate, '2028-12-12');
  assert.deepEqual(state.records, original);
  assert.deepEqual(state.writes, []);
});

test('Status and Comments remain editable with field-limited CRM payloads', async () => {
  const { service, state } = await loadService();
  const originalDates = rawDueDates(state.records);
  const originalComments = state.records[2].KPH_Comments__c;
  const item = { id: itemId(3), accountId };
  await service.savePostLaunchChecklistItem(item, { status: 'Completed' });
  assert.equal(state.records[2].KPH_Comments__c, originalComments);
  await service.savePostLaunchChecklistItem(item, { comments: 'The uploaded due date remains unchanged.' });
  await service.savePostLaunchChecklistItem(item, { status: 'Not Started', comments: 'Both editable fields saved.' });
  assert.deepEqual(state.writes, [
    { object, id: item.id, fields: { KPH_Status__c: 'Completed' } },
    { object, id: item.id, fields: { KPH_Comments__c: 'The uploaded due date remains unchanged.' } },
    { object, id: item.id, fields: { KPH_Status__c: 'Not Started', KPH_Comments__c: 'Both editable fields saved.' } },
  ]);
  assert.deepEqual(rawDueDates(state.records), originalDates);
  const reloaded = await service.loadPostCallExecution();
  assert.deepEqual(dueDates(reloaded.checklistItems), originalDates);
});

test('direct due-date and obsolete calculation metadata edits reject before any CRM write', async () => {
  const { service, state } = await loadService();
  const original = structuredClone(state.records);
  for (const changes of [
    { dueDate: '2030-01-01' }, { dueDate: null }, { KPH_Due_Date__c: '2030-01-01' },
    { comments: 'Allowed field mixed with a date', dueDate: '2030-01-01' },
    { dueDateNotApplicable: true }, { dueDatePendingCertification: true },
  ]) {
    await assert.rejects(() => service.savePostLaunchChecklistItem({ id: itemId(3), accountId }, changes));
  }
  assert.deepEqual(state.records, original);
  assert.deepEqual(state.writes, []);
});

test('a failed editable-field save leaves uploaded CRM due dates untouched', async () => {
  const { service, state } = await loadService({ onWrite: async () => ({ success: false }) });
  const original = structuredClone(state.records);
  await assert.rejects(() => service.savePostLaunchChecklistItem({ id: itemId(3), accountId }, { comments: 'Rejected comment' }));
  assert.deepEqual(state.records, original);
  assert.deepEqual(state.writes, [{ object, id: itemId(3), fields: { KPH_Comments__c: 'Rejected comment' } }]);
});

test('concurrent Status and Comments saves preserve uploaded due dates', { timeout: 5000 }, async () => {
  const started = deferred(), gate = deferred();
  const { service, state } = await loadService({ onWrite: async (target, id, fields) => {
    if ('KPH_Status__c' in fields) { started.resolve(); await gate.promise; }
    return { success: true };
  } });
  const originalDates = rawDueDates(state.records);
  const item = { id: itemId(3), accountId };
  const statusSave = service.savePostLaunchChecklistItem(item, { status: 'Completed' });
  await started.promise;
  const commentSave = service.savePostLaunchChecklistItem(item, { comments: 'Concurrent comment' });
  gate.resolve();
  await Promise.all([statusSave, commentSave]);
  const loaded = await service.loadPostCallExecution();
  const saved = loaded.checklistItems.find((candidate) => candidate.id === item.id);
  assert.equal(saved.status, 'Completed');
  assert.equal(saved.comments, 'Concurrent comment');
  assert.deepEqual(dueDates(loaded.checklistItems), originalDates);
  assert.ok(state.writes.every((write) => !Object.hasOwn(write.fields, 'KPH_Due_Date__c')));
});

test('the email exception displays January 15 for current and legacy labels without changing CRM records', async () => {
  const labels = [emailLabel, emailLabel.replaceAll('“', '"').replaceAll('”', '"'),
    oldEmailLabel, oldEmailLabel.replaceAll('“', '"').replaceAll('”', '"')];
  const records = labels.map((label, index) => row(itemId(index + 1), label, index % 2 ? null : '2029-10-10'));
  const { service, state } = await loadService({ records, certification: null, tier: 'Bronze' });
  const original = structuredClone(records);
  const loaded = await service.loadPostCallExecution();
  assert.ok(loaded.checklistItems.every((item) => formatChecklistDueDate(item) === '01-15-2027'));
  assert.deepEqual(dueDates(loaded.checklistItems), rawDueDates(original));
  assert.deepEqual(state.records, original);
  assert.deepEqual(state.writes, []);
});

test('sorting and overdue treatment use the email display date while preserving uploaded data', () => {
  const email = { id: itemId(1), description: emailLabel, functionName: 'Commercial/Market Access',
    dueDate: '2029-10-10', status: 'Not Started' };
  const other = { id: itemId(2), description: valueLabel, functionName: 'Commercial/Market Access',
    dueDate: '2027-01-16', status: 'Not Started' };
  assert.deepEqual(sortChecklistItems([other, email]).map((item) => item.id), [email.id, other.id]);
  assert.equal(isChecklistItemOverdue(email, '2027-01-16'), true);
  assert.equal(email.dueDate, '2029-10-10');
});
