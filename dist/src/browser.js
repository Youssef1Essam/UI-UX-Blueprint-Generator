import { chromium } from 'playwright';
import { DEFAULT_TIMEOUT_MS } from './config.js';
export async function createSession(viewport) {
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
export async function closeSession(session) {
    try {
        await session.context.close();
    }
    catch {
        // ignore
    }
    try {
        await session.browser.close();
    }
    catch {
        // ignore
    }
}
