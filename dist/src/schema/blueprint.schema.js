import { z } from 'zod';
const StyleSnapshotSchema = z.object({
    display: z.string().optional(),
    position: z.string().optional(),
    layoutType: z.string().optional(),
    margin: z
        .object({ top: z.string().optional(), right: z.string().optional(), bottom: z.string().optional(), left: z.string().optional() })
        .optional(),
    padding: z
        .object({ top: z.string().optional(), right: z.string().optional(), bottom: z.string().optional(), left: z.string().optional() })
        .optional(),
    gap: z.string().optional(),
    width: z.string().optional(),
    height: z.string().optional(),
    background: z.string().optional(),
    border: z.string().optional(),
    borderRadius: z.string().optional(),
    boxShadow: z.string().optional(),
    opacity: z.string().optional(),
    transform: z.string().optional(),
    fontFamily: z.string().optional(),
    fontSize: z.string().optional(),
    fontWeight: z.string().optional(),
    lineHeight: z.string().optional(),
    color: z.string().optional(),
    zIndex: z.string().optional(),
});
const LayoutNodeSchema = z.lazy(() => z.object({
    id: z.string(),
    tag: z.string(),
    name: z.string().optional(),
    textContent: z.string().optional(),
    bbox: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }),
    styles: StyleSnapshotSchema,
    children: z.array(LayoutNodeSchema),
    componentId: z.string().optional(),
    attributes: z.record(z.string()).optional(),
    pseudoStates: z
        .object({
        hover: StyleSnapshotSchema.optional(),
        focus: StyleSnapshotSchema.optional(),
        active: StyleSnapshotSchema.optional(),
    })
        .optional(),
}));
const AnimationSchema = z.object({
    id: z.string(),
    targetNodeId: z.string(),
    trigger: z.enum(['hover', 'click', 'load', 'scroll']),
    animationName: z.string().optional(),
    durationMs: z.number(),
    easing: z.string().optional(),
    from: StyleSnapshotSchema.partial().optional(),
    to: StyleSnapshotSchema.partial().optional(),
    delayMs: z.number().optional(),
    iterationCount: z.union([z.number(), z.literal('infinite')]).optional(),
    direction: z.string().optional(),
    fillMode: z.string().optional(),
    playState: z.string().optional(),
    property: z.string().optional(),
});
const CssKeyframeSchema = z.object({
    offset: z.string(),
    cssText: z.string(),
});
const CssKeyframesSchema = z.object({
    name: z.string(),
    frames: z.array(CssKeyframeSchema),
});
const InteractionSchema = z.object({
    sourceNodeId: z.string(),
    targetNodeId: z.string(),
    type: z.enum(['click', 'hover', 'scroll', 'focus']),
    effect: z.enum(['toggle', 'reveal', 'hide', 'modal', 'tooltip', 'unknown']),
    description: z.string().optional(),
});
const ComponentSchema = z.object({
    id: z.string(),
    name: z.string(),
    signature: z.string(),
    instances: z.array(z.string()),
    props: z.array(z.string()),
});
const ElementStatesSchema = z.record(z.object({
    hover: z
        .object({ styleDiff: StyleSnapshotSchema.partial(), transition: z.object({ durationMs: z.number().optional(), easing: z.string().optional() }).optional() })
        .optional(),
    focus: z
        .object({ styleDiff: StyleSnapshotSchema.partial(), transition: z.object({ durationMs: z.number().optional(), easing: z.string().optional() }).optional() })
        .optional(),
    active: z
        .object({ styleDiff: StyleSnapshotSchema.partial(), transition: z.object({ durationMs: z.number().optional(), easing: z.string().optional() }).optional() })
        .optional(),
}));
const ScrollEffectSchema = z.record(z.object({
    triggerOffset: z.number(),
    from: StyleSnapshotSchema.partial(),
    to: StyleSnapshotSchema.partial(),
    durationMs: z.number().optional(),
    easing: z.string().optional(),
}));
export const BlueprintSchema = z.object({
    meta: z.object({
        sourceUrl: z.string().url(),
        capturedAt: z.string(),
        viewports: z.array(z.enum(['desktop', 'mobile'])),
    }),
    tokens: z.object({
        colors: z.object({ palette: z.array(z.string()), semantic: z.record(z.string()) }),
        typography: z.object({ families: z.array(z.string()), scale: z.array(z.number()), weights: z.array(z.number()) }),
        spacing: z.array(z.number()),
        radii: z.array(z.number()),
        shadows: z.array(z.string()),
    }),
    breakpoints: z.record(z.object({
        viewport: z.object({ id: z.enum(['desktop', 'mobile']).optional(), width: z.number(), height: z.number() }),
        notes: z.string(),
    })),
    components: z.record(ComponentSchema),
    layoutTree: z.record(LayoutNodeSchema),
    animations: z.record(AnimationSchema),
    keyframes: z.record(CssKeyframesSchema),
    interactions: z.array(InteractionSchema),
    states: z.record(ElementStatesSchema),
    scrollEffects: z.record(ScrollEffectSchema),
});
export function validateBlueprint(blueprint) {
    return BlueprintSchema.safeParse(blueprint);
}
