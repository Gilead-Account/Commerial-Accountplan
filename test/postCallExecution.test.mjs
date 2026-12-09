import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calendarDay, CHECKLIST_FUNCTIONS, formatChecklistDate, sortChecklistItems,
} from '../src/lib/postLaunchChecklist.js';

const accountId = '001000000000001';
const planId = 'a0X000000000001';
const item = { id: 'aPL000000000001', accountId };
const rawItem = (overrides = {}) => ({
  Id: item.id, KPH_Account__c: accountId, KPH_Checklist_Function__c: CHECKLIST_FUNCTIONS[0],
  KPH_Checklist_Item__c: 'Validate Formulary Inclusion', KPH_Status__c: 'Not Started',
  KPH_Comments__c: '', ...overrides,
});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const dataModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const loadService = async (overrides = {}) => {
  const queries = [], writes = [];
  const stubs = {
    runQuery: async (params) => { queries.push(params); return []; },
    updateRecord: async (...args) => { writes.push(args); return { success: true }; },
    context: { planId, account: { id: accountId }, plan: { id: planId, accountId } },
    dueDatePreview: null,
    ...overrides,
  };
  const stubKey = `postLaunchStubs${Math.random()}`;
  globalThis[stubKey] = stubs;
  const querySource = await readFile(new URL('../src/lib/dataservice/query.js', import.meta.url), 'utf8');
  // Use the real ID and IN helpers, with only the runtime adapter replaced.
  const client = dataModule(`export const isOnline = () => false; export const ds = {
    runQuery: async (params) => ({ data: await globalThis['${stubKey}'].runQuery(params) }),
    updateRecord: ({object, id, fields}) => globalThis['${stubKey}'].updateRecord(object, id, fields),
  };`);
  const query = dataModule(querySource.replace("'@/lib/dataservice/client'", `'${client}'`));
  const shared = dataModule(`
    export const requireCurrentAccountPlanId = async () => '${planId}';
    export const resolveShellContextForPlanId = async () => globalThis['${stubKey}'].context;
    export const getCurrentUserProfileName = async () => 'Commercial Profile';
  `);
  const model = dataModule(await readFile(new URL('../src/lib/postLaunchChecklist.js', import.meta.url), 'utf8'));
  const catalog = dataModule(`export default ${await readFile(new URL('../src/config/postLaunchDueDateRules.json', import.meta.url), 'utf8')};`);
  const source = (await readFile(new URL('../src/lib/dataservice/accountPlan/postCallExecution.js', import.meta.url), 'utf8'))
    .replace("'@/lib/dataservice/query'", `'${query}'`)
    .replace("'@/lib/dataservice/accountPlan/shared'", `'${shared}'`)
    .replace("'@/config/postLaunchDueDateRules.json'", `'${catalog}'`)
    .replace("'@/lib/approvalProfileAccess'", `'${new URL('../src/lib/approvalProfileAccess.js', import.meta.url).href}'`)
    .replace("'@/lib/postLaunchChecklist'", `'${model}'`)
    .replace("'@/lib/postLaunchKpis'", `'${new URL('../src/lib/postLaunchKpis.js', import.meta.url).href}'`);
  return { service: await import(dataModule(source)), queries, writes, stubs };
};

test('CRM mapping excludes unusable records and normalizes unsupported status and missing fields', async () => {
  const { service } = await loadService();
  for (const value of ['', null, 'In Progress', 'Closed']) {
    const mapped = service.toChecklistItem(Object.fromEntries(Object.entries(rawItem({ KPH_Status__c: value })).map(([key, cell]) => [key, { value: cell }])));
    assert.equal(mapped.status, 'Not Started');
    assert.equal(mapped.accountable, '');
    assert.equal(mapped.dueDate, null);
    assert.equal(mapped.comments, '');
  }
  assert.equal(service.toChecklistItem(rawItem({ KPH_Status__c: 'Completed' })).status, 'Completed');
  assert.equal(service.toChecklistItem(rawItem({ KPH_Checklist_Item__c: '  ' })), null);
  assert.equal(service.toChecklistItem(rawItem({ KPH_Checklist_Function__c: 'Other' })), null);
  assert.equal(service.toChecklistItem(rawItem({ Id: null })), null);
});

