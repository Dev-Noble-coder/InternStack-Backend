/** Small, docs-only behavior enhancements layered onto Scalar's rendered page. */
export const scalarSidebarScript = String.raw`
(() => {
  const rootAttribute = "data-internstack-sidebar-closed";

  const markRenderedSurfaces = () => {
    const dark = Boolean(document.querySelector(".dark-mode"));
    document.documentElement.setAttribute("data-internstack-doc-theme", dark ? "dark" : "light");

    const action = document.querySelector(".show-api-client-button")
      ?? document.querySelector(".operation-action--send, .operation-action--receive")
      ?? [...document.querySelectorAll("button")].find((element) =>
        element.textContent?.replace(/\s+/g, " ").trim().includes("Test Request"),
      );
    if (action) {
      let surface = action;
      for (let depth = 0; depth < 8 && surface; depth += 1) {
        const className = typeof surface.className === "string" ? surface.className : "";
        if (/operation-example|examples|scalar-card|endpoints-card/i.test(className)) break;
        surface = surface.parentElement;
      }
      const example = action.closest(".operation-example-card") ?? surface ?? action.parentElement;
      example?.setAttribute("data-internstack-example", "");
      if (dark) {
        example?.style.setProperty("background", "#1d1d1f", "important");
      } else {
        example?.style.setProperty("background", "#f5f5f7", "important");
      }
    }

    for (const button of document.querySelectorAll(".show-api-client-button")) {
      button.setAttribute("data-internstack-test-request", "");
      button.style.setProperty("border-radius", "999px", "important");
      button.style.setProperty("border", "0", "important");
      button.style.setProperty("color", dark ? "#f5f5f7" : "#1d1d1f", "important");
      button.style.setProperty("background", dark ? "#4a4a4c" : "#e5e5e7", "important");
    }
  };

  const decoratePageContent = () => {
    for (const button of document.querySelectorAll("main button")) {
      if (!/copy\s+as\s+markdown/i.test(button.textContent ?? "") || button.hasAttribute("data-internstack-copy-bound")) continue;
      button.setAttribute("data-internstack-copy-bound", "");
      button.addEventListener("click", () => {
        const original = button.innerHTML;
        button.innerHTML = '<span aria-hidden="true">✓</span><span>Copied</span>';
        window.setTimeout(() => { button.innerHTML = original; }, 1500);
      });
    }

    for (const toggle of document.querySelectorAll("main button")) {
      if (!/^show\s+schema$/i.test(toggle.textContent?.replace(/\s+/g, " ").trim() ?? "")
        || toggle.hasAttribute("data-internstack-schema-toggle")) continue;
      toggle.setAttribute("data-internstack-schema-toggle", "");
      const wrapper = document.createElement("div");
      wrapper.className = "internstack-schema-segmented-control";
      wrapper.setAttribute("role", "tablist");
      const example = document.createElement("button");
      const schema = document.createElement("button");
      example.type = schema.type = "button";
      example.textContent = "Example";
      schema.textContent = "Schema";
      example.setAttribute("role", "tab");
      schema.setAttribute("role", "tab");
      const sync = () => {
        const active = toggle.getAttribute("aria-pressed") === "true" || toggle.getAttribute("data-active") === "true";
        example.setAttribute("aria-selected", String(!active));
        schema.setAttribute("aria-selected", String(active));
      };
      example.addEventListener("click", () => { if (toggle.getAttribute("aria-pressed") === "true") toggle.click(); sync(); });
      schema.addEventListener("click", () => { if (toggle.getAttribute("aria-pressed") !== "true") toggle.click(); sync(); });
      wrapper.append(example, schema);
      toggle.before(wrapper);
      toggle.hidden = true;
      sync();
    }

    for (const block of document.querySelectorAll("main pre, main .code-block, main .t-code-block")) {
      const url = block.textContent?.match(/https?:\/\/[^\s"']+/)?.[0];
      if (url && !block.hasAttribute("title")) block.setAttribute("title", url);
    }
  };

  const install = () => {
    const sidebar = document.querySelector(".t-doc__sidebar")
      ?? document.querySelector(".scalar-sidebar-items")?.closest("aside, nav");
    if (sidebar) sidebar.setAttribute("data-internstack-sidebar-container", "");
    if (document.querySelector("[data-internstack-sidebar-toggle]")) return Boolean(sidebar);

    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("data-internstack-sidebar-toggle", "");
    button.setAttribute("aria-label", "Close navigation sidebar");
    button.setAttribute("aria-expanded", "true");
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="4.5" width="17" height="15" rx="3"></rect><path d="M9 5v14"></path></svg>';
    button.addEventListener("click", () => {
      const closed = document.documentElement.toggleAttribute(rootAttribute);
      button.setAttribute("aria-expanded", String(!closed));
      button.setAttribute("aria-label", closed ? "Open navigation sidebar" : "Close navigation sidebar");
    });
    document.body.append(button);
    return true;
  };

  const observer = new MutationObserver(() => {
    install();
    markRenderedSurfaces();
    decoratePageContent();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  install();
  markRenderedSurfaces();
  decoratePageContent();
  window.setTimeout(() => observer.disconnect(), 30000);
})();
`;
