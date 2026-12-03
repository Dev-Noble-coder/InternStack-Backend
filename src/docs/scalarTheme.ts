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
  border-radius: 10px;
}

button {
  transition: transform 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
}

button:hover {
  transform: translateY(-1px);
}

pre,
code {
  border-radius: 12px;
}

@media (max-width: 720px) {
  body {
    letter-spacing: 0;
  }
}
`;
