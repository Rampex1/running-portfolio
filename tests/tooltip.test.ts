// M8 chart tooltip (src/scripts/tooltip.ts): tipText finds the <title> of the chart mark under the pointer. Tested on a
// tiny fake DOM (tagName, parentElement, children, textContent, classList), the only shape the function reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tipText } from '../src/scripts/tooltip.ts';

type El = { tagName: string; parentElement: El | null; children: El[]; text: string; readonly textContent: string; classList: { contains(c: string): boolean } };

// el('rect', ['bar'], el('title', [], '8.0 km')) — children get their parentElement set; a string is the element's own text.
function el(tagName: string, classes: string[] = [], ...kids: (El | string)[]): El {
  const node: El = {
    tagName,
    parentElement: null,
    children: [],
    text: '',
    get textContent() {
      return this.text + this.children.map((c) => c.textContent).join('');
    },
    classList: { contains: (c: string) => classes.includes(c) },
  };
  for (const k of kids) {
    if (typeof k === 'string') node.text += k;
    else {
      k.parentElement = node;
      node.children.push(k);
    }
  }
  return node;
}

const TIP = 'Mon 7 Dec 2026 · 8.0 km';

test('a rect inside g.chart with a <title> child gives the title text', () => {
  const rect = el('rect', [], el('title', [], TIP));
  el('svg', [], el('g', ['chart'], rect));
  assert.equal(tipText(rect), TIP);
});

test('a <title> target gives its own text', () => {
  const title = el('title', [], TIP);
  el('g', ['chart'], el('rect', [], title));
  assert.equal(tipText(title), TIP);
});

test('the title tag name is matched case-insensitively', () => {
  const title = el('TITLE', [], TIP);
  const rect = el('rect', [], title);
  el('figure', ['chart'], rect);
  assert.equal(tipText(title), TIP);
  assert.equal(tipText(rect), TIP);
});

test('a target nested inside a mark gives the mark title', () => {
  const span = el('SPAN', [], 'inner');
  el('g', ['chart'], el('rect', [], el('title', [], TIP), span));
  assert.equal(tipText(span), TIP);
});

test('the nearest titled ancestor wins over a titled grandparent', () => {
  const rect = el('rect', [], el('title', [], 'near'));
  el('g', ['chart'], el('g', [], el('title', [], 'far'), rect));
  assert.equal(tipText(rect), 'near');
});

test('an element that is not under .chart gives null, even with a title', () => {
  const rect = el('rect', [], el('title', [], TIP));
  el('svg', ['other'], el('g', [], rect));
  assert.equal(tipText(rect), null);
});

test('an element under .chart with no title on the way up gives null (the .chart title itself is not used)', () => {
  const rect = el('rect', []);
  el('figure', ['chart'], el('title', [], 'chart title'), el('g', [], rect));
  assert.equal(tipText(rect), null);
});

test('null gives null', () => {
  assert.equal(tipText(null), null);
});