test('all five columns sort predictably; dates sort chronologically with missing dates last', () => {
  const rows = [
    { id: 'b', description: 'Bravo', accountable: 'Z', dueDate: '2027-01-02', status: 'Not Started', comments: 'Z' },
    { id: 'a', description: 'Alpha', accountable: 'A', dueDate: '2026-12-31', status: 'Completed', comments: 'A' },
    { id: 'c', description: 'Charlie', accountable: 'M', dueDate: null, status: 'Not Started', comments: 'M' },
  ];
  for (const key of ['description', 'accountable', 'dueDate', 'status', 'comments']) {
    assert.deepEqual(sortChecklistItems(rows, key, 'asc').map((row) => row.id), key === 'description' || key === 'dueDate' || key === 'status' ? ['a', 'b', 'c'] : ['a', 'c', 'b']);
    assert.equal(sortChecklistItems(rows, key, 'desc')[0].id, key === 'description' ? 'c' : 'b');
  }
  assert.deepEqual(sortChecklistItems(rows, 'dueDate', 'desc').map((row) => row.id), ['b', 'a', 'c']);
  assert.deepEqual(sortChecklistItems([{ ...rows[0], dueDate: '2027-01-01' }, { ...rows[1], dueDate: '2027-01-01' }]).map((row) => row.id), ['a', 'b']);
  assert.equal(rows[0].id, 'b', 'sorting does not mutate the source array');
  assert.equal(formatChecklistDate(null), 'Not provided');
  assert.equal(formatChecklistDate('2027-01-04'), '01-04-2027');
  assert.equal(calendarDay('2027-02-30'), null);
  assert.equal(calendarDay('2027-01-04Tbad'), null);
});

test('loader queries the selected Account and supported functions and rejects missing context or query errors', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { service, stubs } = await loadService();
  let query;
  stubs.runQuery = async (params) => {
    if (params.object === 'Account') return [];
    query = params;
    return [rawItem(), rawItem({ Id: 'other', KPH_Account__c: '001000000000002' }), rawItem({ Id: 'bad', KPH_Checklist_Item__c: '' })];
  };
  const result = await service.loadPostCallExecution();
  assert.equal(result.planId, planId);
  assert.equal(result.accountId, accountId);
  assert.equal(result.checklistItems.length, 1);
  assert.equal(query.object, 'KPH_Post_Launch_Checklist_Item__c');
  assert.match(query.where, /KPH_Account__c = '001000000000001'/);
  assert.match(query.where, /KPH_Checklist_Function__c IN \{'Commercial\/Market Access','Medical'\}/);
  assert.ok(query.fields.every((field) => !field.includes('.')));
  assert.equal(new Set(query.fields).size, query.fields.length);
  await assert.rejects(service.fetchPostLaunchChecklist(null), /No Account is linked/);
  stubs.context = { planId, account: null, plan: {} };
  await assert.rejects(service.loadPostCallExecution(), /No Account is linked/);
  stubs.runQuery = async () => { throw new Error('Access denied'); };
  await assert.rejects(service.fetchPostLaunchChecklist(accountId), /Access denied/);
});

test('checklist loads the selected Account MM Certification Date from its exact CRM field', async () => {
  const { service, queries, writes, stubs } = await loadService();
  let date = '2026-11-16';
  stubs.runQuery = async (params) => {
    queries.push(params);
    if (params.object === 'Account') return [
      { Id: { value: '001000000000002' }, MM_Certification_Date__c: { value: '2000-01-01' } },
      { Id: { value: `${accountId}AAA` }, MM_Certification_Date__c: { value: date } },
    ];
    return [rawItem()];
  };
  const loaded = await service.loadPostCallExecution();
  assert.equal(loaded.milestones.mmCertificationDate, date);
  assert.equal(loaded.milestones.mmCertificationDateStatus, 'ready');
  assert.equal(loaded.checklistItems.length, 1);
  const query = queries.find((params) => params.object === 'Account');
  assert.deepEqual(query.fields, ['Id', 'MM_Certification_Date__c']);
  assert.match(query.where, /Id = '001000000000001'/);
  assert.equal(query.limit, 1);
  assert.equal(writes.length, 0, 'the date is maintained on Account and read-only in the checklist');
  date = '2026-11-17';
  assert.equal((await service.loadPostCallExecution()).milestones.mmCertificationDate, date,
    'reloading reads the latest CRM value rather than retaining the previous certification date');
});

