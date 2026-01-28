import { ViewportConfig } from './types.js';

export const DESKTOP_VIEWPORT: ViewportConfig = {
  id: 'desktop',
  width: 1440,
  height: 900,
};

export const MOBILE_VIEWPORT: ViewportConfig = {
  id: 'mobile',
  width: 390,
  height: 844,
};

export const VIEWPORTS: ViewportConfig[] = [DESKTOP_VIEWPORT, MOBILE_VIEWPORT];

export const DEFAULT_TIMEOUT_MS = 30000;
export const FONT_LOAD_WAIT_MS = 1500;
export const ANIMATION_SETTLE_MS = 1200;
