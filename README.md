# UI/UX Blueprint Generator

Generate a deterministic UI/UX blueprint JSON for any public website using Playwright (Chromium). The blueprint captures layout, visual styles, tokens, reusable components, hover/focus/active states, and scroll-triggered visual reveals for desktop (1440×900) and mobile (390×844).

## What it does (and does not)
- ✅ Captures visual/UI-only aspects: layout tree, computed styles, design tokens, repeated components, hover/focus/active state diffs, scroll reveal effects, simple interactions (role/pointer hints).
- ❌ No business logic, APIs, authentication, data fetching, SEO, Canvas/WebGL/3D, or stateful app logic. Missing data is omitted, never guessed.

## Quick start
```bash
npm install
# Generate bundle (ZIP) with blueprint.json + screenshots + tokens.css
npm run generate -- https://example.com -o exports/ui-blueprint-bundle.zip
# JSON-only output
npm run generate:json -- https://example.com -o ui-blueprint.json
# Optional: limit viewports
npm run generate -- https://example.com -o exports/ui-blueprint-bundle.zip --viewports desktop
```

## Install (public)
```bash
npx @msdms/ui-blueprint-engine https://example.com -o exports/ui-blueprint-bundle.zip
```

If Playwright Chromium is missing on your machine, install it once:
```bash
npx playwright install chromium
```

## Web UI (public)
```bash
npx ui-blueprint-web
# then open http://127.0.0.1:3000
```

### Demo
```bash
npm run demo
```
Outputs to `demo-output/ui-blueprint.json` and prints counts of elements, components, hover states, and scroll effects.

### Fixtures regression test
```bash
npm run test:fixtures          # compare against fixtures
npm run test:fixtures -- --update  # regenerate fixtures
```

## Output shape (excerpt)
```jsonc
{
  "meta": { "sourceUrl": "", "capturedAt": "", "viewports": ["desktop", "mobile"] },
  "tokens": { "colors": {"palette": [], "semantic": {}}, "typography": {}, "spacing": [], "radii": [], "shadows": [] },
  "breakpoints": { "desktop": {...}, "mobile": {...} },
  "components": {},
  "layoutTree": { "desktop": {...}, "mobile": {...} },
  "animations": {},
  "interactions": [],
  "states": { "desktop": {"node-1": {"hover": {...}}}, ... },
  "scrollEffects": { "desktop": {"node-2": {"triggerOffset": 0.7, ...}}, ... }
}
```

## How it works (high level)
1) Playwright renders each viewport; waits for network idle, font load, and animation settle windows.
2) In-page script tags elements with `data-uib-id`, walks the DOM, and records bounding boxes + computed styles.
3) CSS transitions are recorded as lightweight animations; interactions are inferred from roles/pointer hints.
4) Hover/focus/active states are probed via Playwright actions; only changed style properties (color, background, border, shadow, transform, opacity) are kept.
5) Scroll effects are detected by stepping scroll and observing opacity/transform changes when elements enter view.
6) Tokens, components, and trees are normalized (sorted, rounded) for deterministic output, then validated with Zod before writing.

## Known limitations
- Keyframes are not deeply sampled; only CSS transitions and simple before/after style diffs are captured.
- Interaction detection is heuristic (roles, cursor pointer); no JS business logic is executed beyond load.
- Scroll capture tracks only opacity/transform changes; complex timelines/parallax physics are out of scope.
- Screenshots are only included when generating a ZIP bundle.

## Legal & ethical positioning
- This tool captures UI/UX for reconstruction, not business logic or proprietary data.
- Use only on sites you are permitted to analyze and recreate.
- Output is for rebuilding visuals; it does not include backend, APIs, or confidential logic.

## Project structure
- `src/cli.ts` — CLI entrypoint; validates and writes blueprint.
- `src/browser.ts` — Playwright session management.
- `src/capture.ts` — DOM/style capture, hover/focus/active probing, scroll effect detection.
- `src/tokens.ts` — design token inference.
- `src/components.ts` — repeated component detection.
- `src/normalizer.ts` — blueprint assembly.
- `src/normalize.ts` — deterministic ordering/rounding.
- `src/schema/blueprint.schema.ts` — Zod schema + validation.
- `scripts/demo.ts` — demo run and summary.
- `scripts/test-fixtures.ts` — fixture regeneration/comparison.
- `fixtures/` — golden blueprints (example, stripe, vercel).
- `SCOPE_LOCK.md` — guardrails on scope (no business logic, no APIs, no hallucination).

## Rebuild prompt example (for Cursor/LLM-based generators)
“Generate a pixel-perfect React + Tailwind + Framer Motion UI from this blueprint. Match spacing, layout, typography, colors, hover/active states, and scroll-reveal motion exactly. Do not add business logic or APIs.”