test('MM certification treats blank dates as empty and inaccessible or invalid data as unavailable', async (t) => {
  t.mock.method(console, 'error', () => {});
  const samples = [
    { row: { Id: accountId, MM_Certification_Date__c: null }, status: 'ready' },
    { row: { Id: accountId, MM_Certification_Date__c: '' }, status: 'ready' },
    { row: { Id: accountId }, status: 'unavailable' },
    { row: { Id: accountId, MM_Certification_Date__c: '2026-02-30' }, status: 'unavailable' },
    { row: { Id: '001000000000002', MM_Certification_Date__c: '2026-11-16' }, status: 'unavailable' },
    { row: null, status: 'unavailable' },
    { error: new Error('Field is not available on this device'), status: 'unavailable' },
  ];
  for (const sample of samples) {
    const { service } = await loadService({ runQuery: async ({ object }) => {
      if (object !== 'Account') return [rawItem()];
      if (sample.error) throw sample.error;
      return sample.row ? [sample.row] : [];
    } });
    const loaded = await service.loadPostCallExecution();
    assert.equal(loaded.milestones.mmCertificationDate, null);
    assert.equal(loaded.milestones.mmCertificationDateStatus, sample.status);
    assert.equal(loaded.checklistItems.length, 1, 'date-field unavailability does not hide the checklist');
  }
});

test('MM certification follows the Account selected by the current plan, including plan-only context', async () => {
  const secondAccountId = '001000000000002';
  const { service, stubs } = await loadService({ runQuery: async ({ object, where }) => {
    if (object !== 'Account') return [];
    return where.includes(secondAccountId)
      ? [{ Id: secondAccountId, MM_Certification_Date__c: '2026-10-02' }]
      : [{ Id: accountId, MM_Certification_Date__c: '2026-11-16' }];
  } });
  assert.equal((await service.loadPostCallExecution()).milestones.mmCertificationDate, '2026-11-16');
  stubs.context = { planId, account: null, plan: { id: planId, accountId: secondAccountId } };
  const second = await service.loadPostCallExecution();
  assert.equal(second.accountId, secondAccountId);
  assert.equal(second.milestones.mmCertificationDate, '2026-10-02');
});

test('both cards read their four independent KPI fields from the selected ATC, without HCP or call queries', async () => {
  const { service, queries, writes } = await loadService({ runQuery: async (params) => {
    queries.push(params);
    if (params.object !== 'Account') return [rawItem()];
    return [
      { Id: '001000000000002', KPH_Account_KPI__c: 99, KPH_Interaction_KPI__c: 99 },
      { Id: { value: `${accountId}AAA` }, KPH_Account_KPI__c: { value: 20 },
        KPH_Interaction_KPI__c: { value: 12 }, KPH_Trifecta_Call_KPI__c: { value: 7 },
        KPH_Trifecta_HCP_KPI__c: { value: 20 }, MM_Certification_Date__c: { value: '2026-11-16' } },
    ];
  } });
  const loaded = await service.loadPostCallExecution();
  assert.deepEqual(loaded.kpis, {
    reach: { reached: 12, total: 20, status: 'ready' },
    trifecta: { reached: 7, total: 20, status: 'ready' },
  });
  for (const field of ['KPH_Account_KPI__c', 'KPH_Interaction_KPI__c', 'KPH_Trifecta_Call_KPI__c', 'KPH_Trifecta_HCP_KPI__c']) {
    const query = queries.find((params) => params.fields.includes(field));
    assert.equal(query.object, 'Account');
    assert.deepEqual(query.fields, ['Id', field]);
    assert.match(query.where, /Id = '001000000000001'/);
    assert.equal(query.limit, 1);
  }
  assert.equal(loaded.milestones.mmCertificationDate, '2026-11-16');
  assert.equal(loaded.checklistItems.length, 1);
  assert.deepEqual([...new Set(queries.map(({ object }) => object))].sort(), ['Account', 'KPH_Post_Launch_Checklist_Item__c']);
  assert.equal(writes.length, 0, 'KPI values are read-only');
});

