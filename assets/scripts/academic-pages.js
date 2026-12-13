(() => {
  const main = document.querySelector(".academic-main");
  const page = main.querySelector(".academic-profile, .academic-study");
  const arrowFor = (direction) => page.querySelector(`[data-direction="${direction}"]`);

  // Keep bookmarks to the sections that originally lived in academic.html.
  function followFragment() {
    const id = location.hash.slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (target) {
      if (page.id === "academic-right") return; // The reading header positions master's note links.
      const details = target.closest("details");
      if (details) {
        details.open = true;
        target.scrollIntoView();
      }
      return;
    }
    if (page.id !== "academic-profile") return;
    const oldFragments = {
      right: ["academic-right", "study-notes-title", "study-logic", "study-deep-learning", "study-axiomatic-systems",
        "study-formal-methods", "study-optimization", "study-transformer", "study-llm-inference", "transformer-attention-credit", "llm-inference-credit"],
      down: ["academic-below", "study-title", "study-philosophy", "study-computer-science"]
    };
    for (const [direction, ids] of Object.entries(oldFragments)) {
      if (ids.includes(id)) location.replace(arrowFor(direction).getAttribute("href") + location.search + location.hash);
    }
  }

  // Carry disclosure state and the return focus across ordinary page links.
  // Browser history owns each visit. A direct visit starts with the HTML defaults.
  const transferKey = "academic-page-turn";
  const questions = [...page.querySelectorAll(".study-question")];
  let panels = history.state?.academicPanels || {};
  let arrival;
  try {
    const turn = JSON.parse(sessionStorage.getItem(transferKey));
    sessionStorage.removeItem(transferKey);
    if (turn?.to === location.href && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
      arrival = turn;
      panels = turn.panels || {};
    }
  } catch { /* Native navigation also works with storage disabled. */ }

  if (panels[page.id]) {
    for (const question of questions) {
      const open = panels[page.id][question.id];
      if (typeof open === "boolean") question.open = open;
    }
  }
  function savePanels() {
    if (questions.length) panels[page.id] = Object.fromEntries(questions.map(q => [q.id, q.open]));
    history.replaceState({ ...history.state, academicPanels: panels }, "");
  }
  page.addEventListener("toggle", event => {
    if (event.target.matches(".study-question")) savePanels();
  }, true);
  page.addEventListener("click", event => {
    const arrow = event.target.closest("a.knowledge-arrow");
    if (!arrow || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const reverse = { up: "down", down: "up", right: "left", left: "right" };
    savePanels();
    try {
      sessionStorage.setItem(transferKey, JSON.stringify({
        to: arrow.href, focus: reverse[arrow.dataset.direction], pointer: event.detail > 0, panels
      }));
    } catch { /* Follow the link normally. */ }
  });
  const back = arrival && arrowFor(arrival.focus);
  if (back) {
    savePanels();
    back.focus({ preventScroll: true, focusVisible: !arrival.pointer });
    if (arrival.pointer && back.matches(":focus-visible")) {
      // Some browsers reset keyboard modality when a new document gains focus.
      back.dataset.pointerFocus = "";
      const clear = () => delete back.dataset.pointerFocus;
      back.addEventListener("blur", clear, { once: true });
      document.addEventListener("keydown", clear, { once: true, capture: true });
    }
    window.scrollTo(0, 0);
  }
  followFragment();
  window.addEventListener("hashchange", followFragment);

  const backToTop = main.querySelector(".study-back-to-top");
  if (backToTop) {
    const updateBackToTop = () => {
      backToTop.toggleAttribute("hidden", window.scrollY <= window.innerHeight);
    };
    window.addEventListener("scroll", updateBackToTop, { passive: true });
    window.addEventListener("resize", updateBackToTop);
    window.addEventListener("pageshow", updateBackToTop);
    updateBackToTop();

    backToTop.addEventListener("click", () => {
      page.querySelector("h1").focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  }

  const canScrollHorizontally = (target) => {
    const region = target.closest(".study-scroll");
    return region && region.scrollWidth > region.clientWidth;
  };

  const touchPointer = window.matchMedia("(pointer: coarse)");
  for (const arrow of page.querySelectorAll(".knowledge-arrow[aria-keyshortcuts]")) {
    const shortcut = arrow.getAttribute("aria-keyshortcuts");
    const updateShortcut = () => {
      if (touchPointer.matches) arrow.removeAttribute("aria-keyshortcuts");
      else arrow.setAttribute("aria-keyshortcuts", shortcut);
    };
    updateShortcut();
    touchPointer.addEventListener("change", updateShortcut);
  }

  // The original arrow buttons also activated on Space release.
  page.addEventListener("keyup", (event) => {
    if (event.key !== " " || !event.target.matches("a.knowledge-arrow")) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    event.target.click();
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === " " && event.target.matches(".knowledge-arrow[href]")) {
      event.preventDefault();
      return;
    }
    if (!event.key.startsWith("Arrow")) return;
    if (event.target !== document.body && !main.contains(event.target)) return;
    if (event.key === "ArrowUp" && document.scrollingElement.scrollTop > 1) return;
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && canScrollHorizontally(event.target)) return;
    const arrow = arrowFor(event.key.slice(5).toLowerCase());
    if (!arrow?.hasAttribute("aria-keyshortcuts")) return;
    event.preventDefault();
    arrow.click();
  });
})();
