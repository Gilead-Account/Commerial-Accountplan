import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarDay, formatChecklistDate, formatChecklistDueDate, isChecklistItemOverdue, sortChecklistItems,
} from '../src/lib/postLaunchChecklist.js';

const item = (description, overrides = {}) => ({
  id: description, description, functionName: 'Commercial/Market Access',
  status: 'Not Started', dueDate: '2028-02-17', ...overrides,
});
const email = 'Send “Ready to Go” Email following Site Authorization';

test('uploaded dates use MM-DD-YYYY without changing their stored calendar day', () => {
  assert.equal(formatChecklistDate('2028-02-29'), '02-29-2028');
  assert.equal(formatChecklistDate('2027-03-01T23:00:00-05:00'), '03-01-2027');
  assert.equal(calendarDay('2027-02-29'), null);
  assert.equal(formatChecklistDate(null, ''), '');
  assert.equal(formatChecklistDate('invalid', ''), '');
});

test('ordinary checklist dates use uploaded values and ignore obsolete calculation metadata', () => {
  const record = item('Deliver Value Proposition (Verbal Presentation)', {
    dueDateRule: { type: 'Relative', offsetDays: 180 },
    dueDatePendingCertification: true, dueDateNotApplicable: true,
  });
  assert.equal(formatChecklistDueDate(record), '02-17-2028');
  assert.equal(record.dueDate, '2028-02-17');
  assert.equal(formatChecklistDueDate({ ...record, dueDate: null }), '');
});

test('the current and historical email labels retain January 15 without mutating CRM data', () => {
  const titles = [email, 'Send "Ready to Go" Email following Site Authorization',
    'Deliver “Now Approved” Email (Billing code, P&T Monograph, etc.)',
    'Deliver "Now Approved" Email (Billing code, P&T Monograph, etc.)'];
  for (const description of titles) {
    for (const dueDate of [null, '2027-01-05', '2028-04-21']) {
      const record = item(description, { dueDate });
      assert.equal(formatChecklistDueDate(record), '01-15-2027');
      assert.equal(record.dueDate, dueDate);
    }
  }
  assert.equal(formatChecklistDueDate(item(email, { functionName: 'Medical' })), '02-17-2028');
  assert.equal(formatChecklistDueDate(item('Other Email')), '02-17-2028');
});

test('sorting follows displayed uploaded dates and the email exception, with blanks last', () => {
  const rows = [item('After', { dueDate: '2027-01-16', dueDatePendingCertification: true }),
    item(email, { dueDate: '2030-12-31' }), item('Before', { dueDate: '2027-01-14' }),
    item('Missing', { dueDate: null })];
  assert.deepEqual(sortChecklistItems(rows).map(row => row.description), ['Before', email, 'After', 'Missing']);
  assert.deepEqual(sortChecklistItems(rows, 'dueDate', 'desc').map(row => row.description), ['After', email, 'Before', 'Missing']);
  assert.equal(rows[0].description, 'After');
});

test('overdue styling uses the displayed date independently of certification and tier metadata', () => {
  const record = item('Validate Formulary Inclusion', {
    dueDate: '2027-03-31', dueDatePendingCertification: true, dueDateNotApplicable: true,
  });
  assert.equal(isChecklistItemOverdue(record, '2027-03-30'), false);
  assert.equal(isChecklistItemOverdue(record, '2027-03-31'), false);
  assert.equal(isChecklistItemOverdue(record, '2027-04-01'), true);
  assert.equal(isChecklistItemOverdue({ ...record, status: 'Completed' }, '2027-04-01'), false);
  assert.equal(isChecklistItemOverdue({ ...record, functionName: 'Medical' }, '2027-04-01'), false);
  assert.equal(isChecklistItemOverdue({ ...record, dueDate: null }, '2027-04-01'), false);
  assert.equal(isChecklistItemOverdue(item(email, { dueDate: '2027-01-01' }), '2027-01-14'), false);
  assert.equal(isChecklistItemOverdue(item(email, { dueDate: null }), '2027-01-16'), true);
});
