// M8 review fix: install() on a fake document, replaying the real touch sequence
// (pointerover → pointerdown → pointerup → pointerout with relatedTarget null) and the mouse sequence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { install } from '../src/scripts/tooltip.ts';

type El = {
  tagName: string; parentElement: El | null; children: El[]; textContent: string | null; hidden?: boolean;
  className?: string; style: Record<string, string>; offsetWidth: number; offsetHeight: number;
  classList: { contains(c: string): boolean };
  append(c: El): void; prepend(c: El): void; remove(): void; contains(n: El): boolean; setAttribute(): void; closest(sel: string): El | null;
};
function el(tagName: string, cls = '', text: string | null = null): El {
  const e: El = {
    tagName, parentElement: null, children: [], textContent: text, style: {}, offsetWidth: 100, offsetHeight: 20,
    classList: { contains: (c) => cls.split(' ').includes(c) },
    append(c) { c.parentElement = e; e.children.push(c); },
    prepend(c) { c.parentElement = e; e.children.unshift(c); },
    remove() { const p = e.parentElement; if (p) p.children = p.children.filter((x) => x !== e); e.parentElement = null; },
    contains(n) { for (let x: El | null = n; x; x = x.parentElement) if (x === e) return true; return false; },
    setAttribute() {},
    closest(sel) { for (let x: El | null = e; x; x = x.parentElement) if (x.classList.contains(sel.slice(1))) return x; return null; },
  };
  return e;
}

function setup() {
  const body = el('body');
  const chart = el('figure', 'chart');
  const rect = el('rect');
  rect.append(el('title', '', 'Mon 7 Dec 2026 · 8.0 km'));
  chart.append(rect);
  const outside = el('p');
  body.append(chart);
  body.append(outside);
  const handlers: Record<string, ((e: object) => void)[]> = {};
  const doc = {
    body, documentElement: { clientWidth: 360 },
    createElement: (t: string) => el(t),
    addEventListener: (type: string, h: (e: object) => void) => (handlers[type] ??= []).push(h),
  };
  install(doc as unknown as Document);
  const tip = body.children.at(-1)!;
  const fire = (type: string, e: object) => handlers[type]?.forEach((h) => h({ clientX: 100, clientY: 100, ...e }));
  return { rect, outside, tip, fire };
}

test('a touch tap keeps the tooltip after the finger lifts, and a tap elsewhere hides it', () => {
  const { rect, outside, tip, fire } = setup();
  fire('pointerover', { target: rect, pointerType: 'touch' });
  fire('pointerdown', { target: rect, pointerType: 'touch' });
  fire('pointerout', { target: rect, pointerType: 'touch', relatedTarget: null });
  assert.equal(tip.hidden, false);
  assert.equal(tip.textContent, 'Mon 7 Dec 2026 · 8.0 km');
  assert.equal(rect.children.length, 0, 'the native <title> is lifted while ours shows');
  fire('pointerdown', { target: outside, pointerType: 'touch' });
  assert.equal(tip.hidden, true);
  assert.equal(rect.children[0]?.textContent, 'Mon 7 Dec 2026 · 8.0 km', 'the <title> is restored');
});

test('a mouse leaving the chart hides the tooltip; Escape and scroll hide it too', () => {
  const { rect, outside, tip, fire } = setup();
  fire('pointerover', { target: rect, pointerType: 'mouse' });
  assert.equal(tip.hidden, false);
  fire('pointerout', { target: rect, pointerType: 'mouse', relatedTarget: outside });
  assert.equal(tip.hidden, true);
  fire('pointerover', { target: rect, pointerType: 'mouse' });
  fire('keydown', { key: 'Escape' });
  assert.equal(tip.hidden, true);
  fire('pointerover', { target: rect, pointerType: 'mouse' });
  fire('scroll', {});
  assert.equal(tip.hidden, true);
  assert.equal(rect.children.length, 1);
});

test('near the top edge the tooltip goes below the pointer, and it never leaves the screen sideways', () => {
  const { rect, tip, fire } = setup();
  fire('pointerdown', { target: rect, pointerType: 'touch', clientX: 355, clientY: 10 });
  const [x, y] = tip.style.transform!.match(/-?[\d.]+/g)!.map(Number);
  assert.ok(y! > 10, `y ${y}`);
  assert.ok(x! >= 8 && x! + tip.offsetWidth <= 352, `x ${x}`);
});
