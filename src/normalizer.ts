import { DESKTOP_VIEWPORT, MOBILE_VIEWPORT } from './config.js';
import { Blueprint, BreakpointSnapshot, ViewportCapture, ViewportId } from './types.js';
import { nowIso } from './utils.js';
import { deriveDesignTokens } from './tokens.js';
import { detectComponents } from './components.js';

export function buildBlueprint(sourceUrl: string, captures: ViewportCapture[]): Blueprint {
  const viewports = captures.map((c) => c.viewport.id);
  const layoutTree: Blueprint['layoutTree'] = {} as any;
  const animations: Blueprint['animations'] = {} as any;
  const keyframes: Blueprint['keyframes'] = {} as any;
  const interactions: Blueprint['interactions'] = [];
  const states: Blueprint['states'] = {} as any;
  const scrollEffects: Blueprint['scrollEffects'] = {} as any;

  captures.forEach((cap) => {
    layoutTree[cap.viewport.id] = cap.tree;
    cap.animations.forEach((a) => {
      animations[a.id] = a;
    });
    Object.entries(cap.keyframes || {}).forEach(([name, def]) => {
      if (!keyframes[name]) {
        keyframes[name] = def;
      }
    });
    interactions.push(...cap.interactions);
    states[cap.viewport.id] = cap.states;
    scrollEffects[cap.viewport.id] = cap.scrollEffects;
  });

  const tokens = deriveDesignTokens(captures[0].tree);
  const components = detectComponents(captures[0].tree);

  const baseBreakpoints: Record<ViewportId, BreakpointSnapshot> = {
    desktop: { viewport: DESKTOP_VIEWPORT, notes: 'not captured' },
    mobile: { viewport: MOBILE_VIEWPORT, notes: 'not captured' },
  };

  const breakpoints = captures.reduce((acc, cap) => {
    acc[cap.viewport.id] = { viewport: cap.viewport, notes: '' };
    return acc;
  }, { ...baseBreakpoints });

  return {
    meta: {
      sourceUrl,
      capturedAt: nowIso(),
      viewports,
    },
    tokens,
    breakpoints,
    components,
    layoutTree,
    animations,
    keyframes,
    interactions,
    states,
    scrollEffects,
  };
}
