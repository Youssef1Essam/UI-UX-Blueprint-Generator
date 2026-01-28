import { LayoutNode, StyleSnapshot } from './types.js';

export function nowIso() {
  return new Date().toISOString();
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sortRecord<T>(input: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(input).sort(([a], [b]) => a.localeCompare(b)));
}

export function sortArray<T>(arr: T[], compare?: (a: T, b: T) => number): T[] {
  return [...arr].sort(compare ?? ((a, b) => (String(a) > String(b) ? 1 : -1)));
}

export function pxToNumber(value?: string): number | undefined {
  if (!value) return undefined;
  const match = value.match(/(-?\d*\.?\d+)/);
  if (!match) return undefined;
  return Number(match[1]);
}

export function collectStyles(root: LayoutNode): StyleSnapshot[] {
  const styles: StyleSnapshot[] = [];
  const walk = (node: LayoutNode) => {
    styles.push(node.styles);
    node.children.forEach(walk);
  };
  walk(root);
  return styles;
}

export function dedupeSorted<T>(arr: (T | undefined | null)[]): T[] {
  const set = new Set<T>();
  arr.forEach((v) => {
    if (v !== undefined && v !== null) set.add(v);
  });
  return Array.from(set);
}

export function toHex(color: string): string {
  // Normalize basic rgb/rgba/hex/hsl strings to hex when possible without DOM access.
  const trimmed = color.trim();
  if (/^#([0-9a-f]{3}){1,2}$/i.test(trimmed)) return trimmed.toLowerCase();
  const rgbMatch = trimmed.match(/rgba?\(([^)]+)\)/i);
  if (rgbMatch) {
    const parts = rgbMatch[1]
      .split(',')
      .slice(0, 3)
      .map((p) => {
        const n = Math.round(Number(p.trim()));
        return Math.max(0, Math.min(255, n));
      });
    if (parts.length === 3 && parts.every((p) => !Number.isNaN(p))) {
      return '#' + parts.map((p) => p.toString(16).padStart(2, '0')).join('');
    }
  }
  // Minimal hsl->hex support
  const hslMatch = trimmed.match(/hsla?\(([^)]+)\)/i);
  if (hslMatch) {
    const [h, s, l] = hslMatch[1]
      .split(',')
      .slice(0, 3)
      .map((v) => v.trim());
    const hue = Number(h);
    const sat = parseFloat(s) / 100;
    const lig = parseFloat(l) / 100;
    if (!Number.isNaN(hue) && !Number.isNaN(sat) && !Number.isNaN(lig)) {
      const c = (1 - Math.abs(2 * lig - 1)) * sat;
      const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
      const m = lig - c / 2;
      const [r1, g1, b1] =
        hue < 60
          ? [c, x, 0]
          : hue < 120
            ? [x, c, 0]
            : hue < 180
              ? [0, c, x]
              : hue < 240
                ? [0, x, c]
                : hue < 300
                  ? [x, 0, c]
                  : [c, 0, x];
      const to255 = (v: number) => Math.round((v + m) * 255);
      return (
        '#' + [to255(r1), to255(g1), to255(b1)].map((p) => p.toString(16).padStart(2, '0')).join('')
      );
    }
  }
  return trimmed;
}

export function quantize(value: number, step = 4): number {
  return Math.round(value / step) * step;
}

export function hashSignature(parts: (string | number | undefined)[]): string {
  return parts
    .filter((p) => p !== undefined)
    .map((p) => String(p).toLowerCase())
    .join('|');
}
