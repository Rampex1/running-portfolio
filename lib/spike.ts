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
  return [...new Set([...text.matchAll(/Sport(?:\((\d+)\)|Type: (\d+))/g)].map((m) => Number(m[1] ?? m[2])))].sort((a, b) => a - b);
}

// querySportRecords returns its text JSON-encoded (double-encoded); decode once if so.
export function unwrapText(text: string): string {
  if (!text.startsWith('"')) return text;
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === 'string' ? v : text;
  } catch {
    return text;
  }
}

export function listEntries(text: string): { labelId: string; sportType: number }[] {
  return [...text.matchAll(/LabelId: (\d+) \| SportType: (\d+)/g)].map((m) => ({ labelId: m[1], sportType: Number(m[2]) }));
}

// downloadActivityFitFiles returns the FIT as a base64 MCP resource blob.
export function fitBlob(result: unknown): Uint8Array | null {
  const content = (result as { content?: { type?: string; resource?: { blob?: unknown } }[] } | null)?.content ?? [];
  const blob = content.find((c) => c.type === 'resource' && typeof c.resource?.blob === 'string')?.resource?.blob as string | undefined;
  return blob ? new Uint8Array(Buffer.from(blob, 'base64')) : null;
}
