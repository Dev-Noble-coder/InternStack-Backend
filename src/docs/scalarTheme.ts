/** A restrained, system-native theme for the public API reference. */
export const scalarCustomCss = `
:root {
  color-scheme: light;
  --scalar-font: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", sans-serif;
  --scalar-font-code: "SFMono-Regular", ui-monospace, Menlo, Monaco, Consolas, monospace;
  --scalar-color-1: #1d1d1f;
  --scalar-color-2: #6e6e73;
  --scalar-color-3: #86868b;
  --scalar-color-accent: #0071e3;
  --scalar-background-1: #fbfbfd;
  --scalar-background-2: #f5f5f7;
  --scalar-background-3: #ffffff;
  --scalar-border-color: rgba(0, 0, 0, 0.10);
  --scalar-radius: 12px;
  --scalar-radius-lg: 18px;
  --scalar-sidebar-width: 248px;
  --internstack-scroll-track: rgba(0, 0, 0, 0.035);
  --internstack-scroll-thumb: rgba(0, 0, 0, 0.28);
  --internstack-scroll-thumb-hover: rgba(0, 113, 227, 0.62);
  --internstack-code-surface: #f5f5f7;
  --internstack-code-panel: #ffffff;
  --internstack-code-ink: #1d1d1f;
  --internstack-code-muted: #6e6e73;
  --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif;
  --mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  --page-bg: #ffffff;
  --page-surface: #f5f5f7;
  --page-hairline: rgba(0, 0, 0, 0.08);
  --page-primary: #1d1d1f;
  --page-secondary: #6e6e73;
  --page-tertiary: #86868b;
  --page-accent: #007aff;
  --page-muted: rgba(128, 128, 128, 0.16);
  --page-hover: rgba(128, 128, 128, 0.14);
  --page-pressed: rgba(128, 128, 128, 0.22);
  --page-required: rgba(255, 159, 10, 0.16);
  --page-success: #30d158;
  --page-warning: #ff9f0a;
  --page-error: #ff453f;
  --page-ease: cubic-bezier(0.32, 0.72, 0, 1);
  --page-fast: 120ms;
  --page-standard: 200ms;
  --page-print-ink: #000000;
  --page-print-bg: #ffffff;
}

.dark-mode {
  color-scheme: dark;
  --scalar-color-1: #f5f5f7;
  --scalar-color-2: #a1a1a6;
  --scalar-color-3: #86868b;
  --scalar-color-accent: #2997ff;
  --scalar-background-1: #1d1d1f;
  --scalar-background-2: #161617;
  --scalar-background-3: #2c2c2e;
  --scalar-border-color: rgba(255, 255, 255, 0.14);
  --internstack-scroll-track: rgba(255, 255, 255, 0.035);
  --internstack-scroll-thumb: rgba(255, 255, 255, 0.32);
  --internstack-scroll-thumb-hover: rgba(41, 151, 255, 0.78);
  --internstack-code-surface: #1d1d1f;
  --internstack-code-panel: #2c2c2e;
  --internstack-code-ink: #f5f5f7;
  --internstack-code-muted: #a1a1a6;
  --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif;
  --mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  --page-bg: #1c1c1e;
  --page-surface: #2c2c2e;
  --page-hairline: rgba(255, 255, 255, 0.08);
  --page-primary: #f5f5f7;
  --page-secondary: #a1a1a6;
  --page-tertiary: #6e6e73;
  --page-accent: #0a84ff;
  --page-muted: rgba(128, 128, 128, 0.16);
  --page-hover: rgba(128, 128, 128, 0.14);
  --page-pressed: rgba(128, 128, 128, 0.22);
  --page-required: rgba(255, 159, 10, 0.16);
  --page-success: #30d158;
  --page-warning: #ff9f0a;
  --page-error: #ff453f;
  --page-ease: cubic-bezier(0.32, 0.72, 0, 1);
  --page-fast: 120ms;
  --page-standard: 200ms;
  --page-print-ink: #000000;
  --page-print-bg: #ffffff;
}

.light-mode {
  --scalar-code-keyword: #7c3aed;
  --scalar-code-string: #0071a8;
  --scalar-code-number: #b45309;
  --scalar-code-function: #9a3412;
  --scalar-code-builtin: #0071a8;
  --scalar-code-property: #047857;
  --scalar-code-comment: #6e6e73;
  --scalar-code-punctuation: #6e6e73;
}

.dark-mode {
  --scalar-code-keyword: #c4a7ff;
  --scalar-code-string: #5ac8fa;
  --scalar-code-number: #ffb340;
  --scalar-code-function: #ff9f0a;
  --scalar-code-builtin: #5ac8fa;
  --scalar-code-property: #30d158;
  --scalar-code-comment: #a1a1a6;
  --scalar-code-punctuation: #a1a1a6;
}

/* Theme-aware scrollbars: preserve the page surface instead of exposing the
   browser's white scrollbar gutter in dark mode. */
html,
body,
* {
  scrollbar-width: thin;
  scrollbar-color: var(--internstack-scroll-thumb) var(--internstack-scroll-track);
}

::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

::-webkit-scrollbar-track {
  background: var(--internstack-scroll-track);
}

::-webkit-scrollbar-thumb {
  min-height: 36px;
  border: 3px solid transparent;
  border-radius: 999px;
  background-clip: padding-box;
  background-color: var(--internstack-scroll-thumb);
}

::-webkit-scrollbar-thumb:hover {
  background-color: var(--internstack-scroll-thumb-hover);
}

::-webkit-scrollbar-corner {
  background: transparent;
}

::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.light-mode .sidebar,
.dark-mode .sidebar {
  --scalar-sidebar-background-1: var(--scalar-background-2);
  --scalar-sidebar-item-hover-color: var(--scalar-color-1);
  --scalar-sidebar-item-hover-background: color-mix(in srgb, var(--scalar-color-accent) 9%, transparent);
  --scalar-sidebar-item-active-background: color-mix(in srgb, var(--scalar-color-accent) 12%, transparent);
  --scalar-sidebar-border-color: var(--scalar-border-color);
  --scalar-sidebar-color-1: var(--scalar-color-1);
  --scalar-sidebar-color-2: var(--scalar-color-2);
  --scalar-sidebar-color-active: var(--scalar-color-accent);
  --scalar-sidebar-search-background: var(--scalar-background-1);
  --scalar-sidebar-search-border-color: var(--scalar-border-color);
  --scalar-sidebar-search-color: var(--scalar-color-2);
}

body {
  background: var(--scalar-background-1);
  letter-spacing: -0.01em;
}

/* Keep navigation visually distinct from the document content. */
aside,
nav {
  background: color-mix(in srgb, var(--scalar-background-2) 82%, transparent);
  border-color: var(--scalar-border-color) !important;
  backdrop-filter: blur(20px) saturate(125%);
}

main {
  background: var(--scalar-background-1);
}

button,
input,
select,
textarea {
  border-radius: 8px;
}

button {
  transition: box-shadow 140ms ease, background-color 140ms ease;
}

button:hover {
  background-color: var(--scalar-background-2);
}

/* Request actions are semantic controls, not generic pills. Keep send and
   receive states recognizable through color while using the same quiet shape. */
.operation-action--send,
.operation-action--receive {
  border-radius: 8px !important;
  box-shadow: none !important;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.operation-action--send:hover {
  background: color-mix(in srgb, var(--scalar-color-blue) 18%, transparent) !important;
  border-color: color-mix(in srgb, var(--scalar-color-blue) 45%, transparent) !important;
}

.operation-action--receive:hover {
  background: color-mix(in srgb, var(--scalar-color-green) 18%, transparent) !important;
  border-color: color-mix(in srgb, var(--scalar-color-green) 45%, transparent) !important;
}

/* Keep navigation iconography understated: the branded mark is the only
   prominent icon, while Scalar's utility icons use a lighter premium stroke. */
aside svg,
nav svg,
[role="dialog"] svg {
  color: var(--scalar-color-3);
  stroke-width: 1.65;
  transition: color 140ms ease, opacity 140ms ease;
}

aside a,
nav a,
aside [role="button"],
nav [role="button"],
[role="dialog"] [role="option"],
[role="dialog"] button {
  border-radius: 8px;
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}

aside a:hover,
nav a:hover,
aside [role="button"]:hover,
nav [role="button"]:hover {
  color: var(--scalar-color-1);
  background: transparent;
  text-decoration: underline;
  text-decoration-color: var(--scalar-color-accent);
  text-decoration-thickness: 2px;
  text-underline-offset: 5px;
}

[role="dialog"] [role="option"]:hover,
[role="dialog"] button:hover {
  color: var(--scalar-color-1);
  background: var(--scalar-background-2);
}

aside a:focus-visible,
nav a:focus-visible,
aside [role="button"]:focus-visible,
nav [role="button"]:focus-visible,
[role="dialog"] [role="option"]:focus-visible,
[role="dialog"] button:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--scalar-color-accent) 65%, transparent);
  outline-offset: 2px;
}

/* Stable Scalar hooks: active navigation is clear without adding badges or
   persistent color blocks to every item. */
.scalar-sidebar-button {
  border-radius: 8px;
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}

.scalar-sidebar-button:hover {
  color: var(--scalar-color-1);
  background: transparent;
  text-decoration: underline;
  text-decoration-color: var(--scalar-color-accent);
  text-decoration-thickness: 2px;
  text-underline-offset: 5px;
}

.scalar-sidebar-button[aria-current="page"],
.scalar-sidebar-button[aria-selected="true"] {
  color: var(--scalar-color-accent);
  background: transparent;
  text-decoration: underline;
  text-decoration-color: var(--scalar-color-accent);
  text-decoration-thickness: 2px;
  text-underline-offset: 5px;
}

.scalar-sidebar-nested-items[data-open] > .scalar-sidebar-button {
  color: var(--scalar-color-1);
  background: transparent;
}

/* Scalar exposes the sidebar toggle as an accessible button. Give it a
   dependable hit target and a quiet control treatment on desktop and mobile. */
button[aria-label*="sidebar" i],
button[title*="sidebar" i],
.sidebar-toggle,
.scalar-sidebar-toggle,
.scalar-sidebar-toggle--overlay,
button[aria-controls*="sidebar" i] {
  min-width: 32px;
  min-height: 32px;
  border-radius: 8px;
  border: 1px solid var(--scalar-border-color);
  color: var(--scalar-color-2);
}

button[aria-label*="sidebar" i]:hover,
button[title*="sidebar" i]:hover,
.sidebar-toggle:hover,
.scalar-sidebar-toggle:hover,
.scalar-sidebar-toggle--overlay:hover,
button[aria-controls*="sidebar" i]:hover {
  color: var(--scalar-color-accent);
  border-color: color-mix(in srgb, var(--scalar-color-accent) 40%, var(--scalar-border-color));
  background: color-mix(in srgb, var(--scalar-color-accent) 9%, transparent);
}

[data-internstack-sidebar-toggle] {
  position: fixed;
  z-index: 10000;
  top: 14px;
  left: 14px;
  display: grid;
  width: 34px;
  height: 34px;
  min-width: 34px;
  min-height: 34px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--scalar-border-color);
  border-radius: 9px;
  color: var(--scalar-color-2);
  background: color-mix(in srgb, var(--scalar-background-2) 90%, transparent);
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.16);
  backdrop-filter: blur(16px) saturate(130%);
}

[data-internstack-sidebar-toggle] svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

[data-internstack-sidebar-toggle]:hover,
[data-internstack-sidebar-toggle]:focus-visible {
  color: var(--scalar-color-accent);
  border-color: var(--scalar-color-accent);
  background: var(--scalar-background-2);
}

html[data-internstack-sidebar-closed] .t-doc__sidebar,
html[data-internstack-sidebar-closed] [data-internstack-sidebar-container] {
  display: none !important;
}

html[data-internstack-sidebar-closed] .references-layout {
  grid-template-columns: 0 minmax(0, 1fr) !important;
}

.scalar-sidebar-button {
  font-size: 13px;
  line-height: 1.4;
}

/* Reserve a small toolbar row for the sidebar control so it never floats over
   the search field or the first navigation item. */
.t-doc__sidebar {
  box-sizing: border-box;
  padding-top: 56px !important;
}

html[data-internstack-sidebar-closed] .t-doc__sidebar {
  padding-top: 0 !important;
}

.scalar-sidebar-items button,
.scalar-sidebar-items a {
  font-size: 13px;
  line-height: 1.4;
}

.scalar-sidebar-items button:hover,
.scalar-sidebar-items a:hover {
  color: var(--scalar-color-1) !important;
  background: transparent !important;
  box-shadow: none !important;
  text-decoration: underline;
  text-decoration-color: var(--scalar-color-accent);
  text-decoration-thickness: 2px;
  text-underline-offset: 5px;
}

.scalar-sidebar-items [aria-current="page"],
.scalar-sidebar-items [aria-selected="true"] {
  color: var(--scalar-color-accent) !important;
  background: transparent !important;
  box-shadow: none !important;
  text-decoration: underline;
  text-decoration-color: var(--scalar-color-accent);
  text-decoration-thickness: 2px;
  text-underline-offset: 5px;
}

.scalar-sidebar-search {
  border-radius: 8px;
}

/* Keep the shortcut label consistent with the product's command-menu language. */
.scalar-sidebar-search-shortcut {
  min-width: 0;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 4px !important;
  background: transparent !important;
  font-size: 0 !important;
  line-height: 1 !important;
}

.scalar-sidebar-search-shortcut::after {
  display: inline-block;
  content: "⌘ K";
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.01em;
}

.scalar-sidebar-search-shortcut * {
  display: none !important;
}

.operation-action--send,
.operation-action--send:disabled {
  color: var(--scalar-color-blue) !important;
  background: color-mix(in srgb, var(--scalar-color-blue) 10%, transparent) !important;
  border: 1px solid color-mix(in srgb, var(--scalar-color-blue) 35%, transparent) !important;
  border-radius: 8px !important;
  box-shadow: none !important;
}

.operation-action--receive,
.operation-action--receive:disabled {
  color: var(--scalar-color-green) !important;
  background: color-mix(in srgb, var(--scalar-color-green) 10%, transparent) !important;
  border: 1px solid color-mix(in srgb, var(--scalar-color-green) 35%, transparent) !important;
  border-radius: 8px !important;
  box-shadow: none !important;
}

.operation-action--send:disabled,
.operation-action--receive:disabled {
  opacity: 0.58;
}

/* Code examples and their utility controls use the same surface in both
   color modes; Scalar's syntax variables above keep tokens readable. */
.scalar-code-block,
.scalar-code-block-pre,
.scalar-code-block .scalar-code-copy-backdrop {
  color: var(--internstack-code-ink) !important;
  background: var(--internstack-code-panel) !important;
}

.operation-example-card,
.operation-example-card .scalar-card {
  --scalar-card-surface: var(--internstack-code-surface);
  --scalar-card-surface-raised: #ffffff;
  background: var(--internstack-code-surface) !important;
  color: var(--scalar-color-1) !important;
}

html[data-internstack-doc-theme="light"] [data-internstack-example] {
  background: #f5f5f7 !important;
  color: #1d1d1f !important;
  border-color: rgba(0, 0, 0, 0.12) !important;
}

html[data-internstack-doc-theme="light"] [data-internstack-example] .scalar-code-block,
html[data-internstack-doc-theme="light"] [data-internstack-example] pre {
  background: #ffffff !important;
  color: #1d1d1f !important;
}

html[data-internstack-doc-theme="dark"] [data-internstack-example] {
  background: #1d1d1f !important;
  color: #f5f5f7 !important;
  border-color: rgba(255, 255, 255, 0.14) !important;
}

html[data-internstack-doc-theme="dark"] [data-internstack-example] .scalar-code-block,
html[data-internstack-doc-theme="dark"] [data-internstack-example] pre {
  background: #2c2c2e !important;
  color: #f5f5f7 !important;
}

[data-internstack-hide] {
  display: none !important;
}

.dark-mode .operation-example-card,
.dark-mode .operation-example-card .scalar-card,
.operation-example-card.dark-mode,
.operation-example-card.dark-mode .scalar-card {
  --scalar-card-surface: var(--internstack-code-surface);
  --scalar-card-surface-raised: #2c2c2e;
  background: var(--internstack-code-surface) !important;
  color: var(--scalar-color-1) !important;
}

.scalar-code-block {
  border: 1px solid var(--scalar-border-color);
  border-radius: 14px !important;
  box-shadow: none !important;
}

.scalar-code-block button,
.scalar-code-copy,
.scalar-card-header button,
.scalar-card-footer button,
.operation-example-card button,
button[class*="copy"] {
  color: var(--internstack-code-muted) !important;
  background: transparent !important;
  border-color: var(--scalar-border-color) !important;
  border-radius: 8px !important;
  box-shadow: none !important;
}

.scalar-code-block button:hover,
.scalar-code-copy:hover,
.scalar-card-header button:hover,
.scalar-card-footer button:hover,
.operation-example-card button:hover,
button[class*="copy"]:hover {
  color: var(--scalar-color-1) !important;
  background: var(--scalar-background-2) !important;
}

.scalar-code-block .scalar-code-copy-backdrop {
  opacity: 0.92;
}

.operation-example-card,
.endpoints-card,
.scalar-card {
  border-color: var(--scalar-border-color);
}

html[data-internstack-doc-theme="light"] [data-internstack-test-request] {
  color: #1d1d1f !important;
  background: #e5e5e7 !important;
  border: 0 !important;
}

html[data-internstack-doc-theme="dark"] [data-internstack-test-request] {
  color: #f5f5f7 !important;
  background: #4a4a4c !important;
  border: 0 !important;
}

[data-internstack-test-request] svg {
  color: currentColor !important;
}

.show-api-client-button {
  display: inline-flex !important;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 0 16px !important;
  border: 0 !important;
  border-radius: 999px !important;
  font-size: 14px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  box-shadow: none !important;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms ease !important;
}

.show-api-client-button:hover {
  transform: translateY(-1px);
}

html[data-internstack-doc-theme="light"] .show-api-client-button:hover {
  background: #d8d8dc !important;
}

html[data-internstack-doc-theme="dark"] .show-api-client-button:hover {
  background: #5a5a5c !important;
}

pre,
code {
  border-radius: 8px;
}

/* Scalar's search palette is the most prominent transient surface. Keep it
   calm and compact, with Apple's continuous-corner feel where supported. */
[role="dialog"],
[class*="modal"],
[class*="Modal"] {
  border-radius: 18px !important;
  border: 1px solid var(--scalar-border-color) !important;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.28) !important;
}

@supports (corner-shape: squircle) {
  [role="dialog"],
  [class*="modal"],
  [class*="Modal"] {
    corner-shape: squircle;
  }
}

[role="dialog"] input,
[class*="modal"] input,
[class*="Modal"] input {
  border: 0;
  box-shadow: none;
  background: transparent;
}

[role="dialog"] h1,
[role="dialog"] h2,
[role="dialog"] h3,
[class*="modal"] h1,
[class*="modal"] h2,
[class*="modal"] h3,
[class*="Modal"] h1,
[class*="Modal"] h2,
[class*="Modal"] h3 {
  font-size: 1rem;
  line-height: 1.3;
  letter-spacing: -0.015em;
}

[role="dialog"] footer,
[class*="modal"] footer,
[class*="Modal"] footer {
  font-size: 0.75rem;
  opacity: 0.68;
}

@supports not (color: color-mix(in srgb, black, white)) {
  aside,
  nav {
    background: var(--scalar-background-2);
  }

  button:hover {
    background-color: var(--scalar-background-2);
  }

  aside a:hover,
  nav a:hover,
  aside [role="button"]:hover,
  nav [role="button"]:hover {
    background: transparent;
  }

  [role="dialog"] [role="option"]:hover,
  [role="dialog"] button:hover {
    background: var(--scalar-background-2);
  }
}

/* Page-content pass. The sidebar selectors above remain owned by the separate sidebar work. */
main,
.t-doc__main,
.t-doc__content,
.t-doc__content-container {
  min-width: 0;
  overflow-x: clip;
  font-family: var(--font);
}

.t-doc__main,
.t-doc__content,
.t-doc__content-container {
  box-sizing: border-box;
  padding: 56px 48px 96px;
}

.t-doc__main {
  display: grid;
  grid-template-columns: minmax(0, 720px) minmax(0, 440px);
  gap: 56px;
  align-items: start;
  max-width: 1216px;
  margin: 0 auto;
}

.t-doc__content,
.t-doc__content-container {
  max-width: 720px;
}

.t-doc__main > :is(.request-card, .response-card, .operation-example-card, [data-internstack-example]) {
  position: sticky;
  top: 32px;
  max-height: calc(100vh - 64px);
  overflow: auto;
}

main :is(h1, h2, h3, h4) {
  scroll-margin-top: 24px;
}

main :is(.operation-header, .operation-card, .section-container) h1,
main :is(.operation-header, .operation-card, .section-container) h2 {
  max-width: 32ch;
  margin: 6px 0 12px;
  color: var(--page-primary);
  font-size: 28px;
  font-weight: 600;
  line-height: 34px;
  letter-spacing: -0.02em;
}

main :is(p, li) {
  max-width: 70ch;
  color: var(--page-secondary);
  font-size: 15px;
  font-weight: 400;
  line-height: 1.55;
}

main h2 {
  margin-top: 32px;
  font-size: 20px;
  line-height: 26px;
}

main h3,
main h4 {
  margin-top: 32px;
  font-size: 15px;
  line-height: 22px;
}

main a {
  color: var(--page-accent);
  text-decoration: none;
  transition: color var(--page-fast) ease-out;
}

main a:hover { text-decoration: underline; }

main :not(pre) > code {
  padding: 1px 5px;
  border-radius: 5px;
  color: var(--page-primary);
  background: var(--page-muted);
  font-family: var(--mono);
  font-size: 12.5px;
}

main :is(blockquote, .callout, [role="note"]) {
  padding: 12px 16px;
  border: 0;
  border-radius: 12px;
  color: var(--page-secondary);
  background: var(--page-surface);
  font-size: 14px;
}

main :is(table, .parameter-table, .field-table) {
  width: 100%;
  border: 0;
  border-collapse: collapse;
}

main :is(th, td) {
  padding: 10px 12px;
  border: 0;
  border-bottom: 0.5px solid var(--page-hairline);
  text-align: left;
}

main th { color: var(--page-secondary); font-size: 11px; font-weight: 600; }
main :is(td:first-child, th:first-child) { font-family: var(--mono); font-size: 12.5px; }

main :is(.section-header, [data-section-title], [class*="section-title" i]) {
  margin: 32px 0 8px;
  padding-bottom: 8px;
  border-bottom: 0.5px solid var(--page-hairline);
  color: var(--page-secondary);
  font-size: 13px;
  font-weight: 600;
  text-transform: none;
}

main :is(.auth-required, [data-auth-required], [class*="auth-required" i]) {
  display: inline-flex;
  height: 22px;
  box-sizing: border-box;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--page-secondary);
  background: var(--page-muted);
  font-size: 11px;
  font-weight: 500;
  pointer-events: none;
}

main :is(.copy-button, [aria-label*="copy" i], button[data-copy]) {
  min-height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  color: var(--page-secondary);
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  transition: background-color var(--page-fast) ease-out, color var(--page-fast) ease-out;
}

main :is(.copy-button, [aria-label*="copy" i], button[data-copy]):hover { background: var(--page-hover); }
main :is(.copy-button, [aria-label*="copy" i], button[data-copy]):active { background: var(--page-pressed); }

main :is(.parameter-row, .property-row, .response-row, [data-parameter-row], [data-property-row], [data-response-row]) {
  min-height: 44px;
  box-sizing: border-box;
  padding: 10px 0;
  border-bottom: 0.5px solid var(--page-hairline);
  background: transparent;
}

main :is(.parameter-row, .property-row, .response-row, [data-parameter-row], [data-property-row], [data-response-row]) > button:first-child::before {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 8px;
  border-right: 1.5px solid var(--page-tertiary);
  border-bottom: 1.5px solid var(--page-tertiary);
  content: "";
  transform: rotate(-45deg);
  transition: transform var(--page-standard) var(--page-ease), border-color var(--page-fast) ease-out;
}

main :is(.parameter-row, .property-row, .response-row, [data-parameter-row], [data-property-row], [data-response-row])[aria-expanded="true"] > button:first-child::before {
  transform: rotate(45deg);
}

main :is(.parameter-row, .property-row, .response-row, [data-parameter-row], [data-property-row], [data-response-row]) :is(.name, [class*="name" i]) {
  color: var(--page-primary);
  font-family: var(--mono);
  font-size: 13px;
  font-weight: 600;
}

main :is(.parameter-row, .property-row, .response-row, [data-parameter-row], [data-property-row], [data-response-row]) :is(.type, [class*="type" i]) {
  color: var(--page-tertiary);
  font-family: var(--mono);
  font-size: 12px;
}

main :is(.required, [data-required], [class*="required" i]) {
  display: inline-flex;
  min-height: 18px;
  align-items: center;
  padding: 0 6px;
  border-radius: 6px;
  color: var(--page-warning);
  background: var(--page-required);
  font-size: 11px;
}

main :is(.default, .enum, [data-default], [data-enum]) {
  display: inline-flex;
  min-height: 20px;
  align-items: center;
  padding: 1px 6px;
  border-radius: 6px;
  color: var(--page-secondary);
  background: var(--page-muted);
  font-family: var(--mono);
  font-size: 11.5px;
}

main :is(.status-code, [data-status-code]) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: 6px;
  color: var(--page-primary);
  background: var(--page-muted);
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 600;
}

main :is(.status-code, [data-status-code])::before {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  content: "";
  background: var(--page-accent);
}

main :is([data-status-code^="2"], .status-2xx)::before { background: var(--page-success); }
main :is([data-status-code^="4"], .status-4xx)::before { background: var(--page-warning); }
main :is([data-status-code^="5"], .status-5xx)::before { background: var(--page-error); }

main :is(.request-card, .response-card, .operation-example-card, .scalar-card, [data-internstack-example]) {
  border: 0.5px solid var(--page-hairline);
  border-radius: 12px;
  background: var(--page-surface);
  box-shadow: none;
  overflow: hidden;
}

main :is(.request-card, .response-card, .operation-example-card, .scalar-card, [data-internstack-example]) :is(pre, .code, .code-block, .t-code-block) {
  max-width: 100%;
  box-sizing: border-box;
  padding: 12px 16px;
  overflow: auto;
  color: var(--page-primary);
  background: transparent;
  font-family: var(--mono);
  font-size: 12.5px;
  line-height: 1.6;
}

main .token.keyword { color: var(--scalar-code-keyword); }
main .token.string { color: var(--scalar-code-string); }
main .token.number { color: var(--scalar-code-number); }
main .token.function { color: var(--scalar-code-function); }
main .token.comment { color: var(--scalar-code-comment); }
main .token.property { color: var(--scalar-code-property); }

main :is(.test-request, [data-internstack-test-request], button[class*="test-request" i]) {
  min-height: 32px;
  padding: 0 14px;
  border: 0;
  border-radius: 8px;
  color: var(--page-bg);
  background: var(--page-accent);
  font-size: 13px;
  font-weight: 500;
}

main :is(.test-request, [data-internstack-test-request], button[class*="test-request" i]):hover { filter: brightness(1.06); }
main :is(.test-request, [data-internstack-test-request], button[class*="test-request" i]):active { filter: brightness(0.94); }

main :is(.segmented-control, .internstack-schema-segmented-control, [role="tablist"], [role="radiogroup"]) {
  display: inline-flex;
  max-width: 100%;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--page-muted);
  overflow-x: auto;
  scrollbar-width: none;
}

main :is(.segmented-control, .internstack-schema-segmented-control, [role="tablist"], [role="radiogroup"]) > :is(button, [role="tab"], [role="radio"]) {
  min-height: 24px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  color: var(--page-secondary);
  background: transparent;
  font-family: var(--mono);
  font-size: 12px;
}

main :is(.segmented-control, .internstack-schema-segmented-control, [role="tablist"], [role="radiogroup"]) > :is(button, [role="tab"], [role="radio"])[aria-selected="true"] {
  color: var(--page-primary);
  background: var(--page-surface);
}

main :is(input, select, textarea) {
  min-height: 32px;
  box-sizing: border-box;
  border: 0;
  border-radius: 8px;
  color: var(--page-primary);
  background: var(--page-muted);
  font-size: 13px;
}

main :is(input, select, textarea):focus-visible {
  outline: 2px solid var(--page-accent);
  outline-offset: 2px;
}

@media (max-width: 1199px) {
  .t-doc__main { display: block; max-width: 720px; }
  .t-doc__main > :is(.request-card, .response-card, .operation-example-card, [data-internstack-example]) {
    position: static;
    max-height: none;
    margin-top: 32px;
  }
}

@media (max-width: 768px) {
  .t-doc__main,
  .t-doc__content,
  .t-doc__content-container { padding-right: 20px; padding-left: 20px; }
}

@media print {
  .t-doc__sidebar,
  [data-internstack-sidebar-container],
  main :is(.test-request, [data-internstack-test-request], button[class*="test-request" i]) { display: none !important; }
  main, .t-doc__main, .t-doc__content, .t-doc__content-container {
    max-width: none;
    padding: 0;
    color: var(--page-print-ink);
    background: var(--page-print-bg);
  }
  main :is(.parameter-row, .property-row, .response-row, [data-parameter-row], [data-property-row], [data-response-row]) { break-inside: avoid; }
}

@media (prefers-reduced-motion: reduce) {
  main *, main *::before, main *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}

@media (max-width: 720px) {
  body {
    letter-spacing: 0;
  }
}
`;