test('blank and invalid KPI counts stay distinct and field failures leave milestones and checklist usable', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const [value, expectedStatus] of [
    [null, 'ready'], ['', 'ready'], ['  ', 'ready'], [' 12.0 ', 'ready'], [-2, 'unavailable'],
    [false, 'unavailable'], ['not a number', 'unavailable'], [1.5, 'unavailable'],
    [Infinity, 'unavailable'], [undefined, 'unavailable'], [101, 'ready'],
  ]) {
    const { service } = await loadService({ runQuery: async ({ object }) => object === 'Account'
      ? [{ Id: accountId, KPH_Account_KPI__c: 100, KPH_Interaction_KPI__c: value,
        KPH_Trifecta_Call_KPI__c: 7, KPH_Trifecta_HCP_KPI__c: 100 }] : [rawItem()] });
    const loaded = await service.loadPostCallExecution();
    assert.equal(loaded.kpis.reach.status, expectedStatus);
    assert.deepEqual(loaded.kpis.trifecta, { reached: 7, total: 100, status: 'ready' });
    if (value === null || (typeof value === 'string' && !value.trim())) assert.equal(loaded.kpis.reach.reached, 0);
    assert.equal(loaded.checklistItems.length, 1);
  }
  const { service } = await loadService({ runQuery: async ({ object, fields }) => {
    if (object !== 'Account') return [rawItem()];
    if (fields.includes('KPH_Account_KPI__c')) throw new Error('Field access denied');
    return [{ Id: accountId, KPH_Interaction_KPI__c: 7, KPH_Trifecta_Call_KPI__c: 3,
      KPH_Trifecta_HCP_KPI__c: 7, MM_Certification_Date__c: '2026-11-16' }];
  } });
  const loaded = await service.loadPostCallExecution();
  assert.deepEqual(loaded.kpis.reach, { reached: 7, total: null, status: 'unavailable' });
  assert.deepEqual(loaded.kpis.trifecta, { reached: 3, total: 7, status: 'ready' });
  assert.equal(loaded.milestones.mmCertificationDate, '2026-11-16');
  assert.equal(loaded.checklistItems.length, 1);
});

test('numeric KPIs follow Account switches and reload updated CRM values', async () => {
  const secondAccountId = '001000000000002';
  let firstValue = 3;
  let firstTrifectaValue = 2;
  const { service, stubs } = await loadService({ runQuery: async ({ object, where }) => {
    if (object !== 'Account') return [];
    return where.includes(secondAccountId)
      ? [{ Id: secondAccountId, KPH_Account_KPI__c: 9, KPH_Interaction_KPI__c: 8,
        KPH_Trifecta_Call_KPI__c: 1, KPH_Trifecta_HCP_KPI__c: 9 }]
      : [{ Id: accountId, KPH_Account_KPI__c: 10, KPH_Interaction_KPI__c: firstValue,
        KPH_Trifecta_Call_KPI__c: firstTrifectaValue, KPH_Trifecta_HCP_KPI__c: 10 }];
  } });
  assert.equal((await service.loadPostCallExecution()).kpis.reach.reached, 3);
  firstValue = 5;
  firstTrifectaValue = 4;
  const refreshed = await service.loadPostCallExecution();
  assert.equal(refreshed.kpis.reach.reached, 5);
  assert.equal(refreshed.kpis.trifecta.reached, 4);
  stubs.context = { planId, account: null, plan: { id: planId, accountId: secondAccountId } };
  const second = await service.loadPostCallExecution();
  assert.equal(second.accountId, secondAccountId);
  assert.deepEqual(second.kpis, {
    reach: { reached: 8, total: 9, status: 'ready' },
    trifecta: { reached: 1, total: 9, status: 'ready' },
  });
});

