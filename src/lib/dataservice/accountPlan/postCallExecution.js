import { buildIdMatchWhere, inClause, runQuery, unwrap, updateRecord } from '@/lib/dataservice/query';
import { requireCurrentAccountPlanId, resolveShellContextForPlanId } from '@/lib/dataservice/accountPlan/shared';
import {
  CHECKLIST_COMMENT_LIMIT, CHECKLIST_FUNCTIONS, CHECKLIST_STATUSES,
  calendarDay, checklistRecordKey, normalizeChecklistStatus, sortChecklistItems,
} from '@/lib/postLaunchChecklist';
import { buildStoredPostLaunchKpi } from '@/lib/postLaunchKpis';

export const POST_LAUNCH_OBJECT = 'KPH_Post_Launch_Checklist_Item__c';
export const POST_LAUNCH_FIELDS = [
  'Id', 'KPH_Checklist_Function__c', 'KPH_Checklist_Item__c', 'KPH_Accountable__c',
  'KPH_Due_Date__c', 'KPH_Status__c', 'KPH_Comments__c', 'KPH_Account__c',
];
const MM_CERTIFICATION_DATE_FIELD = 'MM_Certification_Date__c';
const FIRST_MM_APH_DATE_FIELD = 'KPH_1st_MM_APH_Date__c';
const ACCOUNT_KPI_FIELDS = {
  accountKpi: 'KPH_Account_KPI__c',
  interactionKpi: 'KPH_Interaction_KPI__c',
  trifectaCallKpi: 'KPH_Trifecta_Call_KPI__c',
  trifectaHcpKpi: 'KPH_Trifecta_HCP_KPI__c',
};

const sameId = (a, b) => Boolean(a && b) && checklistRecordKey(a) === checklistRecordKey(b);
const writeQueues = new Map();
const pendingByAccount = new Map();
// Only successful, field-level patches are retained to reconcile reads racing saves.
const committed = new Map();
let revision = 0;

export const toChecklistItem = (raw) => {
  const row = unwrap(raw);
  const description = String(row?.KPH_Checklist_Item__c || '').trim();
  if (!row?.Id || !description || !CHECKLIST_FUNCTIONS.includes(row.KPH_Checklist_Function__c)) return null;
  return {
    id: row.Id, accountId: row.KPH_Account__c,
    functionName: row.KPH_Checklist_Function__c, description,
    accountable: String(row.KPH_Accountable__c || '').trim(), dueDate: row.KPH_Due_Date__c || null,
    status: normalizeChecklistStatus(row.KPH_Status__c), comments: String(row.KPH_Comments__c ?? ''),
  };
};

const waitForAccountWrites = async (accountId) => {
  const key = checklistRecordKey(accountId);
  while (pendingByAccount.get(key)?.size) {
    await Promise.allSettled([...pendingByAccount.get(key)]);
  }
};

export const fetchPostLaunchChecklist = async (accountId) => {
  if (!accountId) throw new Error('No Account is linked to this plan. Open an account plan linked to an Account and try again.');
  const startedAt = revision;
  await waitForAccountWrites(accountId);
  const rows = await runQuery({
    object: POST_LAUNCH_OBJECT, fields: POST_LAUNCH_FIELDS,
    where: `${buildIdMatchWhere('KPH_Account__c', accountId)} AND KPH_Checklist_Function__c IN ${inClause(CHECKLIST_FUNCTIONS)}`,
    sort: ['KPH_Due_Date__c ASC', 'KPH_Checklist_Item__c ASC'],
  });
  await waitForAccountWrites(accountId);
  return sortChecklistItems(rows.map(toChecklistItem)
    .filter((row) => row && sameId(row.accountId, accountId))
    .map((row) => {
      const patches = committed.get(checklistRecordKey(row.id));
      if (!patches || !sameId(patches.accountId, accountId)) return row;
      const latest = { ...row };
      for (const [field, saved] of Object.entries(patches.fields)) {
        if (saved.revision > startedAt) latest[field] = saved.value;
      }
      return latest;
    }));
};

const fetchAccountDate = async (accountId, field) => {
  const unavailable = { value: null, status: 'unavailable' };
  const where = buildIdMatchWhere('Id', accountId);
  if (!where) return unavailable;
  try {
    // Read each date separately so FLS/offline metadata failures do not
    // prevent the other milestones, KPIs, or checklist from loading.
    const rows = await runQuery({
      object: 'Account', fields: ['Id', field], where, limit: 1,
    });
    const account = rows.map(unwrap).find((row) => sameId(row?.Id, accountId));
    if (!account || !Object.prototype.hasOwnProperty.call(account, field)) return unavailable;
    const value = account[field];
    if (value !== null && value !== '' && calendarDay(value) === null) return unavailable;
    return { value: value || null, status: 'ready' };
  } catch {
    return unavailable;
  }
};

const fetchAccountMilestones = async (accountId) => {
  const [certification, apheresis] = await Promise.all([
    fetchAccountDate(accountId, MM_CERTIFICATION_DATE_FIELD),
    fetchAccountDate(accountId, FIRST_MM_APH_DATE_FIELD),
  ]);
  return {
    mmCertificationDate: certification.value, mmCertificationDateStatus: certification.status,
    firstMmAphDate: apheresis.value, firstMmAphDateStatus: apheresis.status,
  };
};

