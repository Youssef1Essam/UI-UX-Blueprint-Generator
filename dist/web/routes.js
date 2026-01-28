import crypto from 'node:crypto';
import { PassThrough } from 'node:stream';
import { z } from 'zod';
import archiver from 'archiver';
import { VIEWPORTS } from '../src/config.js';
import { captureViewport } from '../src/capture.js';
import { buildBlueprint } from '../src/normalizer.js';
import { normalizeBlueprint } from '../src/normalize.js';
import { validateBlueprint } from '../src/schema/blueprint.schema.js';
import { closeSession, createSession } from '../src/browser.js';
import { logEvent } from '../src/logger.js';
const requestSchema = z.object({
    url: z.string().url(),
    captureHover: z.boolean().optional().default(true),
    captureScroll: z.boolean().optional().default(true),
});
const bundleStore = new Map();
const BUNDLE_TTL_MS = 10 * 60 * 1000;
function pruneBundleStore(now = Date.now()) {
    for (const [id, entry] of bundleStore.entries()) {
        if (now - entry.createdAt > BUNDLE_TTL_MS) {
            bundleStore.delete(id);
        }
    }
}
function countNodes(node) {
    return 1 + node.children.reduce((acc, child) => acc + countNodes(child), 0);
}
function summarizeBlueprint(blueprint) {
    const elementsCaptured = Object.values(blueprint.layoutTree).reduce((total, tree) => total + countNodes(tree), 0);
    const componentsDetected = Object.keys(blueprint.components).length;
    const hoverStates = Object.values(blueprint.states).reduce((sum, record) => {
        return (sum +
            Object.values(record).reduce((acc, entry) => {
                const hasHover = entry.hover ? 1 : 0;
                return acc + hasHover;
            }, 0));
    }, 0);
    const scrollEffects = Object.values(blueprint.scrollEffects).reduce((sum, record) => sum + Object.keys(record).length, 0);
    return {
        elementsCaptured,
        componentsDetected,
        hoverStates,
        scrollEffects,
        viewports: blueprint.meta.viewports,
        sourceUrl: blueprint.meta.sourceUrl,
    };
}
function tokensToCss(tokens) {
    const colors = tokens?.colors?.palette || [];
    const uniqueColors = Array.from(new Set(colors)).slice(0, 50);
    const lines = [];
    lines.push(':root {');
    uniqueColors.forEach((c, i) => {
        lines.push(`  --color-${i + 1}: ${c};`);
    });
    lines.push('}');
    lines.push('');
    return lines.join('\n');
}
async function captureScreenshot(url, viewport) {
    const session = await createSession(viewport);
    try {
        await session.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        try {
            await session.page.waitForLoadState('networkidle', { timeout: 3000 });
        }
        catch {
            // ignore
        }
        return await session.page.screenshot({ fullPage: true, type: 'png' });
    }
    finally {
        await closeSession(session);
    }
}
async function createZipBuffer(files) {
    const archive = archiver('zip', { zlib: { level: 9 } });
    const stream = new PassThrough();
    const chunks = [];
    const done = new Promise((resolve, reject) => {
        stream.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        stream.on('end', () => resolve(Buffer.concat(chunks)));
        stream.on('error', reject);
        archive.on('error', reject);
    });
    archive.pipe(stream);
    for (const f of files) {
        archive.append(f.content, { name: f.name });
    }
    await archive.finalize();
    return await done;
}
export async function registerRoutes(app) {
    app.get('/bundle/:id', async (request, reply) => {
        pruneBundleStore();
        const id = request.params.id;
        const entry = bundleStore.get(id);
        if (!entry) {
            return reply.status(404).send({ error: 'Bundle not found' });
        }
        reply.header('Content-Type', 'application/zip');
        reply.header('Content-Disposition', `attachment; filename="${entry.filename}"`);
        return reply.send(entry.buffer);
    });
    app.post('/generate', async (request, reply) => {
        const parsed = requestSchema.safeParse(request.body);
        if (!parsed.success) {
            logEvent('web.generate.invalid_request', { details: parsed.error.format() });
            return reply.status(400).send({ error: 'Invalid request', details: parsed.error.format() });
        }
        const { url, captureHover, captureScroll } = parsed.data;
        const startedAt = Date.now();
        const HARD_TIMEOUT_MS = 5 * 60 * 1000;
        try {
            app.log.info({ url, captureHover, captureScroll }, 'Starting capture');
            logEvent('web.generate.start', { url, captureHover, captureScroll, reqId: request.id });
            const captures = [];
            for (const viewport of VIEWPORTS) {
                const elapsedMs = Date.now() - startedAt;
                if (elapsedMs > HARD_TIMEOUT_MS) {
                    app.log.error({ elapsedMs }, 'Generation timed out before starting next viewport');
                    logEvent('web.generate.timeout', { elapsedMs, hardTimeoutMs: HARD_TIMEOUT_MS, reqId: request.id });
                    return reply.status(504).send({ error: 'Generation timed out', details: `Exceeded ${HARD_TIMEOUT_MS}ms` });
                }
                app.log.info({ viewport: viewport.id }, 'Capturing viewport');
                logEvent('web.generate.capture.start', { viewport: viewport.id, elapsedMs, reqId: request.id });
                const capture = await captureViewport(url, viewport, { captureHover, captureScroll });
                captures.push(capture);
                app.log.info({ viewport: viewport.id, elapsedMs: Date.now() - startedAt }, 'Viewport capture complete');
                logEvent('web.generate.capture.complete', { viewport: viewport.id, elapsedMs: Date.now() - startedAt, reqId: request.id });
            }
            app.log.info({ elapsedMs: Date.now() - startedAt }, 'Building blueprint');
            logEvent('web.generate.build.start', { elapsedMs: Date.now() - startedAt, reqId: request.id });
            const rawBlueprint = buildBlueprint(url, captures);
            const blueprint = normalizeBlueprint(rawBlueprint);
            const validation = validateBlueprint(blueprint);
            logEvent('web.generate.build.complete', { elapsedMs: Date.now() - startedAt, reqId: request.id });
            if (!validation.success) {
                app.log.error({ error: validation.error.format() }, 'Blueprint validation failed');
                logEvent('web.generate.validation.failed', { error: validation.error.format(), reqId: request.id });
                return reply.status(500).send({ error: 'Blueprint validation failed', details: validation.error.format() });
            }
            const summary = summarizeBlueprint(blueprint);
            app.log.info({ summary, elapsedMs: Date.now() - startedAt }, 'Capture complete');
            logEvent('web.generate.success', { summary, elapsedMs: Date.now() - startedAt, reqId: request.id });
            pruneBundleStore();
            const blueprintJson = JSON.stringify(blueprint, null, 2);
            const tokensCss = tokensToCss(blueprint.tokens);
            const files = [];
            files.push({ name: 'blueprint.json', content: blueprintJson });
            files.push({ name: 'tokens.css', content: tokensCss });
            for (const viewport of VIEWPORTS) {
                const png = await captureScreenshot(url, viewport);
                files.push({ name: `screenshots/${viewport.id}.png`, content: png });
            }
            const zipBuffer = await createZipBuffer(files);
            const bundleId = crypto.randomUUID();
            const filename = 'ui-blueprint-bundle.zip';
            bundleStore.set(bundleId, { buffer: zipBuffer, filename, createdAt: Date.now() });
            return reply.send({ success: true, summary, bundleId, bundleUrl: `/bundle/${bundleId}` });
        }
        catch (err) {
            app.log.error({ err }, 'Failed to generate blueprint');
            logEvent('web.generate.error', { message: err?.message || 'Unknown error', stack: err?.stack, reqId: request.id });
            return reply.status(500).send({ error: 'Failed to generate blueprint', details: err?.message || 'Unknown error' });
        }
    });
}
