// M7 design tokens (src/styles/tokens.css): WCAG contrast for the light and the dark scheme, from the CSS text itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type RGB = [number, number, number]; // sRGB channels, 0-255

// ---------- colour maths ----------

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const encode = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

// OKLCH -> OKLab -> LMS -> linear sRGB (clipped to the gamut by clamping) -> sRGB.
function oklch(L: number, C: number, H: number): RGB {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return lin.map((x) => 255 * encode(clamp(x))) as RGB;
}

function parseColor(value: string): RGB {
  const v = value.trim().toLowerCase();
  let m = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m) {
    const hex = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
  }
  m = v.match(/^rgba?\(\s*([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*,\s*|\s+)([\d.]+)\s*(?:[,/][^)]*)?\)$/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  m = v.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/[^)]*)?\)$/);
  if (m) return oklch(m[2] ? Number(m[1]) / 100 : Number(m[1]), Number(m[3]), Number(m[4]));
  throw new Error(`unsupported colour: ${value}`);
}

const channel = (c: number) => {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: RGB) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// ---------- CSS parsing ----------

// Top-level rules of a stylesheet (comments removed): selector/at-rule prelude and the body between its braces.
function rules(css: string): { prelude: string; body: string }[] {
  const out: { prelude: string; body: string }[] = [];
  let depth = 0;
  let start = 0;
  let open = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{' && depth++ === 0) open = i;
    else if (css[i] === '}' && --depth === 0) {
      out.push({ prelude: css.slice(start, open).replace(/^[\s\S]*;/, '').trim(), body: css.slice(open + 1, i) });
      start = i + 1;
    }
  }
  return out;
}

const decls = (body: string): Record<string, string> =>
  Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g)].map((m) => [m[1]!, m[2]!]));

function schemes(css: string) {
  const top = rules(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  const light = top.find((r) => r.prelude === ':root');
  const media = top.find((r) => /^@media\b.*prefers-color-scheme\s*:\s*dark/.test(r.prelude));
  const dark = media && rules(media.body).find((r) => r.prelude === ':root');
  return { light: light && decls(light.body), dark: dark && decls(dark.body) };
}

// Follows var(--x) (and var(--x, fallback)) through the given declarations.
function resolve(tokens: Record<string, string>, name: string, seen: string[] = []): RGB {
  assert.ok(!seen.includes(name), `var() cycle: ${[...seen, name].join(' -> ')}`);
  const value = tokens[name];
  assert.ok(value !== undefined, `${name} is not defined`);
  const ref = value.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/);
  if (!ref) return parseColor(value);
  if (tokens[ref[1]!] === undefined && ref[2] !== undefined) return parseColor(ref[2]);
  return resolve(tokens, ref[1]!, [...seen, name]);
}

// ---------- parser unit tests ----------

test('contrast: #fff on #000 is 21', () => {
  assert.equal(contrast(parseColor('#fff'), parseColor('#000000')), 21);
});

test('parseColor: rgb() with spaces or commas', () => {
  assert.deepEqual(parseColor('rgb(10 20 30)'), [10, 20, 30]);
  assert.deepEqual(parseColor('rgb(10, 20, 30)'), [10, 20, 30]);
});

test('parseColor: oklch(100% 0 0) is white', () => {
  parseColor('oklch(100% 0 0)').forEach((c) => assert.ok(Math.abs(c - 255) < 0.5, String(c)));
});

test('parseColor: oklch(0 0 0) is black', () => {
  assert.deepEqual(parseColor('oklch(0 0 0)'), [0, 0, 0]);
});

test('parseColor: oklch(0.6279 0.2577 29.23) is sRGB red within 2 per channel', () => {
  const got = parseColor('oklch(0.6279 0.2577 29.23 / 0.5)');
  [255, 0, 0].forEach((want, i) => assert.ok(Math.abs(got[i]! - want) <= 2, `${got}`));
});

test('parseColor: out-of-gamut oklch is clamped into 0-255', () => {
  parseColor('oklch(70% 0.4 145)').forEach((c) => assert.ok(c >= 0 && c <= 255, String(c)));
});

test('schemes: light is the top-level :root, dark the :root in the dark media query; var() resolves', () => {
  const css = `/* :root { --bg: #f00; } */
    @media (prefers-reduced-motion: reduce) { :root { --bg: #0f0; } }
    :root { --white: #fff; --bg: var(--white); --text: #000; }
    @media (prefers-color-scheme: dark) { :root { --bg: #000; --text: var(--white); } }`;
  const { light, dark } = schemes(css);
  assert.deepEqual(resolve(light!, '--bg'), [255, 255, 255]);
  assert.deepEqual(resolve({ ...light, ...dark }, '--text'), [255, 255, 255]);
  assert.deepEqual(resolve({ ...light, ...dark }, '--bg'), [0, 0, 0]);
});

// ---------- tokens.css ----------

const file = fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url));
const css = existsSync(file) ? readFileSync(file, 'utf8') : '';
const { light, dark } = schemes(css);
const REQUIRED = ['--bg', '--surface', '--text', '--text-muted', '--accent'];

