import { collectStyles, dedupeSorted, pxToNumber, quantize, toHex } from './utils.js';
function normalizeColorList(styles) {
    const colors = [];
    styles.forEach((s) => {
        [s.background, s.border, s.color, s.boxShadow].forEach((c) => {
            if (!c)
                return;
            const parts = c.split(/,|\/|\s+/).filter(Boolean);
            parts.forEach((p) => colors.push(toHex(p)));
        });
    });
    return dedupeSorted(colors).filter((c) => c.length > 0 && c !== 'none');
}
function normalizeSpacing(styles) {
    const values = [];
    styles.forEach((s) => {
        Object.values(s.margin).forEach((v) => {
            const n = pxToNumber(v);
            if (n !== undefined)
                values.push(quantize(n));
        });
        Object.values(s.padding).forEach((v) => {
            const n = pxToNumber(v);
            if (n !== undefined)
                values.push(quantize(n));
        });
        const gap = pxToNumber(s.gap);
        if (gap !== undefined)
            values.push(quantize(gap));
    });
    const deduped = dedupeSorted(values).filter((v) => v > 0);
    return deduped.sort((a, b) => a - b);
}
function normalizeRadii(styles) {
    const values = [];
    styles.forEach((s) => {
        const r = pxToNumber(s.borderRadius);
        if (r !== undefined)
            values.push(quantize(r));
    });
    const deduped = dedupeSorted(values).filter((v) => v >= 0);
    return deduped.sort((a, b) => a - b);
}
function normalizeShadows(styles) {
    const values = [];
    styles.forEach((s) => {
        if (s.boxShadow && s.boxShadow !== 'none')
            values.push(s.boxShadow.trim());
    });
    return dedupeSorted(values);
}
function normalizeTypography(styles) {
    const families = [];
    const sizes = [];
    const weights = [];
    styles.forEach((s) => {
        if (s.fontFamily)
            families.push(s.fontFamily.split(',')[0].replace(/"|'/g, '').trim());
        const size = pxToNumber(s.fontSize);
        if (size !== undefined)
            sizes.push(Math.round(size * 10) / 10);
        const weight = Number(s.fontWeight);
        if (!Number.isNaN(weight))
            weights.push(weight);
    });
    return {
        families: dedupeSorted(families),
        scale: dedupeSorted(sizes).sort((a, b) => a - b),
        weights: dedupeSorted(weights).sort((a, b) => a - b),
    };
}
export function deriveDesignTokens(root) {
    const styles = collectStyles(root);
    const colors = normalizeColorList(styles);
    const typography = normalizeTypography(styles);
    const spacing = normalizeSpacing(styles);
    const radii = normalizeRadii(styles);
    const shadows = normalizeShadows(styles);
    const semanticColors = {};
    if (colors.length > 0)
        semanticColors['primary'] = colors[0];
    if (colors.length > 1)
        semanticColors['secondary'] = colors[1];
    if (colors.length > 2)
        semanticColors['accent'] = colors[2];
    return {
        colors: {
            palette: colors,
            semantic: semanticColors,
        },
        typography,
        spacing,
        radii,
        shadows,
    };
}
