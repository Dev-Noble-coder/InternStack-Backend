/** Small, docs-only behavior enhancements layered onto Scalar's rendered page. */
export const scalarSidebarScript = String.raw`
(() => {
  const rootAttribute = "data-internstack-sidebar-closed";

  const install = () => {
    const sidebar = document.querySelector(".sidebar, .scalar-sidebar")
      ?? [...document.querySelectorAll("[class*='sidebar']")].find((element) =>
        element.querySelector(".scalar-sidebar-items, [class*='sidebar-items']"),
      );
    if (!sidebar || document.querySelector("[data-internstack-sidebar-toggle]")) return Boolean(sidebar);
    sidebar.setAttribute("data-internstack-sidebar-container", "");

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
    if (install()) observer.disconnect();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  install();
  window.setTimeout(() => observer.disconnect(), 10000);
})();
`;
