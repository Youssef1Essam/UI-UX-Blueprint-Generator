#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import archiver from 'archiver';
import { VIEWPORTS } from '../src/config.js';
import { captureViewport } from '../src/capture.js';
import { buildBlueprint } from '../src/normalizer.js';
import { normalizeBlueprint } from '../src/normalize.js';
import { validateBlueprint } from '../src/schema/blueprint.schema.js';
import type { ViewportConfig, ViewportId } from '../src/types.js';
import { createSession, closeSession } from '../src/browser.js';
import { logEvent, LOG_FILE } from '../src/logger.js';

interface BundleOptions {
  out: string;
  viewports: string;
  captureHover: boolean;
  captureScroll: boolean;
}

function resolveViewports(option: string): ViewportConfig[] {
  const requested = option
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean) as ViewportId[];
  if (requested.length === 0) return VIEWPORTS;
  const selected = VIEWPORTS.filter((vp) => requested.includes(vp.id));
  if (selected.length === 0) {
    throw new Error(`No valid viewports matched: ${option}. Valid: ${VIEWPORTS.map((v) => v.id).join(', ')}`);
  }
  return selected;
}

async function captureScreenshot(url: string, viewport: ViewportConfig): Promise<Buffer> {
  const session = await createSession(viewport);
  try {
    await session.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    try {
      await session.page.waitForLoadState('networkidle', { timeout: 3000 });
    } catch {
      // ignore
    }
    return await session.page.screenshot({ fullPage: true, type: 'png' });
  } finally {
    await closeSession(session);
  }
}

async function createZip(zipPath: string, files: Array<{ name: string; content: Buffer | string }>) {
  await fs.promises.mkdir(path.dirname(zipPath), { recursive: true });

  const output = fs.createWriteStream(zipPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  const done = new Promise<void>((resolve, reject) => {
    output.on('close', () => resolve());
    output.on('error', reject);
    archive.on('error', reject);
  });

  archive.pipe(output);

  for (const f of files) {
    if (typeof f.content === 'string') {
      archive.append(f.content, { name: f.name });
    } else {
      archive.append(f.content, { name: f.name });
    }
  }

  await archive.finalize();
  await done;
}

function tokensToCss(tokens: any): string {
  const colors: string[] = tokens?.colors?.palette || [];
  const uniqueColors = Array.from(new Set(colors)).slice(0, 50);
  const lines: string[] = [];
  lines.push(':root {');
  uniqueColors.forEach((c, i) => {
    lines.push(`  --color-${i + 1}: ${c};`);
  });
  lines.push('}');
  lines.push('');
  return lines.join('\n');
}

async function main() {
  const program = new Command();
  program
    .name('ui-blueprint-bundle')
    .description('Generate a ZIP bundle containing blueprint.json + screenshots + tokens.css + logs')
    .argument('<url>', 'Public website URL to capture')
    .option('-o, --out <file>', 'Output zip file path', 'exports/ui-blueprint-bundle.zip')
    .option('--viewports <list>', 'Comma separated viewports (desktop,mobile)', 'desktop,mobile')
    .option('--capture-hover', 'Enable hover/focus/active state capture', true)
    .option('--capture-scroll', 'Enable scroll-triggered effects capture', true)
    .action(async (url: string, options: BundleOptions) => {
      const outZip = path.resolve(options.out);
      const targets = resolveViewports(options.viewports);
      const captureOptions = {
        captureHover: options.captureHover !== false,
        captureScroll: options.captureScroll !== false,
      };

      logEvent('bundle.start', { url, outZip, viewports: targets.map((v) => v.id), captureOptions });

      const captures = [];
      const screenshots: Array<{ viewportId: string; png: Buffer }> = [];

      for (const viewport of targets) {
        logEvent('bundle.viewport.start', { viewport: viewport.id });

        const capture = await captureViewport(url, viewport, captureOptions);
        captures.push(capture);

        const png = await captureScreenshot(url, viewport);
        screenshots.push({ viewportId: viewport.id, png });

        logEvent('bundle.viewport.complete', { viewport: viewport.id });
      }

      logEvent('bundle.build.start');
      const rawBlueprint = buildBlueprint(url, captures);
      const blueprint = normalizeBlueprint(rawBlueprint);

      const validation = validateBlueprint(blueprint);
      if (!validation.success) {
        logEvent('bundle.validation.failed', { error: validation.error.format() });
        throw new Error('Blueprint validation failed');
      }
      logEvent('bundle.build.complete');

      const blueprintJson = JSON.stringify(blueprint, null, 2);
      const tokensCss = tokensToCss((blueprint as any).tokens);

      const zipFiles: Array<{ name: string; content: Buffer | string }> = [];
      zipFiles.push({ name: 'blueprint.json', content: blueprintJson });
      zipFiles.push({ name: 'tokens.css', content: tokensCss });

      for (const s of screenshots) {
        zipFiles.push({ name: `screenshots/${s.viewportId}.png`, content: s.png });
      }

      const readme = [
        '# UI Blueprint Bundle',
        '',
        `Source URL: ${url}`,
        '',
        'Included files:',
        '- blueprint.json (engine output)',
        '- tokens.css (basic CSS variables derived from tokens)',
        '- screenshots/*.png (full page screenshots per viewport)',
        '',
      ].join('\n');
      zipFiles.push({ name: 'README.txt', content: readme });

      await createZip(outZip, zipFiles);
      logEvent('bundle.success', { outZip });
      console.log(`Bundle written to ${outZip}`);
    });

  await program.parseAsync(process.argv);
}

main().catch((err: any) => {
  console.error('Failed to create bundle:', err);
  logEvent('bundle.error', { message: err?.message || 'Unknown error', stack: err?.stack });
  process.exit(1);
});
