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
}

body {
  background: var(--scalar-background-1);
  letter-spacing: -0.01em;
}

button,
input,
select,
textarea {
  border-radius: 12px;
  corner-shape: squircle;
}

button {
  transition: box-shadow 140ms ease, background-color 140ms ease, opacity 140ms ease;
}

button:hover {
  opacity: 0.86;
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
  border-radius: 11px;
  corner-shape: squircle;
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}

aside a:hover,
nav a:hover,
aside [role="button"]:hover,
nav [role="button"]:hover,
[role="dialog"] [role="option"]:hover,
[role="dialog"] button:hover {
  color: var(--scalar-color-1);
  background: color-mix(in srgb, var(--scalar-color-accent) 9%, transparent);
  box-shadow: inset 2px 0 var(--scalar-color-accent);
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

pre,
code {
  border-radius: 12px;
  corner-shape: squircle;
}

/* Scalar's search palette is the most prominent transient surface. Keep it
   calm and compact, with Apple's continuous-corner feel where supported. */
[role="dialog"],
[class*="modal"],
[class*="Modal"] {
  border-radius: 18px !important;
  corner-shape: squircle;
  border: 1px solid var(--scalar-border-color) !important;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.28) !important;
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

@supports not (corner-shape: squircle) {
  button,
  input,
  select,
  textarea,
  pre,
  code,
  [role="dialog"],
  [class*="modal"],
  [class*="Modal"] {
    corner-shape: round;
  }
}

@supports not (color: color-mix(in srgb, black, white)) {
  aside a:hover,
  nav a:hover,
  aside [role="button"]:hover,
  nav [role="button"]:hover,
  [role="dialog"] [role="option"]:hover,
  [role="dialog"] button:hover {
    background: var(--scalar-background-2);
  }
}

@media (max-width: 720px) {
  body {
    letter-spacing: 0;
  }
}
`;
