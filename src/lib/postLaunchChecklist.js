export const CHECKLIST_FUNCTIONS = Object.freeze(['Commercial/Market Access', 'Medical']);
export const CHECKLIST_STATUSES = Object.freeze(['Not Started', 'Completed']);
export const CHECKLIST_COMMENT_LIMIT = 255;
export const CHECKLIST_DUE_DATE_PENDING = 'Due date pending certification date';

// Classification of the previously confirmed Commercial catalog, without
// embedding offsets or fixed dates. Explicit loaded rule metadata wins.
const RELATIVE_CHECKLIST_ITEMS = new Set([
  'Ensure Seamless ATC Activation',
  'Deliver Value Proposition (Verbal Presentation)',
  'Validate Formulary Inclusion',
  'Validate Confirmed EMR Order Set Inclusion',
  'Send national broadcast invitation to P1 / P2 (Gold / Silver)',
  'Send National Broadcast Invitation to P1 / P2',
  'Identify 1st Patient',
  'Post Launch 1st POD call',
  'Account Awareness of Kite Konnect Offerings',
].map((value) => value.toLowerCase()));

export const isChecklistDueDatePending = (item, milestones = {}) => {
  if (item.dueDateNotApplicable || item.functionName !== CHECKLIST_FUNCTIONS[0]
    || milestones.mmCertificationDateStatus === 'unavailable') return false;
  const certification = milestones.mmCertificationDate;
  const missing = certification === null || certification === undefined
    || (typeof certification === 'string' && certification.trim() === '');
  const type = item.dueDateRule?.type;
  const relative = type ? type === 'Relative'
    : RELATIVE_CHECKLIST_ITEMS.has(String(item.description || '').trim().toLowerCase());
  return missing && relative;
};

export const normalizeChecklistStatus = (value) => value === 'Completed' ? 'Completed' : 'Not Started';

// Compare civil dates as day numbers, so DST and UTC offsets cannot change age.
export const calendarDay = (value) => {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) / 86400000;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(String(value || ''));
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (String(value).length > 10 && Number.isNaN(Date.parse(value))) return null;
  return date.getTime() / 86400000;
};

export const formatChecklistDate = (value, emptyValue = 'Not provided') => {
  const day = calendarDay(value);
  if (day === null) return emptyValue;
  return new Date(day * 86400000).toLocaleDateString('en-US', {
    month: '2-digit', day: '2-digit', year: 'numeric', timeZone: 'UTC',
  }).replaceAll('/', '-');
};

export const formatChecklistDueDate = (item) => item.dueDatePendingCertification
  ? CHECKLIST_DUE_DATE_PENDING : formatChecklistDate(item.dueDate, '');

// Rules are supplied as data by the caller; offsets and dates do not belong
// in the calculator. Use civil day arithmetic to keep L as day 0 across DST.
export const calculateChecklistDueDate = (rule, certificationDate) => {
  if (!rule) return null;
  let day;
  if (rule.type === 'Fixed') {
    if (typeof rule.fixedDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(rule.fixedDate)) return null;
    day = calendarDay(rule.fixedDate);
  } else if (rule.type === 'Relative') {
    const launchDay = calendarDay(certificationDate);
    if (launchDay === null || !Number.isSafeInteger(rule.offsetDays) || rule.offsetDays < 0) return null;
    day = launchDay + rule.offsetDays;
  } else {
    return null;
  }
  if (day === null || day < calendarDay('0100-01-01') || day > calendarDay('9999-12-31')) return null;
  return new Date(day * 86400000).toISOString().slice(0, 10);
};

// Normalized rule contract: { id?, checklistItem, tier, type,
// offsetDays?, fixedDate? }. NotApplicable marks excluded tier/item combinations.
// checklistItem is the exact checklist item value.
// Do not guess another tier's rule or reuse a previously stored due date.
export const findChecklistDueDateRules = (rules, item, tier) => rules.filter((rule) => rule
  && rule.tier === tier && (rule.checklistItem === item.description
    || (Array.isArray(rule.aliases) && rule.aliases.includes(item.description))));

export const applyCommercialChecklistDueDates = (items, { rules, tier, mmCertificationDate }) => {
  if (!Array.isArray(rules)) throw new TypeError('Loaded checklist due date rules are required.');
  const selectedTier = ['Gold', 'Silver', 'Bronze'].find((value) =>
    value.toLowerCase() === String(tier || '').trim().toLowerCase());
  return items.map((item) => {
    if (item.functionName !== CHECKLIST_FUNCTIONS[0]) return item;
    const matches = selectedTier ? findChecklistDueDateRules(rules, item, selectedTier) : [];
    // Duplicate configuration is ambiguous; leave the date blank instead
    // of choosing a rule according to the query's arbitrary return order.
    const dueDateRule = matches.length === 1 ? matches[0] : null;
    const dueDateNotApplicable = dueDateRule?.type === 'NotApplicable';
    return {
      ...item,
      dueDateRule,
      dueDateNotApplicable,
      dueDate: dueDateNotApplicable ? item.dueDate ?? null : calculateChecklistDueDate(dueDateRule, mmCertificationDate),
    };
  });
};

export const isChecklistItemOverdue = (item, today = new Date()) => {
  if (item.dueDateNotApplicable || item.functionName !== CHECKLIST_FUNCTIONS[0] || item.status === 'Completed'
    || item.dueDatePendingCertification) return false;
  const dueDay = calendarDay(item.dueDate);
  const currentDay = calendarDay(today);
  return dueDay !== null && currentDay !== null && currentDay > dueDay;
};

export const sortChecklistItems = (items, key = 'dueDate', direction = 'asc') => {
  const sign = direction === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    let comparison;
    if (key === 'dueDate') {
      const left = a.dueDatePendingCertification ? null : calendarDay(a.dueDate);
      const right = b.dueDatePendingCertification ? null : calendarDay(b.dueDate);
      // Missing dates stay last in either direction.
      if (left === null && right !== null) return 1;
      if (right === null && left !== null) return -1;
      comparison = (left ?? 0) - (right ?? 0);
    } else {
      comparison = String(a[key] || '').localeCompare(String(b[key] || ''), 'en', { sensitivity: 'base' });
    }
    return comparison * sign || a.description.localeCompare(b.description, 'en') || String(a.id).localeCompare(String(b.id));
  });
};

export const checklistRecordKey = (value) => {
  const id = String(value || '').trim();
  return /^[a-zA-Z0-9]{15}(?:[a-zA-Z0-9]{3})?$/.test(id) ? id.slice(0, 15) : id;
};