test('every blank Account KPI field becomes zero, while Trifecta field failures do not hide Reach or the checklist', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fields = {
    KPH_Interaction_KPI__c: ['reach', 'reached'], KPH_Account_KPI__c: ['reach', 'total'],
    KPH_Trifecta_Call_KPI__c: ['trifecta', 'reached'], KPH_Trifecta_HCP_KPI__c: ['trifecta', 'total'],
  };
  const values = { KPH_Interaction_KPI__c: 12, KPH_Account_KPI__c: 20, KPH_Trifecta_Call_KPI__c: 7, KPH_Trifecta_HCP_KPI__c: 20 };
  for (const [field, [card, count]] of Object.entries(fields)) {
    for (const blank of [null, '', '  ']) {
      const { service } = await loadService({ runQuery: async ({ object }) => object === 'Account'
        ? [{ Id: accountId, ...values, [field]: blank }] : [rawItem()] });
      const data = await service.loadPostCallExecution();
      assert.equal(data.kpis[card][count], 0, `${field}: ${JSON.stringify(blank)}`);
      assert.equal(data.kpis[card].status, 'ready');
    }
  }
  const { service } = await loadService({ runQuery: async ({ object, fields: selectedFields }) => {
    if (object !== 'Account') return [rawItem()];
    if (selectedFields.includes('KPH_Trifecta_Call_KPI__c')) throw new Error('Trifecta field access denied');
    return [{ Id: accountId, ...values, MM_Certification_Date__c: '2027-01-04' }];
  } });
  const data = await service.loadPostCallExecution();
  assert.deepEqual(data.kpis.reach, { reached: 12, total: 20, status: 'ready' });
  assert.equal(data.kpis.trifecta.status, 'unavailable');
  assert.equal(data.checklistItems.length, 1);
  assert.equal(data.milestones.mmCertificationDate, '2027-01-04');
});

test('all four Number(18, 0) KPI fields retain numeric-string precision', async () => {
  const { service } = await loadService({ runQuery: async ({ object }) => object === 'Account'
    ? [{ Id: accountId, KPH_Interaction_KPI__c: '123456789012345678', KPH_Account_KPI__c: '246913578024691356',
      KPH_Trifecta_Call_KPI__c: '111111111111111111', KPH_Trifecta_HCP_KPI__c: '246913578024691356' }]
    : [] });
  const data = await service.loadPostCallExecution();
  assert.deepEqual(data.kpis, {
    reach: { reached: '123456789012345678', total: '246913578024691356', status: 'ready' },
    trifecta: { reached: '111111111111111111', total: '246913578024691356', status: 'ready' },
  });
});

test('writes allow only editable fields, validate statuses and comment length, and preserve clearing and multiline text', async () => {
  const { service, writes } = await loadService();
  await service.savePostLaunchChecklistItem(item, { status: 'Completed' });
  await service.savePostLaunchChecklistItem(item, { comments: 'a'.repeat(255) });
  await service.savePostLaunchChecklistItem(item, { comments: 'Line 1\nLine 2' });
  await service.savePostLaunchChecklistItem(item, { comments: '' });
  assert.deepEqual(writes.map((args) => args[2]), [{ KPH_Status__c: 'Completed' }, { KPH_Comments__c: 'a'.repeat(255) }, { KPH_Comments__c: 'Line 1\nLine 2' }, { KPH_Comments__c: '' }]);
  assert.equal(writes[0][0], 'KPH_Post_Launch_Checklist_Item__c');
  assert.equal(writes[0][1], item.id);
  for (const changes of [{ status: 'In Progress' }, { status: '' }, { comments: 'a'.repeat(256) }, { comments: null }, { dueDate: '2027-01-01' }, {}, { status: 'Completed', accountId: 'other' }]) {
    await assert.rejects(service.savePostLaunchChecklistItem(item, changes));
  }
  await assert.rejects(service.savePostLaunchChecklistItem({ id: item.id }, { status: 'Completed' }));
  assert.equal(writes.length, 4);
});

test('same-record writes serialize while different rows save independently', async () => {
  const gate = deferred();
  const events = [];
  const { service } = await loadService({ updateRecord: async (object, id, fields) => {
    events.push([id, fields]);
    if (id === item.id && 'KPH_Status__c' in fields) await gate.promise;
    return { success: true };
  } });
  const status = service.savePostLaunchChecklistItem(item, { status: 'Completed' });
  const comments = service.savePostLaunchChecklistItem(item, { comments: 'Updated' });
  const another = service.savePostLaunchChecklistItem({ ...item, id: 'aPL000000000002' }, { comments: 'Independent' });
  await another;
  assert.equal(events.length, 2);
  gate.resolve();
  assert.deepEqual(await status, { status: 'Completed' });
  assert.deepEqual(await comments, { comments: 'Updated' });
  assert.deepEqual(events[2], [item.id, { KPH_Comments__c: 'Updated' }]);
});

