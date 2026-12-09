import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformWithEsbuild } from 'vite';

const pageUrl = new URL('../src/pages/PostCallExecution/index.jsx', import.meta.url);
const checklistUrl = new URL('../src/lib/postLaunchChecklist.js', import.meta.url).href;
const kpisUrl = new URL('../src/lib/postLaunchKpis.js', import.meta.url).href;
const dataModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
let pageModule;

const loadPage = () => {
  if (!pageModule) pageModule = (async () => {
    const service = dataModule(`export const savePostLaunchChecklistItem = () => {
      throw new Error('Rendering KPI cards must not write CRM records.');
    }; export const saveCalculatedPostLaunchDueDates = () => {
      throw new Error('Rendering the checklist must not save due dates.');
    };`);
    const source = (await readFile(pageUrl, 'utf8'))
      .replace(/^\s*import\s+['"][^'"]+\.css['"];?\s*$/gm, '')
      .replace(/(['"])@\/lib\/dataservice\/accountPlan\/postCallExecution\1/g, JSON.stringify(service))
      .replace(/(['"])@\/lib\/postLaunchChecklist\1/g, JSON.stringify(checklistUrl))
      .replace(/(['"])@\/lib\/postLaunchKpis\1/g, JSON.stringify(kpisUrl));
    const transformed = await transformWithEsbuild(source, 'PostCallExecution/index.jsx', {
      loader: 'jsx', jsx: 'automatic',
    });
    const code = transformed.code
      .replace(/from\s+(['"])react\1/g, `from ${JSON.stringify(import.meta.resolve('react'))}`)
      .replace(/from\s+(['"])react\/jsx-runtime\1/g, `from ${JSON.stringify(import.meta.resolve('react/jsx-runtime'))}`);
    return import(dataModule(code));
  })();
  return pageModule;
};

const textContent = (html) => html.replace(/<[^>]*>/g, ' ')
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
  .replace(/&amp;/g, '&').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/\s+/g, ' ').trim();
const cardsIn = (html) => [...html.matchAll(/<article\b[^>]*class="[^"]*\bplc-metric\b[^"]*"[^>]*>([\s\S]*?)<\/article>/g)]
  .map(([, markup]) => ({
    heading: textContent(markup.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1] || ''),
    value: textContent(markup.match(/<div\b[^>]*class="[^"]*\bplc-metric-value\b[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''),
    text: textContent(markup),
    markup,
  }));
const render = async (data = {}, profile = 'Commercial Profile', props = {}) => {
  const { default: PostCallExecution } = await loadPage();
  const html = renderToStaticMarkup(React.createElement(PostCallExecution, {
    data, currentUserProfileName: profile, onItemChange() {}, ...props,
  }));
  return { html, cards: cardsIn(html), text: textContent(html) };
};
const ready = (reached, total) => ({ status: 'ready', reached, total });
const unavailableNote = /unavailable|awaiting|pending/i;

const writableData = () => ({
  planId: 'a0X000000000001', accountId: '001000000000001',
  dueDateWritebackAvailable: true, dueDateRuleCoverage: { Gold: 1, Silver: 0, Bronze: 0 },
  checklistItems: [{ id: 'relative', description: 'Identify 1st Patient',
    functionName: 'Commercial/Market Access', status: 'Not Started', comments: '' }],
});

test('editable checklist has no manual date-save toolbar, even with legacy capability flags', async () => {
  const { html, text } = await render(writableData());
  assert.doesNotMatch(text, /Calculation tier|Select tier|Save due dates to CRM/);
  assert.doesNotMatch(html, /plc-date-writeback/);
  assert.match(html, /aria-label="Post Launch Checklist"/);
  assert.match(html, /Status for Identify 1st Patient/);
});

test('manual date-save controls stay absent for Medical, unresolved, read-only, or empty contexts', async () => {
  for (const [data, profile, props] of [
    [writableData(), 'Medical Profile'], [writableData(), null],
    [writableData(), 'Commercial Profile', { isReadOnly: true }],
    [{ ...writableData(), dueDateWritebackAvailable: false }, 'Commercial Profile'],
    [{ ...writableData(), checklistItems: [] }, 'Commercial Profile'],
  ]) {
    const { text } = await render(data, profile, props);
    assert.doesNotMatch(text, /Calculation tier|Save due dates to CRM/);
  }
});

test('Bronze excludes Kite Konnect while other tiers can show it again', async () => {
  const awareness = { id: 'awareness', description: 'Account Awareness of Kite Konnect Offerings',
    functionName: 'Commercial/Market Access', status: 'Not Started', comments: 'Keep saved comments',
    dueDate: '2027-02-03', dueDateNotApplicable: true };
  const data = { ...writableData(), checklistItems: [...writableData().checklistItems, awareness] };
  const bronze = await render(data);
  assert.doesNotMatch(bronze.text, /Account Awareness of Kite Konnect Offerings|Keep saved comments/);
  assert.match(bronze.text, /Identify 1st Patient/);
  const restored = await render({ ...data, checklistItems: [...writableData().checklistItems,
    { ...awareness, dueDateNotApplicable: false }] });
  assert.match(restored.text, /Account Awareness of Kite Konnect Offerings/);
  assert.match(restored.html, /Keep saved comments/);
});

test('dashboard restores both original business headings and retains the two milestone cards without resources', async () => {
  const { html, cards, text } = await render({
    kpis: { reach: ready(12, 20), trifecta: ready(7, 20) },
    milestones: { mmCertificationDate: '2026-11-16' },
  });
  assert.deepEqual(cards.map(({ heading }) => heading), [
    'Reach to MM CART Treaters', '“Trifecta” message to MM CAR T treaters',
    'MM Certification Date', '1st APH (MM only)',
  ]);
  assert.equal(cards[0].value, '12 / 20');
  assert.equal(cards[1].value, '7 / 20');
  assert.match(cards[1].text, /7\s*\/\s*20/);
  assert.equal(cards[2].value, '11-16-2026');
  assert.equal(cards[3].value, '—');
  assert.doesNotMatch(cards[1].text, /%/);
  assert.doesNotMatch(cards[3].markup, /pending/i);
  assert.doesNotMatch(text, /Account KPI|Interaction KPI|Guidance.*Resources|Work in Progress/i);
  assert.doesNotMatch(html, /plc-resources/);
});

test('Trifecta displays only its fraction, with no percentage or secondary count row', async () => {
  for (const [reached, total] of [[1, 3], [2, 3], [20, 20]]) {
    const { cards } = await render({ kpis: { reach: ready(reached, total), trifecta: ready(reached, total) } });
    assert.equal(cards[0].value, `${reached} / ${total}`);
    assert.equal(cards[1].value, `${reached} / ${total}`);
    assert.doesNotMatch(cards[1].markup, /%|plc-metric-counts/);
  }
});

test('zero reached remains a valid fraction when eligible HCPs exist', async () => {
  const { cards } = await render({ kpis: { reach: ready(0, 20), trifecta: ready(0, 20) } });
  assert.equal(cards[0].value, '0 / 20');
  assert.equal(cards[1].value, '0 / 20');
  assert.match(cards[1].text, /0\s*\/\s*20/);
  assert.doesNotMatch(cards[0].text + cards[1].text, unavailableNote);
});

test('an empty eligible population shows 0 / 0 without inventing a Trifecta percentage', async () => {
  const { cards } = await render({ kpis: { reach: ready(0, 0), trifecta: ready(0, 0) } });
  assert.equal(cards[0].value, '0 / 0');
  assert.equal(cards[1].value, '0 / 0');
  assert.match(cards[1].text, /0\s*\/\s*0/);
  assert.match(cards[1].text, /no eligible treaters/i);
  assert.doesNotMatch(cards[1].text, /NaN|Infinity|\d\s*%/);
});

test('missing or unavailable KPI data stays visibly unavailable without exposing stale counts', async () => {
  for (const kpis of [undefined, {}, {
    reach: { status: 'unavailable', reached: 999, total: 1000 },
    trifecta: { status: 'unavailable', reached: 999, total: 1000 },
  }]) {
    const { cards } = await render({ kpis });
    assert.equal(cards.length, 4);
    for (const card of cards.slice(0, 2)) {
      assert.equal(card.value, '—');
      assert.match(card.text, unavailableNote);
      assert.doesNotMatch(card.text, /999|1000|NaN|Infinity/);
    }
  }
});

test('invalid numeric values cannot become reach counts or percentages', async () => {
  for (const [reached, total] of [[-1, 2], [0.5, 2], [0, -1], [1, 2.5], [NaN, 2], [1, Infinity]]) {
    const { cards } = await render({ kpis: { reach: ready(reached, total), trifecta: ready(reached, total) } });
    for (const card of cards.slice(0, 2)) {
      assert.equal(card.value, '—', `Invalid ratio ${reached} / ${total} must not display a computed result`);
      assert.match(card.text, unavailableNote);
      assert.doesNotMatch(card.text, /NaN|Infinity/);
    }
  }
});

test('both fractions retain all 18 digits from numeric-string counts', async () => {
  for (const [reached, total] of [
    ['12', '20'],
    ['123456789012345678', '246913578024691356'],
    ['0', '999999999999999999'],
  ]) {
    const { cards } = await render({ kpis: { reach: ready(reached, total), trifecta: ready(reached, total) } });
    assert.equal(cards[0].value, `${reached} / ${total}`);
    assert.equal(cards[1].value, `${reached} / ${total}`);
    assert.match(cards[1].text, new RegExp(`${reached}\\s*\\/\\s*${total}`));
  }
});

test('existing and newly enabled non-Medical profiles can see the KPI cards without a name allowlist', async () => {
  for (const profile of ['Commercial Profile', 'KPH-CTAM Manager', 'KPH-Key Account Director', 'Market Access Profile',
    'System Administrator', 'Regional Operations', 'Custom Org Profile', 'Support User']) {
    const { cards } = await render({ kpis: { reach: ready(1, 2), trifecta: ready(1, 2) } }, profile);
    assert.equal(cards.length, 4, profile);
    assert.equal(cards[0].heading, 'Reach to MM CART Treaters');
    assert.equal(cards[1].heading, '“Trifecta” message to MM CAR T treaters');
  }
});

test('Medical, unknown, and unresolved profiles do not render the KPI section', async () => {
  for (const profile of ['Medical Profile', 'KPH-Medical Science Liaison', 'Unknown Profile', '', null]) {
    const { html, cards, text } = await render({
      kpis: { reach: ready(1, 2), trifecta: ready(1, 2) },
      milestones: { mmCertificationDate: '2026-11-16', firstMmAphDate: '2027-02-10' },
    }, profile);
    assert.equal(cards.length, 0, String(profile));
    assert.doesNotMatch(html, /class="plc-dashboard"|aria-label="Post-launch KPIs"/);
    assert.match(html, /aria-label="Account checklist"/);
    assert.doesNotMatch(text, /Reach to MM|Trifecta|50%|1\s*\/\s*2/i);
  }
});

test('blank and zero KPI values display zero counts without treating successful reads as unavailable', async () => {
  for (const blank of [null, '', '  ', 0]) {
    const { cards } = await render({ kpis: { reach: ready(blank, 20), trifecta: ready(blank, 20) } });
    assert.equal(cards[0].value, '0 / 20');
    assert.equal(cards[1].value, '0 / 20');
    assert.match(cards[1].text, /0\s*\/\s*20/);
    assert.doesNotMatch(cards.map((card) => card.text).join(' '), /KPI unavailable|KPI not provided/);
  }
  const { cards } = await render({ kpis: { reach: ready(12, null), trifecta: ready(7, null) } });
  assert.equal(cards[0].value, '12 / 0');
  assert.equal(cards[1].value, '7 / 0');
  assert.match(cards[1].text, /7\s*\/\s*0/);
});

test('checklist due dates are read-only, blank when missing, and highlight only overdue incomplete items', async () => {
  const today = new Date();
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const dates = [
    ['Past incomplete', '2000-01-01', 'Not Started', true],
    ['Past completed', '2000-01-01', 'Completed', false],
    ['Due today', localToday, 'Not Started', false],
    ['Future', '2099-01-01', 'Not Started', false],
    ['Missing date', null, 'Not Started', false],
  ];
  const { html } = await render({ checklistItems: dates.map(([description, dueDate, status], index) => ({
    id: String(index), accountId: '001000000000001', description, dueDate, status,
    functionName: 'Commercial/Market Access', accountable: 'CTAM', comments: '',
  })) });
  const body = html.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/)?.[1] || '';
  const rows = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((match) => match[1]);
  assert.equal(rows.length, dates.length);
  for (const [description, dueDate, , overdue] of dates) {
    const row = rows.find((markup) => markup.includes(description));
    const cell = row.match(/<td data-label="Due Date" class="([^"]*)">([\s\S]*?)<\/td>/);
    assert.ok(cell, description);
    assert.equal(cell[1].includes('is-overdue'), overdue, description);
    assert.doesNotMatch(cell[2], /input|select|textarea|button/);
    if (dueDate === null) assert.equal(textContent(cell[2]), '');
    else assert.match(textContent(cell[2]), /^\d{2}-\d{2}-\d{4}(?: \(Overdue\))?$/);
    assert.equal(cell[2].includes('(Overdue)'), overdue, description);
  }
});

test('Gold preview keeps certification read-only and retains calculated checklist dates', async () => {
  const data = {
    accountId: '001000000000001',
    milestones: { mmCertificationDate: '2027-01-04' },
    checklistItems: [{
      id: 'awareness', functionName: 'Commercial/Market Access',
      description: 'Account Awareness of Kite Konnect Offerings',
      status: 'Not Started', comments: '', dueDate: '2027-02-03',
    }],
  };
  const { html, cards, text } = await render(data);
  assert.equal(cards.find((card) => card.heading === 'MM Certification Date').value, '01-04-2027');
  assert.doesNotMatch(html, /type="date"/);
  assert.doesNotMatch(text, /Preview MM Certification Date|Gold preview|Reset/);
  assert.match(html, /data-label="Due Date"[^>]*>02-03-2027/);
});

test('pending dates explain certification, are not overdue, and leave status and 255-character comments editable', async () => {
  const { html, cards } = await render({ checklistItems: [{
    id: 'pending', accountId: '001000000000001', description: 'Validate Formulary Inclusion',
    functionName: 'Commercial/Market Access', status: 'Not Started', comments: 'Working on it',
    dueDate: '2000-01-01', dueDatePendingCertification: true,
  }], milestones: { firstMmAphDate: '2027-02-10', firstMmAphDateStatus: 'ready' } });
  const cell = html.match(/<td data-label="Due Date"[^>]*>([\s\S]*?)<\/td>/)[1];
  assert.equal(textContent(cell), 'Due date pending certification date');
  assert.doesNotMatch(cell, /Overdue|2000/);
  assert.doesNotMatch(html, /is-overdue/);
  assert.match(html, /maxlength="255"/i);
  assert.doesNotMatch(html, /<select[^>]*disabled|<textarea[^>]*disabled/);
  const aph = cards.find((card) => card.heading === '1st APH (MM only)');
  assert.equal(aph.value, '02-10-2027');
  assert.match(aph.markup, /<span class="plc-metric-qualifier">\(MM only\)<\/span>/);
  const blank = await render({ milestones: { firstMmAphDate: null, firstMmAphDateStatus: 'ready' } });
  assert.equal(blank.cards.find((card) => card.heading === '1st APH (MM only)').value, '—');
  const failed = await render({ milestones: { firstMmAphDate: null, firstMmAphDateStatus: 'unavailable' } });
  assert.match(failed.cards.find((card) => card.heading === '1st APH (MM only)').text, /date unavailable/);
});
