export type ViewportId = 'desktop' | 'mobile';

export interface ViewportConfig {
  id: ViewportId;
  width: number;
  height: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type LayoutType = 'block' | 'flex' | 'grid' | 'absolute' | 'fixed' | 'inline' | 'inline-block' | 'other';

export interface StyleSnapshot {
  display: string;
  position: string;
  layoutType: LayoutType;
  margin: Record<string, string>;
  padding: Record<string, string>;
  gap?: string;
  width?: string;
  height?: string;
  background?: string;
  border?: string;
  borderRadius?: string;
  boxShadow?: string;
  opacity?: string;
  transform?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  color?: string;
  zIndex?: string;
}

export interface LayoutNode {
  id: string;
  tag: string;
  name?: string;
  textContent?: string;
  bbox: BoundingBox;
  styles: StyleSnapshot;
  children: LayoutNode[];
  componentId?: string;
  attributes?: Record<string, string>;
  pseudoStates?: {
    hover?: StyleSnapshot;
    focus?: StyleSnapshot;
    active?: StyleSnapshot;
  };
}

export interface AnimationSnapshot {
  id: string;
  targetNodeId: string;
  trigger: 'hover' | 'click' | 'load' | 'scroll';
  animationName?: string;
  durationMs: number;
  easing?: string;
  from?: Partial<StyleSnapshot>;
  to?: Partial<StyleSnapshot>;
  delayMs?: number;
  iterationCount?: number | 'infinite';
  direction?: string;
  fillMode?: string;
  playState?: string;
  property?: string;
}

export interface CssKeyframeSnapshot {
  offset: string;
  cssText: string;
}

export interface CssKeyframesSnapshot {
  name: string;
  frames: CssKeyframeSnapshot[];
}

export interface Interaction {
  sourceNodeId: string;
  targetNodeId: string;
  type: 'click' | 'hover' | 'scroll' | 'focus';
  effect: 'toggle' | 'reveal' | 'hide' | 'modal' | 'tooltip' | 'unknown';
  description?: string;
}

export interface TransitionSnapshot {
  durationMs?: number;
  easing?: string;
}

export interface StateSnapshot {
  styleDiff: Partial<StyleSnapshot>;
  transition?: TransitionSnapshot;
}

export interface ElementStates {
  hover?: StateSnapshot;
  focus?: StateSnapshot;
  active?: StateSnapshot;
}

export interface ScrollEffect {
  triggerOffset: number; // 0-1 relative viewport when first seen
  from: Partial<StyleSnapshot>;
  to: Partial<StyleSnapshot>;
  durationMs?: number;
  easing?: string;
}

export interface ComponentDefinition {
  id: string;
  name: string;
  signature: string;
  instances: string[];
  props: string[];
}

export interface DesignTokens {
  colors: {
    palette: string[];
    semantic: Record<string, string>;
  };
  typography: {
    families: string[];
    scale: number[];
    weights: number[];
  };
  spacing: number[];
  radii: number[];
  shadows: string[];
}

export interface BreakpointSnapshot {
  viewport: ViewportConfig;
  notes?: string;
}

export interface Blueprint {
  meta: {
    sourceUrl: string;
    capturedAt: string;
    viewports: ViewportId[];
  };
  tokens: DesignTokens;
  breakpoints: Record<ViewportId, BreakpointSnapshot>;
  components: Record<string, ComponentDefinition>;
  layoutTree: Record<ViewportId, LayoutNode>;
  animations: Record<string, AnimationSnapshot>;
  keyframes: Record<string, CssKeyframesSnapshot>;
  interactions: Interaction[];
  states: Record<ViewportId, Record<string, ElementStates>>;
  scrollEffects: Record<ViewportId, Record<string, ScrollEffect>>;
}

export interface ViewportCapture {
  viewport: ViewportConfig;
  tree: LayoutNode;
  animations: AnimationSnapshot[];
  keyframes: Record<string, CssKeyframesSnapshot>;
  interactions: Interaction[];
  states: Record<string, ElementStates>;
  scrollEffects: Record<string, ScrollEffect>;
}
