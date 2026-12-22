export const CHECKLIST_FUNCTIONS = Object.freeze(['Commercial/Market Access', 'Medical']);
export const CHECKLIST_STATUSES = Object.freeze(['Not Started', 'Completed']);
export const CHECKLIST_COMMENT_LIMIT = 255;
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

// Retain the business-approved email date as a display-only exception.
// All other checklist dates come directly from the uploaded CRM records.
const READY_TO_GO_EMAIL_DATE = '2027-01-15';
const EMAIL_TITLES = new Set([
  'Send “Ready to Go” Email following Site Authorization',
  'Deliver “Now Approved” Email (Billing code, P&T Monograph, etc.)',
].map((title) => title.replace(/[“”]/g, '"')));
const checklistDateForDisplay = (item) => item.functionName === CHECKLIST_FUNCTIONS[0]
  && EMAIL_TITLES.has(String(item.description || '').trim().replace(/[“”]/g, '"'))
  ? READY_TO_GO_EMAIL_DATE : item.dueDate;

export const formatChecklistDueDate = (item) => formatChecklistDate(checklistDateForDisplay(item), '');

export const isChecklistItemOverdue = (item, today = new Date()) => {
  if (item.functionName !== CHECKLIST_FUNCTIONS[0] || item.status === 'Completed') return false;
  const dueDay = calendarDay(checklistDateForDisplay(item));
  const currentDay = calendarDay(today);
  return dueDay !== null && currentDay !== null && currentDay > dueDay;
};

export const sortChecklistItems = (items, key = 'dueDate', direction = 'asc') => {
  const sign = direction === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    let comparison;
    if (key === 'dueDate') {
      const left = calendarDay(checklistDateForDisplay(a));
      const right = calendarDay(checklistDateForDisplay(b));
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
