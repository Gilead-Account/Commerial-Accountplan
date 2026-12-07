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
const render = async (data = {}, profile = 'Commercial Profile') => {
  const { default: PostCallExecution } = await loadPage();
  const html = renderToStaticMarkup(React.createElement(PostCallExecution, {
    data, currentUserProfileName: profile, onItemChange() {},
  }));
  return { html, cards: cardsIn(html), text: textContent(html) };
};
const ready = (reached, total) => ({ status: 'ready', reached, total });
const unavailableNote = /unavailable|awaiting|pending/i;

test('dashboard restores both original business headings and retains the two milestone cards without resources', async () => {
  const { html, cards, text } = await render({
    kpis: { reach: ready(12, 20), trifecta: ready(7, 20) },
    milestones: { mmCertificationDate: '2026-11-16' },
  });
  assert.deepEqual(cards.map(({ heading }) => heading), [
    'Reach to MM CAR T treaters', '“Trifecta” message to MM CAR T treaters',
    'MM Certification Date', '1st Aph',
  ]);
  assert.equal(cards[0].value, '12 / 20');
  assert.equal(cards[1].value, '35%');
  assert.match(cards[1].text, /7\s*\/\s*20/);
  assert.equal(cards[2].value, '11-16-2026');
  assert.equal(cards[3].value, '—');
  assert.match(cards[3].text, /pending/i);
  assert.doesNotMatch(text, /Account KPI|Interaction KPI|Guidance.*Resources|Work in Progress/i);
  assert.doesNotMatch(html, /plc-resources/);
});

test('Trifecta displays a percentage rounded to at most one decimal and keeps its distinct-HCP counts visible', async () => {
  for (const [reached, total, percentage] of [[1, 3, '33.3%'], [2, 3, '66.7%'], [20, 20, '100%']]) {
    const { cards } = await render({ kpis: { reach: ready(reached, total), trifecta: ready(reached, total) } });
    assert.equal(cards[0].value, `${reached} / ${total}`);
    assert.equal(cards[1].value, percentage);
    assert.match(cards[1].text, new RegExp(`${reached}\\s*\\/\\s*${total}`));
  }
});

test('zero reached remains a valid count and zero percent when eligible HCPs exist', async () => {
  const { cards } = await render({ kpis: { reach: ready(0, 20), trifecta: ready(0, 20) } });
  assert.equal(cards[0].value, '0 / 20');
  assert.equal(cards[1].value, '0%');
  assert.match(cards[1].text, /0\s*\/\s*20/);
  assert.doesNotMatch(cards[0].text + cards[1].text, unavailableNote);
});

test('an empty eligible population shows 0 / 0 without inventing a Trifecta percentage', async () => {
  const { cards } = await render({ kpis: { reach: ready(0, 0), trifecta: ready(0, 0) } });
  assert.equal(cards[0].value, '0 / 0');
  assert.equal(cards[1].value, '—');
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

test('invalid ratios cannot become reach counts or percentages', async () => {
  for (const [reached, total] of [[-1, 2], [0.5, 2], [2, 1], [1, 0], [0, -1], [1, 2.5], [NaN, 2], [1, Infinity]]) {
    const { cards } = await render({ kpis: { reach: ready(reached, total), trifecta: ready(reached, total) } });
    for (const card of cards.slice(0, 2)) {
      assert.equal(card.value, '—', `Invalid ratio ${reached} / ${total} must not display a computed result`);
      assert.match(card.text, unavailableNote);
      assert.doesNotMatch(card.text, /NaN|Infinity/);
    }
  }
});

test('numeric-string counts retain all 18 digits and compute the percentage without precision loss', async () => {
  for (const [reached, total, percentage] of [
    ['12', '20', '60%'],
    ['123456789012345678', '246913578024691356', '50%'],
    ['0', '999999999999999999', '0%'],
  ]) {
    const { cards } = await render({ kpis: { reach: ready(reached, total), trifecta: ready(reached, total) } });
    assert.equal(cards[0].value, `${reached} / ${total}`);
    assert.equal(cards[1].value, percentage);
    assert.match(cards[1].text, new RegExp(`${reached}\\s*\\/\\s*${total}`));
  }
});

test('Commercial and Market Access profiles can see both qualified KPI cards', async () => {
  for (const profile of ['Commercial Profile', 'KPH-CTAM Manager', 'KPH-Key Account Director', 'Market Access Profile']) {
    const { cards } = await render({ kpis: { reach: ready(1, 2), trifecta: ready(1, 2) } }, profile);
    assert.equal(cards.length, 4, profile);
    assert.equal(cards[0].heading, 'Reach to MM CAR T treaters');
    assert.equal(cards[1].heading, '“Trifecta” message to MM CAR T treaters');
  }
});

test('Medical, unknown, and unresolved profiles do not render commercial KPI cards', async () => {
  for (const profile of ['Medical Profile', 'KPH-Medical Science Liaison', 'Unknown Profile', '', null]) {
    const { cards, text } = await render({
      kpis: { reach: ready(1, 2), trifecta: ready(1, 2) },
      milestones: { mmCertificationDate: '2026-11-16', firstApheresis: false },
    }, profile);
    assert.deepEqual(cards.map(({ heading }) => heading), ['MM Certification Date', '1st Aph'], String(profile));
    assert.equal(cards[0].value, '11-16-2026');
    assert.equal(cards[1].value, 'No');
    assert.doesNotMatch(text, /Reach to MM|Trifecta|50%|1\s*\/\s*2/i);
  }
});
