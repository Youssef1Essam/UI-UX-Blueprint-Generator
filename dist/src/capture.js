import { ANIMATION_SETTLE_MS, FONT_LOAD_WAIT_MS } from './config.js';
import { createSession, closeSession } from './browser.js';
import { logEvent } from './logger.js';
const STATE_PROPS = ['color', 'background', 'border', 'boxShadow', 'transform', 'opacity'];
function buildStyleMap(root) {
    const map = new Map();
    const visit = (node) => {
        map.set(node.id, node.styles);
        node.children.forEach(visit);
    };
    visit(root);
    return map;
}
function diffStyles(base, next) {
    const diff = {};
    STATE_PROPS.forEach((key) => {
        const nextVal = next[key];
        if (nextVal !== undefined && nextVal !== base[key]) {
            diff[key] = nextVal;
        }
    });
    return diff;
}
async function readElementState(page, selector) {
    try {
        return await page.$eval(selector, (el) => {
            const s = getComputedStyle(el);
            const style = {
                color: s.color,
                background: s.background,
                border: s.border,
                boxShadow: s.boxShadow,
                transform: s.transform,
                opacity: s.opacity,
            };
            const durations = (s.transitionDuration || '')
                .split(',')
                .map((v) => parseFloat(v) * 1000)
                .filter((n) => Number.isFinite(n) && n > 0);
            const easings = (s.transitionTimingFunction || '').split(',');
            const transition = durations.length > 0 ? { durationMs: durations[0], easing: easings[0]?.trim() } : undefined;
            return { style, transition };
        });
    }
    catch (e) {
        return null;
    }
}
async function captureStates(page, interactiveIds, baseStyles, enable) {
    const states = {};
    if (!enable)
        return states;
    let idx = 0;
    for (const id of interactiveIds) {
        idx += 1;
        if (idx === 1 || idx % 10 === 0) {
            logEvent('capture.states.progress', { processed: idx, total: interactiveIds.length });
        }
        const base = baseStyles.get(id);
        if (!base)
            continue;
        const selector = `[data-uib-id="${id}"]`;
        const locator = page.locator(selector);
        const entry = {};
        // Hover
        try {
            await locator.hover({ force: true, timeout: 2000 });
            const hovered = await readElementState(page, selector);
            if (hovered) {
                const diff = diffStyles(base, hovered.style);
                if (Object.keys(diff).length > 0) {
                    entry.hover = { styleDiff: diff, transition: hovered.transition };
                }
            }
        }
        catch (e) {
            // ignore
        }
        finally {
            try {
                await page.mouse.move(0, 0);
            }
            catch (e) {
                /* ignore */
            }
        }
        // Focus
        try {
            await locator.focus({ timeout: 2000 });
            const focused = await readElementState(page, selector);
            if (focused) {
                const diff = diffStyles(base, focused.style);
                if (Object.keys(diff).length > 0) {
                    entry.focus = { styleDiff: diff, transition: focused.transition };
                }
            }
        }
        catch (e) {
            // ignore
        }
        finally {
            try {
                await page.evaluate((sel) => {
                    const el = document.querySelector(sel);
                    if (el && 'blur' in el && typeof el.blur === 'function') {
                        el.blur();
                    }
                }, selector);
            }
            catch (e) {
                // ignore
            }
        }
        // Active
        try {
            const box = await locator.boundingBox({ timeout: 2000 });
            if (box) {
                const cx = box.x + box.width / 2;
                const cy = box.y + box.height / 2;
                await page.mouse.move(cx, cy);
                await page.mouse.down();
                const active = await readElementState(page, selector);
                await page.mouse.up();
                if (active) {
                    const diff = diffStyles(base, active.style);
                    if (Object.keys(diff).length > 0) {
                        entry.active = { styleDiff: diff, transition: active.transition };
                    }
                }
            }
        }
        catch (e) {
            // ignore
        }
        finally {
            try {
                await page.mouse.move(0, 0);
            }
            catch (e) {
                /* ignore */
            }
        }
        if (Object.keys(entry).length > 0) {
            states[id] = entry;
        }
    }
    return states;
}
async function captureScrollEffects(page, enable) {
    if (!enable)
        return {};
    try {
        return await page.evaluate(() => {
            const effects = {};
            const seen = {};
            const ids = Array.from(document.querySelectorAll('[data-uib-id]'))
                .map((el) => {
                const htmlEl = el;
                return htmlEl.dataset ? htmlEl.dataset.uibId : undefined;
            })
                .filter((v) => Boolean(v));
            const docHeight = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            const steps = 6;
            const positions = steps > 1 ? Array.from({ length: steps }, (_, i) => (docHeight / (steps - 1)) * i) : [0];
            const captureStyle = (el) => {
                const s = getComputedStyle(el);
                return { opacity: s.opacity, transform: s.transform };
            };
            const visible = (rect) => rect.top < window.innerHeight && rect.bottom > 0;
            positions.forEach((pos) => {
                window.scrollTo(0, pos);
                const fraction = docHeight > 0 ? pos / docHeight : 0;
                ids.forEach((id) => {
                    const el = document.querySelector(`[data-uib-id="${id}"]`);
                    if (!el)
                        return;
                    const rect = el.getBoundingClientRect();
                    if (!visible(rect))
                        return;
                    if (!seen[id]) {
                        seen[id] = { triggerOffset: fraction, from: captureStyle(el) };
                    }
                });
            });
            window.scrollTo(0, docHeight);
            Object.keys(seen).forEach((id) => {
                const entry = seen[id];
                const el = document.querySelector(`[data-uib-id="${id}"]`);
                if (!el)
                    return;
                const to = captureStyle(el);
                const changed = entry.from.opacity !== to.opacity || entry.from.transform !== to.transform;
                if (changed) {
                    effects[id] = {
                        triggerOffset: entry.triggerOffset,
                        from: entry.from,
                        to,
                    };
                }
            });
            return effects;
        });
    }
    catch (e) {
        return {};
    }
}
export async function captureViewport(url, viewport, options) {
    const session = await createSession(viewport);
    const { page } = session;
    const startedAt = Date.now();
    const STEP_TIMEOUT_MS = 4 * 60 * 1000;
    const withTimeout = async (step, fn) => {
        logEvent('capture.step.start', { step, url, viewport: viewport.id, elapsedMs: Date.now() - startedAt });
        let timer;
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(new Error(`Capture step timed out: ${step} (>${STEP_TIMEOUT_MS}ms)`));
            }, STEP_TIMEOUT_MS);
        });
        try {
            const result = await Promise.race([fn(), timeout]);
            logEvent('capture.step.complete', { step, url, viewport: viewport.id, elapsedMs: Date.now() - startedAt });
            return result;
        }
        catch (err) {
            logEvent('capture.step.error', {
                step,
                url,
                viewport: viewport.id,
                elapsedMs: Date.now() - startedAt,
                message: err?.message || 'Unknown error',
                stack: err?.stack,
            });
            throw err;
        }
        finally {
            if (timer)
                clearTimeout(timer);
        }
    };
    try {
        // Some sites never reach "networkidle" due to long-polling/analytics.
        // Use a fast, reliable navigation signal, then give the page a moment to settle.
        await withTimeout('goto.domcontentloaded', async () => {
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        });
        await withTimeout('wait.networkidle.best_effort', async () => {
            try {
                await page.waitForLoadState('networkidle', { timeout: 3000 });
            }
            catch {
                // ignore if network never goes idle
            }
        });
        await withTimeout('wait.fonts', async () => {
            await page.waitForTimeout(FONT_LOAD_WAIT_MS);
        });
        await withTimeout('wait.animations', async () => {
            await page.waitForTimeout(ANIMATION_SETTLE_MS);
        });
        const result = (await withTimeout('snapshot.dom', async () => {
            return (await page.evaluate(() => {
                const __name = (target) => target;
                let nodeSeq = 0;
                let animationSeq = 0;
                const animations = [];
                const interactions = [];
                const getKeyframeRules = () => {
                    const collected = {};
                    const styleSheets = Array.from(document.styleSheets || []);
                    styleSheets.forEach((sheet) => {
                        let rules;
                        try {
                            rules = sheet.cssRules;
                        }
                        catch {
                            return;
                        }
                        if (!rules)
                            return;
                        Array.from(rules).forEach((rule) => {
                            if (rule.type === CSSRule.KEYFRAMES_RULE) {
                                const keyframesRule = rule;
                                const name = keyframesRule.name;
                                const frames = Array.from(keyframesRule.cssRules || []).map((frameRule) => {
                                    return {
                                        offset: frameRule.keyText || '',
                                        cssText: frameRule.style ? frameRule.style.cssText : '',
                                    };
                                });
                                if (name && frames.length > 0) {
                                    collected[name] = { name, frames };
                                }
                            }
                        });
                    });
                    return collected;
                };
                const detectLayoutType = (style) => {
                    if (style.display && style.display.includes('flex'))
                        return 'flex';
                    if (style.display && style.display.includes('grid'))
                        return 'grid';
                    if (style.position === 'absolute')
                        return 'absolute';
                    if (style.position === 'fixed')
                        return 'fixed';
                    if (style.display === 'inline')
                        return 'inline';
                    if (style.display === 'inline-block')
                        return 'inline-block';
                    return 'block';
                };
                const shouldSkip = (el, style, rect) => {
                    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')
                        return true;
                    if (rect.width <= 0 || rect.height <= 0)
                        return true;
                    const computedArea = rect.width * rect.height;
                    if (computedArea === 0)
                        return true;
                    if (el instanceof HTMLMetaElement || el instanceof HTMLScriptElement || el instanceof HTMLStyleElement)
                        return true;
                    return false;
                };
                const snapshot = (el) => {
                    const rect = el.getBoundingClientRect();
                    const style = getComputedStyle(el);
                    if (shouldSkip(el, style, rect))
                        return null;
                    const id = 'node-' + ++nodeSeq;
                    try {
                        el.setAttribute('data-uib-id', id);
                    }
                    catch {
                        // ignore
                    }
                    const styles = {
                        display: style.display,
                        position: style.position,
                        layoutType: detectLayoutType(style),
                        margin: {
                            top: style.marginTop,
                            right: style.marginRight,
                            bottom: style.marginBottom,
                            left: style.marginLeft,
                        },
                        padding: {
                            top: style.paddingTop,
                            right: style.paddingRight,
                            bottom: style.paddingBottom,
                            left: style.paddingLeft,
                        },
                        gap: style.gap,
                        width: style.width,
                        height: style.height,
                        background: style.background,
                        border: style.border,
                        borderRadius: style.borderRadius,
                        boxShadow: style.boxShadow,
                        opacity: style.opacity,
                        transform: style.transform,
                        fontFamily: style.fontFamily,
                        fontSize: style.fontSize,
                        fontWeight: style.fontWeight,
                        lineHeight: style.lineHeight,
                        color: style.color,
                        zIndex: style.zIndex,
                    };
                    const transitionDuration = (style.transitionDuration || '')
                        .split(',')
                        .map((v) => parseFloat(v) * 1000)
                        .filter((n) => Number.isFinite(n));
                    const transitionProperty = (style.transitionProperty || '').split(',');
                    const timingFns = (style.transitionTimingFunction || '').split(',');
                    transitionDuration.forEach((dur, idx) => {
                        if (dur > 0) {
                            animations.push({
                                id: 'anim-' + ++animationSeq,
                                targetNodeId: id,
                                trigger: 'hover',
                                durationMs: dur,
                                easing: (timingFns[idx] || '').trim() || undefined,
                                property: (transitionProperty[idx] || '').trim() || undefined,
                            });
                        }
                    });
                    const animationNames = (style.animationName || '')
                        .split(',')
                        .map((v) => v.trim())
                        .filter(Boolean);
                    const animationDurations = (style.animationDuration || '').split(',').map((v) => parseFloat(v) * 1000);
                    const animationDelays = (style.animationDelay || '').split(',').map((v) => parseFloat(v) * 1000);
                    const animationTimingFns = (style.animationTimingFunction || '').split(',').map((v) => v.trim());
                    const animationIterations = (style.animationIterationCount || '').split(',').map((v) => v.trim());
                    const animationDirections = (style.animationDirection || '').split(',').map((v) => v.trim());
                    const animationFillModes = (style.animationFillMode || '').split(',').map((v) => v.trim());
                    const animationPlayStates = (style.animationPlayState || '').split(',').map((v) => v.trim());
                    animationNames.forEach((name, idx) => {
                        if (!name || name === 'none')
                            return;
                        const duration = animationDurations[idx];
                        if (!Number.isFinite(duration) || duration <= 0)
                            return;
                        const iterationRaw = animationIterations[idx] || '';
                        const iterationCount = iterationRaw === 'infinite' ? 'infinite' : Number.parseFloat(iterationRaw);
                        animations.push({
                            id: 'anim-' + ++animationSeq,
                            targetNodeId: id,
                            trigger: 'load',
                            animationName: name,
                            durationMs: duration,
                            easing: animationTimingFns[idx] || undefined,
                            delayMs: Number.isFinite(animationDelays[idx]) ? animationDelays[idx] : undefined,
                            iterationCount: Number.isFinite(iterationCount) ? iterationCount : iterationCount,
                            direction: animationDirections[idx] || undefined,
                            fillMode: animationFillModes[idx] || undefined,
                            playState: animationPlayStates[idx] || undefined,
                        });
                    });
                    const node = {
                        id,
                        tag: el.tagName.toLowerCase(),
                        name: (el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || undefined) ||
                            (el instanceof HTMLInputElement && el.placeholder ? el.placeholder : undefined),
                        textContent: el.childElementCount === 0 ? ((el.textContent || '').trim() || undefined) : undefined,
                        bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
                        styles,
                        children: [],
                        attributes: {},
                    };
                    if (el instanceof HTMLAnchorElement && el.href)
                        node.attributes['href'] = el.href;
                    if (el instanceof HTMLImageElement && el.src)
                        node.attributes['src'] = el.src;
                    if (el.id)
                        node.attributes['id'] = el.id;
                    if (el.className)
                        node.attributes['class'] = String(el.className);
                    const role = el.getAttribute('role');
                    if (role)
                        node.attributes['role'] = role;
                    for (const child of Array.from(el.children)) {
                        const snapped = snapshot(child);
                        if (snapped)
                            node.children.push(snapped);
                    }
                    return node;
                };
                const root = snapshot(document.body);
                if (!root)
                    throw new Error('Root body not captured');
                const interactiveRoles = new Set(['button', 'link', 'tab', 'checkbox', 'switch', 'option']);
                const noteInteractions = (node) => {
                    const role = node.attributes && node.attributes['role'];
                    if (role && interactiveRoles.has(role)) {
                        interactions.push({
                            sourceNodeId: node.id,
                            targetNodeId: node.id,
                            type: 'click',
                            effect: 'toggle',
                            description: 'Role-based interaction hint',
                        });
                    }
                    node.children.forEach(noteInteractions);
                };
                noteInteractions(root);
                const collectedKeyframes = getKeyframeRules();
                return { tree: root, animations, interactions, keyframes: collectedKeyframes };
            }));
        }));
        const baseStyleMap = buildStyleMap(result.tree);
        const interactiveIdsRaw = await withTimeout('detect.interactive_ids', async () => {
            return await page.evaluate(() => {
                const out = [];
                const candidates = Array.from(document.querySelectorAll('[data-uib-id]'));
                candidates.forEach((el) => {
                    const id = el.dataset ? el.dataset.uibId : undefined;
                    if (!id)
                        return;
                    const tag = el.tagName.toLowerCase();
                    const style = getComputedStyle(el);
                    const pointer = style.cursor === 'pointer';
                    const isInteractive = tag === 'button' ||
                        tag === 'a' ||
                        tag === 'input' ||
                        tag === 'select' ||
                        tag === 'textarea' ||
                        pointer;
                    if (isInteractive)
                        out.push(id);
                });
                return out;
            });
        });
        const MAX_INTERACTIVE = 25;
        const interactiveIds = interactiveIdsRaw.length > MAX_INTERACTIVE ? interactiveIdsRaw.slice(0, MAX_INTERACTIVE) : interactiveIdsRaw;
        logEvent('capture.interactive_ids.count', {
            url,
            viewport: viewport.id,
            count: interactiveIdsRaw.length,
            used: interactiveIds.length,
            truncated: interactiveIdsRaw.length > interactiveIds.length,
        });
        const states = await withTimeout('capture.states', async () => {
            return await captureStates(page, interactiveIds, baseStyleMap, options.captureHover);
        });
        const scrollEffects = await withTimeout('capture.scrollEffects', async () => {
            return await captureScrollEffects(page, options.captureScroll);
        });
        await withTimeout('cleanup.mouse_scroll_reset', async () => {
            try {
                await page.mouse.move(0, 0);
            }
            catch {
                // ignore
            }
            try {
                await page.evaluate(() => window.scrollTo(0, 0));
            }
            catch {
                // ignore
            }
        });
        return {
            viewport,
            tree: result.tree,
            animations: result.animations,
            keyframes: result.keyframes,
            interactions: result.interactions,
            states,
            scrollEffects,
        };
    }
    finally {
        logEvent('capture.session.close', { url, viewport: viewport.id, elapsedMs: Date.now() - startedAt });
        await closeSession(session);
    }
}