test('a failed write does not poison the row queue, and explicit CRM failures reject', async () => {
  let count = 0;
  const { service } = await loadService({ updateRecord: async () => { if (++count === 1) throw new Error('Offline write failed'); return { success: true }; } });
  const failure = service.savePostLaunchChecklistItem(item, { status: 'Completed' });
  const recovery = service.savePostLaunchChecklistItem(item, { comments: 'Retry' });
  await assert.rejects(failure, /Offline write failed/);
  assert.deepEqual(await recovery, { comments: 'Retry' });
  const failedCrm = await loadService({ updateRecord: async () => ({ success: false }) });
  await assert.rejects(failedCrm.service.savePostLaunchChecklistItem(item, { status: 'Completed' }), /CRM could not save/);
});

test('a read racing status and comment writes preserves both successful fields', async () => {
  const readGate = deferred(), readStarted = deferred();
  const { service } = await loadService({ runQuery: async () => { readStarted.resolve(); await readGate.promise; return [rawItem()]; } });
  const reading = service.fetchPostLaunchChecklist(accountId);
  await readStarted.promise;
  await service.savePostLaunchChecklistItem(item, { status: 'Completed' });
  await service.savePostLaunchChecklistItem(item, { comments: 'Latest comment' });
  readGate.resolve();
  const [row] = await reading;
  assert.equal(row.status, 'Completed');
  assert.equal(row.comments, 'Latest comment');
});

test('return navigation waits for pending Account writes before querying persisted values', async () => {
  const gate = deferred();
  let queried = false;
  const { service } = await loadService({
    updateRecord: async () => { await gate.promise; return { success: true }; },
    runQuery: async () => { queried = true; return [rawItem()]; },
  });
  const writing = service.savePostLaunchChecklistItem(item, { comments: 'Saved after navigation' });
  const reading = service.fetchPostLaunchChecklist(accountId);
  await Promise.resolve();
  assert.equal(queried, false);
  gate.resolve();
  await writing;
  assert.equal((await reading)[0].comments, 'Saved after navigation');
});

test('preview loads all nine stored spreadsheet dates without enabling manual date saving', async () => {
  const { fixtures } = await import('../src/lib/mockData/fixtures.js');
  const records = fixtures.KPH_Post_Launch_Checklist_Item__c.map((row) => ({
    ...row, KPH_Account__c: { value: accountId },
  }));
  const { service, writes } = await loadService({
    runQuery: async ({ object }) => object === 'Account'
      ? [{ Id: accountId, MM_Certification_Date__c: '2027-01-04' }]
      : records,
  });
  const data = await service.loadPostCallExecution();
  const commercial = data.checklistItems.filter((row) => row.functionName === CHECKLIST_FUNCTIONS[0]);
  assert.equal(commercial.length, 9);
  assert.deepEqual(Object.fromEntries(commercial.map((row) => [row.description, row.dueDate])), {
    'Send “Ready to Go” Email following Site Authorization': '2027-01-15',
    'Confirm Exception Availability (add exception process in MM profile section)': '2027-02-15',
    'Deliver Value Proposition (Verbal Presentation)': '2027-02-03',
    'Validate Formulary Inclusion': '2027-05-04',
    'Validate Confirmed EMR Order Set Inclusion': '2027-05-04',
    'Send national broadcast invitation to P1 / P2 (Gold / Silver)': '2027-01-19',
    'Identify 1st Patient': '2027-02-03',
    'Post Launch 1st POD call': '2027-01-11',
    'Account Awareness of Kite Konnect Offerings': '2027-02-03',
  });
  assert.equal('dueDateRuleCoverage' in data, false);
  assert.equal('dueDateWritebackAvailable' in data, false);
  const medical = data.checklistItems.find((row) => row.functionName === CHECKLIST_FUNCTIONS[1]);
  assert.equal(medical.dueDate, '2027-01-08');
  assert.equal(writes.length, 0, 'loading the preview does not update CRM records');
});

test('live checklist retains stored CRM dates and has no preview controls or sample rules', async () => {
  const { service } = await loadService({ runQuery: async ({ object }) => object === 'Account'
    ? [{ Id: accountId, MM_Certification_Date__c: '2027-01-04' }]
    : [rawItem({ KPH_Due_Date__c: '2027-06-01' })] });
  const data = await service.loadPostCallExecution();
  assert.equal(data.checklistItems[0].dueDate, '2027-06-01');
  assert.equal('dueDatePreview' in data, false);
});

