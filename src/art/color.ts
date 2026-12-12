// Colour helpers: hex <-> Oklab, ramps built in Oklab (pixelcore style: whole steps, hue drift, shared darks).

export type Hex = number;
export type Ramp = readonly Hex[];

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklab(hex: Hex): [number, number, number] {
  const r = toLin(((hex >> 16) & 255) / 255);
  const g = toLin(((hex >> 8) & 255) / 255);
  const b = toLin((hex & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToHex([L, A, B]: readonly number[]): Hex {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const q = (v: number) => Math.max(0, Math.min(255, Math.round(toSrgb(Math.max(0, Math.min(1, v))) * 255)));
  return (q(r) << 16) | (q(g) << 8) | q(b);
}

/** A ramp of n colours dark to light, through the anchors, interpolated in Oklab. */
export function rampFrom(anchors: readonly Hex[], n: number): Ramp {
  const labs = anchors.map(hexToOklab);
  const out: Hex[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (labs.length - 1);
    const k = Math.min(labs.length - 2, Math.floor(t));
    const f = t - k;
    const a = labs[k];
    const b = labs[k + 1];
    out.push(oklabToHex([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]));
  }
  return out;
}

export const rampAt = (ramp: Ramp, step: number): Hex => ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(step)))];

/** ImageData word (little endian ABGR) for an opaque hex colour. */
export const word = (hex: Hex): number =>
  (0xff000000 | ((hex & 255) << 16) | (hex & 0xff00) | ((hex >> 16) & 255)) >>> 0;

export const rgbHex = (r: number, g: number, b: number): Hex =>
  (Math.max(0, Math.min(255, Math.round(r))) << 16) | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(b)));

/** Lighten (f > 0) or darken (f < 0) a colour by a share. */
export function shade(hex: Hex, f: number): Hex {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  if (f >= 0) return rgbHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
  return rgbHex(r * (1 + f), g * (1 + f), b * (1 + f));
}

export const mixHex = (a: Hex, b: Hex, t: number): Hex =>
  rgbHex(
    ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t,
    ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t,
    (a & 255) + ((b & 255) - (a & 255)) * t,
  );

export const css =(hex: Hex): string => '#' + hex.toString(16).padStart(6, '0');
