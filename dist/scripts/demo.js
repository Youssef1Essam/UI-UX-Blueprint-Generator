import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const OUT_DIR = path.resolve('demo-output');
const OUT_FILE = path.join(OUT_DIR, 'ui-blueprint.json');
const CLI = ['node', './node_modules/tsx/dist/cli.mjs', 'src/cli.ts'];
const TARGET_URL = 'https://example.com';
function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function countNodes(node) {
    return 1 + (node.children || []).reduce((acc, child) => acc + countNodes(child), 0);
}
function summarize(blueprint) {
    const vp = blueprint.meta.viewports[0];
    const tree = blueprint.layoutTree[vp];
    const totalNodes = countNodes(tree);
    const components = Object.keys(blueprint.components).length;
    const states = Object.values(blueprint.states[vp] || {}).length;
    const scroll = Object.values(blueprint.scrollEffects[vp] || {}).length;
    return { totalNodes, components, states, scroll };
}
function main() {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const args = [...CLI.slice(1), TARGET_URL, '-o', OUT_FILE];
    console.log(`Running demo capture for ${TARGET_URL} ...`);
    const res = spawnSync(CLI[0], args, { stdio: 'inherit', cwd: process.cwd() });
    if (res.status !== 0) {
        console.error('Demo run failed');
        process.exit(res.status || 1);
    }
    const bp = readJson(OUT_FILE);
    const summary = summarize(bp);
    console.log('--- Demo Summary ---');
    console.log(`Viewports: ${bp.meta.viewports.join(', ')}`);
    console.log(`Elements captured: ${summary.totalNodes}`);
    console.log(`Components detected: ${summary.components}`);
    console.log(`Hover/focus/active states: ${summary.states}`);
    console.log(`Scroll effects: ${summary.scroll}`);
    console.log(`Output: ${OUT_FILE}`);
}
main();
