# Scope Lock

This project generates a deterministic UI/UX blueprint JSON from public webpages.

In scope:
- Layout tree and element metadata
- Computed visual styles and design tokens
- Reusable component detection
- Hover/focus/active state diffs
- Scroll-triggered reveal effects (basic opacity/transform)

Out of scope:
- Business logic, APIs, authentication, or data fetching
- Backend generation or scraping private data
- SEO/content strategy
- Canvas/WebGL/3D rendering capture

Principles:
- Missing data is omitted (never guessed)
- Output aims to be deterministic across runs