test('uncertified live ATCs show relative dates as pending, retain fixed dates, and preserve saved work after certification', async () => {
  let certification = null;
  const rows = [rawItem({ KPH_Due_Date__c: '2000-01-01', KPH_Comments__c: 'Started before certification' }),
    rawItem({ Id: 'aPL000000000002', KPH_Checklist_Item__c: 'Confirm Exception Availability (add exception process in MM profile section)', KPH_Due_Date__c: '2027-02-15' })];
  const { service, writes } = await loadService({ runQuery: async ({ object }) => object === 'Account'
    ? [{ Id: accountId, MM_Certification_Date__c: certification }] : rows });
  const first = await service.loadPostCallExecution();
  const pending = first.checklistItems.find((row) => row.id === item.id);
  assert.equal(pending.dueDatePendingCertification, true);
  assert.equal(pending.dueDate, '2000-01-01', 'stored data is preserved, while presentation hides the stale date');
  assert.equal(first.checklistItems.find((row) => row.id !== item.id).dueDatePendingCertification, false);
  await service.savePostLaunchChecklistItem(pending, { status: 'Completed', comments: 'a'.repeat(255) });
  assert.deepEqual(writes[0][2], { KPH_Status__c: 'Completed', KPH_Comments__c: 'a'.repeat(255) });
  rows[0] = rawItem({ KPH_Due_Date__c: '2027-05-04', KPH_Status__c: 'Completed', KPH_Comments__c: 'a'.repeat(255) });
  certification = '2027-01-04';
  const refreshed = (await service.loadPostCallExecution()).checklistItems.find((row) => row.id === item.id);
  assert.equal(refreshed.dueDatePendingCertification, false);
  assert.equal(refreshed.dueDate, '2027-05-04');
  assert.equal(refreshed.status, 'Completed');
  assert.equal(refreshed.comments.length, 255);
});

test('MM-only APH card reads the manually maintained Date field on the selected Account', async (t) => {
  t.mock.method(console, 'error', () => {});
  let aphDate = '2027-02-10';
  const { service, queries, writes, stubs } = await loadService({ runQuery: async (params) => {
    queries.push(params);
    if (params.object !== 'Account') return [rawItem()];
    return [{ Id: '001000000000002', KPH_1st_MM_APH_Date__c: '2000-01-01' },
      { Id: `${accountId}AAA`, MM_Certification_Date__c: '2027-01-04', KPH_1st_MM_APH_Date__c: aphDate }];
  } });
  const data = await service.loadPostCallExecution();
  assert.equal(data.milestones.firstMmAphDate, '2027-02-10');
  assert.equal(data.milestones.firstMmAphDateStatus, 'ready');
  const query = queries.find((request) => request.fields.includes('KPH_1st_MM_APH_Date__c'));
  assert.equal(query.object, 'Account');
  assert.deepEqual(query.fields, ['Id', 'KPH_1st_MM_APH_Date__c']);
  assert.match(query.where, /Id = '001000000000001'/);
  aphDate = '2027-02-11';
  assert.equal((await service.loadPostCallExecution()).milestones.firstMmAphDate, '2027-02-11');
  aphDate = null;
  assert.equal((await service.loadPostCallExecution()).milestones.firstMmAphDateStatus, 'ready');
  aphDate = '2027-02-30';
  assert.equal((await service.loadPostCallExecution()).milestones.firstMmAphDateStatus, 'unavailable');
  stubs.runQuery = async ({ object, fields }) => {
    if (object !== 'Account') return [rawItem()];
    if (fields.includes('KPH_1st_MM_APH_Date__c')) throw new Error('APH field unavailable');
    return [{ Id: accountId, MM_Certification_Date__c: '2027-01-04' }];
  };
  const failure = await service.loadPostCallExecution();
  assert.equal(failure.milestones.firstMmAphDateStatus, 'unavailable');
  assert.equal(failure.milestones.mmCertificationDate, '2027-01-04');
  assert.equal(failure.checklistItems.length, 1);
  assert.equal(writes.length, 0, 'APH and certification dates remain read-only');
});