test('src/styles/tokens.css exists', () => {
  assert.ok(existsSync(file), 'src/styles/tokens.css is missing');
});

test('tokens.css has a light :root block and a dark :root inside @media (prefers-color-scheme: dark)', () => {
  assert.ok(light, 'no top-level :root block');
  assert.ok(dark, 'no :root block inside @media (prefers-color-scheme: dark)');
});

// In dark mode both :root blocks apply, the dark one winning, so var() in the dark block may name a light-block token.
const SCHEMES = { light: () => light!, dark: () => ({ ...light, ...dark }) };

for (const [scheme, block] of [['light', () => light], ['dark', () => dark]] as const) {
  test(`${scheme} scheme declares ${REQUIRED.join(', ')}`, () => {
    const b = block();
    assert.ok(b, `no ${scheme} :root block`);
    for (const t of REQUIRED) assert.ok(t in b, `${scheme} lacks ${t}`);
  });
}

for (const [scheme, tokens] of Object.entries(SCHEMES)) {
  const pair = (fg: string, bg: string, min: number) =>
    test(`${scheme}: ${fg} on ${bg} has contrast >= ${min}`, () => {
      assert.ok(light && dark, 'tokens.css lacks a scheme block');
      const t = tokens();
      const ratio = contrast(resolve(t, fg), resolve(t, bg));
      assert.ok(ratio >= min, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    });
  for (const fg of ['--text', '--text-muted']) for (const bg of ['--bg', '--surface']) pair(fg, bg, 4.5);
  pair('--accent', '--bg', 3);
  if (light && dark && '--accent-text' in tokens()) for (const bg of ['--bg', '--surface']) pair('--accent-text', bg, 4.5);
}

// ---- Review fixes (M7) ----
// The accent is used as small text (PR times, the active nav item), so it needs text contrast, not just 3:1.
for (const [scheme, tokens] of Object.entries(SCHEMES)) {
  test(`${scheme}: --accent is text-contrast (≥ 4.5) on --bg and --surface`, () => {
    const t = tokens();
    for (const bg of ['--bg', '--surface']) {
      const ratio = contrast(resolve(t, '--accent'), resolve(t, bg));
      assert.ok(ratio >= 4.5, `${scheme} --accent on ${bg} is ${ratio.toFixed(2)}`);
    }
  });
}

// ---- Redesign (Night Track, 2026-12-07) ----
// The brand field carries white text (the lane numbers); the three pace zones are graphics (WCAG 1.4.11: 3:1) and must
// stay distinguishable from each other in both schemes.
const BRAND = ['--brand', '--on-brand', '--on-brand-muted'];
const ZONES = ['--zone-easy', '--zone-steady', '--zone-race'];
for (const [scheme, tokens] of Object.entries(SCHEMES)) {
  test(`${scheme}: declares ${[...BRAND, ...ZONES].join(', ')}`, () => {
    const t = tokens();
    for (const name of [...BRAND, ...ZONES]) assert.ok(name in t, `${scheme} lacks ${name}`);
  });
  test(`${scheme}: --on-brand and --on-brand-muted reach 4.5:1 on --brand`, () => {
    const t = tokens();
    for (const fg of ['--on-brand', '--on-brand-muted']) {
      const ratio = contrast(resolve(t, fg), resolve(t, '--brand'));
      assert.ok(ratio >= 4.5, `${scheme} ${fg} on --brand is ${ratio.toFixed(2)}`);
    }
  });
  test(`${scheme}: each zone colour reaches 3:1 on --bg and --surface`, () => {
    const t = tokens();
    for (const z of ZONES) for (const bg of ['--bg', '--surface']) {
      const ratio = contrast(resolve(t, z), resolve(t, bg));
      assert.ok(ratio >= 3, `${scheme} ${z} on ${bg} is ${ratio.toFixed(2)}`);
    }
  });
  test(`${scheme}: the zone colours are far apart (RGB distance ≥ 90)`, () => {
    const t = tokens();
    const c = ZONES.map((z) => resolve(t, z));
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
      const d = Math.hypot(...c[i]!.map((v, k) => v - c[j]![k]!));
      assert.ok(d >= 90, `${scheme} ${ZONES[i]} vs ${ZONES[j]}: ${d.toFixed(0)}`);
    }
  });
}

// ---- Redesign (Race Bib, 2026-12-08) ----
// The bib is Tyvek white in both schemes, with its own ink; a new record's band carries white text in both schemes.
for (const [scheme, tokens] of Object.entries(SCHEMES)) {
  test(`${scheme}: --bib-ink and --bib-muted reach 4.5:1 on --bib; white reaches 4.5:1 on --record`, () => {
    const t = tokens();
    for (const fg of ['--bib-ink', '--bib-muted']) assert.ok(contrast(resolve(t, fg), resolve(t, '--bib')) >= 4.5, `${scheme} ${fg} on --bib`);
    assert.ok(contrast([255, 255, 255], resolve(t, '--record')) >= 4.5, `${scheme} white on --record`);
    for (const fg of ['--on-ink', '--on-ink-muted']) assert.ok(contrast(resolve(t, fg), resolve(t, '--ink')) >= 4.5, `${scheme} ${fg} on --ink`);
  });
}
