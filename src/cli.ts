#!/usr/bin/env node
import { Command } from 'commander';
import fs from 'node:fs';
import path from 'node:path';
import { VIEWPORTS } from './config.js';
import { captureViewport } from './capture.js';
import { buildBlueprint } from './normalizer.js';
import { normalizeBlueprint } from './normalize.js';
import { ViewportConfig, ViewportId } from './types.js';
import { validateBlueprint } from './schema/blueprint.schema.js';
import { logEvent } from './logger.js';

interface CliOptions {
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

async function main() {
  const program = new Command();
  program
    .name('ui-blueprint')
    .description('Generate UI/UX blueprint JSON from a public website URL')
    .argument('<url>', 'Public website URL to capture')
    .option('-o, --out <file>', 'Output file path', 'ui-blueprint.json')
    .option('--viewports <list>', 'Comma separated viewports (desktop,mobile)', 'desktop,mobile')
    .option('--capture-hover', 'Enable hover/focus/active state capture', true)
    .option('--capture-scroll', 'Enable scroll-triggered effects capture', true)
    .action(async (url: string, options: CliOptions) => {
      logEvent('cli.start', { url, options });
      const outPath = path.resolve(options.out);
      const targets = resolveViewports(options.viewports);
      const captureOptions = {
        captureHover: options.captureHover !== false,
        captureScroll: options.captureScroll !== false,
      };
      const captures = [];

      for (const viewport of targets) {
        // Capture sequentially to reduce resource load.
        logEvent('cli.capture.start', { viewport: viewport.id });
        const capture = await captureViewport(url, viewport, captureOptions);
        captures.push(capture);
        logEvent('cli.capture.complete', { viewport: viewport.id });
      }

      logEvent('cli.build.start');
      const rawBlueprint = buildBlueprint(url, captures);
      const blueprint = normalizeBlueprint(rawBlueprint);
      logEvent('cli.build.complete');

      const validation = validateBlueprint(blueprint);
      if (!validation.success) {
        console.error('Blueprint validation failed:', validation.error.format());
        logEvent('cli.validation.failed', { error: validation.error.format() });
        process.exitCode = 1;
        return;
      }

      fs.writeFileSync(outPath, JSON.stringify(blueprint, null, 2), 'utf8');
      console.log(`Blueprint written to ${outPath}`);
      logEvent('cli.success', { outPath });
    });

  await program.parseAsync(process.argv);
}

main().catch((err) => {
  console.error('Failed to generate blueprint:', err);
  logEvent('cli.error', { message: err?.message || 'Unknown error', stack: err?.stack });
  process.exit(1);
});