const fetchAccountKpi = async (accountId, field) => {
  const unavailable = { value: null, status: 'unavailable' };
  if (!field) return unavailable;
  const where = buildIdMatchWhere('Id', accountId);
  if (!where) return unavailable;
  try {
    // Read each optional KPI separately so one inaccessible field cannot
    // hide the other KPIs, certification date, or checklist.
    const rows = await runQuery({ object: 'Account', fields: ['Id', field], where, limit: 1 });
    const account = rows.map(unwrap).find((row) => sameId(row?.Id, accountId));
    if (!account || !Object.prototype.hasOwnProperty.call(account, field)) return unavailable;
    const value = account[field];
    if (value === null || (typeof value === 'string' && value.trim() === '')) return { value: 0, status: 'ready' };
    if (typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)) {
      return { value, status: 'ready' };
    }
    // Preserve numeric strings: Salesforce Number(18, 0) can exceed JS's
    // safe integer range, so converting them to Number would lose digits.
    if (typeof value === 'string' && /^-?\d+(?:\.0+)?$/.test(value.trim())) {
      return { value: value.trim().replace(/\.0+$/, ''), status: 'ready' };
    }
    return unavailable;
  } catch {
    return unavailable;
  }
};

export const loadPostCallExecution = async () => {
  const selectedPlanId = await requireCurrentAccountPlanId();
  const context = await resolveShellContextForPlanId(selectedPlanId);
  const accountId = context.account?.id || context.plan?.accountId;
  const [checklistItems, milestones, kpiEntries] = await Promise.all([
    fetchPostLaunchChecklist(accountId),
    fetchAccountMilestones(accountId),
    Promise.all(Object.entries(ACCOUNT_KPI_FIELDS).map(async ([key, field]) =>
      [key, await fetchAccountKpi(accountId, field)])),
  ]);
  // CRM owns the scheduled calculation, date window, and Production launch
  // filter. Display its last completed run; do not apply client-side gates
  // that would hide Sandbox test results before January 4, 2027.
  const { accountKpi, interactionKpi, trifectaCallKpi, trifectaHcpKpi } = Object.fromEntries(kpiEntries);
  const kpis = {
    reach: buildStoredPostLaunchKpi(interactionKpi, accountKpi),
    trifecta: buildStoredPostLaunchKpi(trifectaCallKpi, trifectaHcpKpi),
  };
  return { ...context, accountId, checklistItems, milestones, kpis };
};

export const savePostLaunchChecklistItem = (item, changes) => {
  if (!item?.id || !item?.accountId) return Promise.reject(new Error('This checklist record has no Account or record identifier. Reopen the checklist and try again.'));
  const keys = Object.keys(changes || {});
  if (!keys.length || keys.some((key) => !['status', 'comments'].includes(key))) {
    return Promise.reject(new Error('Only checklist status and comments can be updated.'));
  }
  if ('status' in changes && !CHECKLIST_STATUSES.includes(changes.status)) {
    return Promise.reject(new Error('Select Not Started or Completed.'));
  }
  if ('comments' in changes && (typeof changes.comments !== 'string' || changes.comments.length > CHECKLIST_COMMENT_LIMIT)) {
    return Promise.reject(new Error(`Comments must contain no more than ${CHECKLIST_COMMENT_LIMIT} characters.`));
  }
  const patch = { ...changes };
  const fields = {};
  if ('status' in patch) fields.KPH_Status__c = patch.status;
  if ('comments' in patch) fields.KPH_Comments__c = patch.comments;
  return queueChecklistWrite(item, patch, fields, 'CRM could not save this checklist update. Please try again.');
};

const queueChecklistWrite = (item, patch, fields, errorMessage) => {
  const key = checklistRecordKey(item.id);
  const accountKey = checklistRecordKey(item.accountId);
  const previous = writeQueues.get(key) || Promise.resolve();
  const request = previous.catch(() => {}).then(async () => {
    const result = await updateRecord(POST_LAUNCH_OBJECT, item.id, fields);
    if (result?.success === false || result?.data?.success === false) throw new Error(errorMessage);
    const saved = committed.get(key) || { accountId: item.accountId, fields: {} };
    for (const [field, value] of Object.entries(patch)) saved.fields[field] = { value, revision: ++revision };
    committed.set(key, saved);
    return patch;
  });
  writeQueues.set(key, request);
  if (!pendingByAccount.has(accountKey)) pendingByAccount.set(accountKey, new Set());
  pendingByAccount.get(accountKey).add(request);
  const cleanup = () => {
    if (writeQueues.get(key) === request) writeQueues.delete(key);
    const pending = pendingByAccount.get(accountKey);
    pending?.delete(request);
    if (!pending?.size) pendingByAccount.delete(accountKey);
  };
  // Both branches handle cleanup without creating an unhandled rejection.
  request.then(cleanup, cleanup);
  return request;
};
