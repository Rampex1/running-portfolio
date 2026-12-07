export function yyyymmdd(date: Date, timeZone = 'America/Toronto'): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}${get('month')}${get('day')}`;
}

// Structure only, never values: safe to print in CI logs.
export function describeShape(value: unknown): unknown {
  if (Array.isArray(value)) return { type: 'array', length: value.length, items: value.length ? describeShape(value[0]) : null };
  if (value === null) return { type: 'null' };
  if (typeof value === 'string') return { type: 'string', length: value.length, looksLikeUrl: /^https?:\/\//i.test(value) };
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, describeShape(v)]));
  return { type: typeof value };
}

// FIT file header: byte 0 = header size (12 or 14), bytes 4..7 = data size (uint32 LE), bytes 8..11 = ".FIT".
export function fitHeaderInfo(buf: Uint8Array): { valid: boolean; dataSize?: number } {
  if (buf.length < 12 || (buf[0] !== 12 && buf[0] !== 14)) return { valid: false };
  if (String.fromCharCode(buf[8], buf[9], buf[10], buf[11]) !== '.FIT') return { valid: false };
  return { valid: true, dataSize: new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(4, true) };
}

export function sportCodes(text: string): number[] {
  return [...new Set([...text.matchAll(/Sport\((\d+)\)/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
}
