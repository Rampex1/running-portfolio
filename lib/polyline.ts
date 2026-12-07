// Google encoded polyline (https://developers.google.com/maps/documentation/utilities/polylinealgorithm).
export function encode(points: [number, number][], precision = 5): string {
  const f = 10 ** precision;
  let out = '';
  let pLat = 0;
  let pLon = 0;
  const num = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) (out += String.fromCharCode((0x20 | (n & 0x1f)) + 63)), (n >>>= 5);
    out += String.fromCharCode(n + 63);
  };
  for (const [lat, lon] of points) {
    const a = Math.round(lat * f);
    const b = Math.round(lon * f);
    num(a - pLat);
    num(b - pLon);
    pLat = a;
    pLon = b;
  }
  return out;
}

export function decode(str: string, precision = 5): [number, number][] {
  const f = 10 ** precision;
  const out: [number, number][] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const num = () => {
    let shift = 0;
    let result = 0;
    let b: number;
    do (b = str.charCodeAt(i++) - 63), (result |= (b & 0x1f) << shift), (shift += 5);
    while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < str.length) {
    lat += num();
    lon += num();
    out.push([lat / f, lon / f]);
  }
  return out;
}
