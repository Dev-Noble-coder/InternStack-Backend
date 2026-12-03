/** Small, docs-only behavior enhancements layered onto Scalar's rendered page. */
export const scalarSidebarScript = String.raw`
(() => {
  const rootAttribute = "data-internstack-sidebar-closed";

  const markRenderedSurfaces = () => {
    const dark = Boolean(document.querySelector(".dark-mode"));
    document.documentElement.setAttribute("data-internstack-doc-theme", dark ? "dark" : "light");

    const action = document.querySelector(".operation-action--send, .operation-action--receive")
      ?? [...document.querySelectorAll("button")].find((element) =>
        element.textContent?.replace(/\s+/g, " ").trim().includes("Test Request"),
      );
    if (action && !action.closest("[data-internstack-example]")) {
      let surface: Element | null = action;
      for (let depth = 0; depth < 8 && surface; depth += 1) {
        const className = typeof surface.className === "string" ? surface.className : "";
        if (/operation-example|examples|scalar-card|endpoints-card/i.test(className)) break;
        surface = surface.parentElement;
      }
      (surface ?? action.parentElement)?.setAttribute("data-internstack-example", "");
      if (action.textContent?.replace(/\s+/g, " ").trim().includes("Test Request")) {
        action.setAttribute("data-internstack-test-request", "");
      }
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
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  install();
  markRenderedSurfaces();
  window.setTimeout(() => observer.disconnect(), 30000);
})();
`;
