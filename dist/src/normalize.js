import { round2, sortArray, sortRecord } from './utils.js';
function roundLayout(node) {
    const children = node.children.map(roundLayout).sort((a, b) => a.id.localeCompare(b.id));
    return {
        ...node,
        bbox: {
            x: round2(node.bbox.x),
            y: round2(node.bbox.y),
            width: round2(node.bbox.width),
            height: round2(node.bbox.height),
        },
        children,
    };
}
export function normalizeBlueprint(blueprint) {
    const tokens = {
        colors: {
            palette: sortArray(blueprint.tokens.colors.palette),
            semantic: sortRecord(blueprint.tokens.colors.semantic),
        },
        typography: {
            families: sortArray(blueprint.tokens.typography.families),
            scale: sortArray(blueprint.tokens.typography.scale.map(round2), (a, b) => a - b),
            weights: sortArray(blueprint.tokens.typography.weights, (a, b) => a - b),
        },
        spacing: sortArray(blueprint.tokens.spacing.map(round2), (a, b) => a - b),
        radii: sortArray(blueprint.tokens.radii.map(round2), (a, b) => a - b),
        shadows: sortArray(blueprint.tokens.shadows),
    };
    const components = sortRecord(blueprint.components);
    const animations = sortRecord(blueprint.animations);
    const keyframes = sortRecord(Object.fromEntries(Object.entries(blueprint.keyframes || {}).map(([name, def]) => [
        name,
        {
            ...def,
            frames: [...def.frames].sort((a, b) => a.offset.localeCompare(b.offset)),
        },
    ])));
    const layoutTree = sortRecord(Object.fromEntries(Object.entries(blueprint.layoutTree).map(([vp, tree]) => [vp, roundLayout(tree)])));
    const states = sortRecord(Object.fromEntries(Object.entries(blueprint.states).map(([vp, record]) => [vp, sortRecord(record)])));
    const scrollEffects = sortRecord(Object.fromEntries(Object.entries(blueprint.scrollEffects).map(([vp, record]) => [vp, sortRecord(record)])));
    const breakpoints = sortRecord(blueprint.breakpoints);
    const interactions = sortArray(blueprint.interactions, (a, b) => {
        const keyA = `${a.sourceNodeId}|${a.targetNodeId}|${a.type}`;
        const keyB = `${b.sourceNodeId}|${b.targetNodeId}|${b.type}`;
        return keyA.localeCompare(keyB);
    });
    return {
        ...blueprint,
        tokens,
        components,
        animations,
        keyframes,
        layoutTree,
        states,
        scrollEffects,
        breakpoints,
        interactions,
    };
}
