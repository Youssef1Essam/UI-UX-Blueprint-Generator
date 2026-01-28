import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert';
const FIXTURES = [
    { name: 'example', url: 'https://example.com', file: 'fixtures/example.com.blueprint.json' },
    { name: 'stripe', url: 'https://stripe.com', file: 'fixtures/stripe.com.blueprint.json' },
    { name: 'vercel', url: 'https://vercel.com', file: 'fixtures/vercel.com.blueprint.json' },
];
const update = process.argv.includes('--update');
const cli = ['node', './node_modules/tsx/dist/cli.mjs', 'src/cli.ts'];
function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function omitCapturedAt(obj) {
    if (obj && obj.meta && obj.meta.capturedAt) {
        const clone = structuredClone(obj);
        delete clone.meta.capturedAt;
        return clone;
    }
    return obj;
}
let failed = false;
for (const fixture of FIXTURES) {
    const fixturePath = path.resolve(fixture.file);
    const tmpPath = path.resolve(`.tmp-fixture-${fixture.name}.json`);
    const args = [...cli.slice(1), fixture.url, '-o', tmpPath, '--capture-hover', '--capture-scroll'];
    console.log(`Generating for ${fixture.url} ...`);
    const res = spawnSync(cli[0], args, { stdio: 'inherit', cwd: process.cwd() });
    if (res.status !== 0) {
        console.error(`Generation failed for ${fixture.url}`);
        failed = true;
        continue;
    }
    const missing = !fs.existsSync(fixturePath) || fs.statSync(fixturePath).size === 0;
    if (update || missing) {
        fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
        fs.copyFileSync(tmpPath, fixturePath);
        console.log(`Updated fixture: ${fixturePath}`);
        fs.unlinkSync(tmpPath);
        continue;
    }
    try {
        const expected = omitCapturedAt(readJson(fixturePath));
        const actual = omitCapturedAt(readJson(tmpPath));
        assert.deepStrictEqual(actual, expected);
        console.log(`✔ Fixture matches: ${fixturePath}`);
    }
    catch (err) {
        console.error(`✖ Fixture diff for ${fixturePath}`);
        console.error(err);
        failed = true;
    }
    finally {
        fs.unlinkSync(tmpPath);
    }
}
if (failed) {
    process.exitCode = 1;
}
