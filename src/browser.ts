import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { DEFAULT_TIMEOUT_MS } from './config.js';
import { ViewportConfig } from './types.js';

export interface BrowserSession {
  browser: Browser;
  context: BrowserContext;
  page: Page;
}

export async function createSession(viewport: ViewportConfig): Promise<BrowserSession> {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: {
      width: viewport.width,
      height: viewport.height,
    },
    deviceScaleFactor: 1,
    userAgent: `UI-Blueprint-Bot/0.1 (${viewport.id})`,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(DEFAULT_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(DEFAULT_TIMEOUT_MS);
  return { browser, context, page };
}

export async function closeSession(session: BrowserSession) {
  try {
    await session.context.close();
  } catch {
    // ignore
  }
  try {
    await session.browser.close();
  } catch {
    // ignore
  }
}
