(() => {
  const masterPage = document.getElementById("academic-right");
  const topics = Array.from(masterPage.querySelectorAll("[data-source-for]"), source => {
    const section = document.getElementById(source.dataset.sourceFor);
    const heading = source.closest("header").querySelector("h2");
    return { section, heading, source };
  });
  let activeTopic;

  const updateReadingSource = () => {
    const current = topics.find(({ section, heading }) => {
      if (!section.open) return false;
      // The open details element includes both the summary and the notes.
      const bounds = section.getBoundingClientRect();
      if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return false;
      const title = heading.getBoundingClientRect();
      const readingLine = title.top + title.height / 2;
      return bounds.top <= readingLine && readingLine < bounds.bottom;
    });
    if (current === activeTopic) return;

    // Keep the topic at the reading line when the sticky header changes height.
    const anchor = (current || activeTopic).section;
    const previousTop = anchor.getBoundingClientRect().top;
    if (activeTopic) activeTopic.source.hidden = true;
    if (current) current.source.hidden = false;
    activeTopic = current;
    const shift = anchor.getBoundingClientRect().top - previousTop;
    if (Math.abs(shift) >= 1) window.scrollBy(0, shift);
  };

  function followReadingFragment() {
    const target = document.getElementById(location.hash.slice(1));
    const part = target?.closest(".study-part");
    if (!part) return;
    const header = part.querySelector("header");
    const section = target.closest(".study-question") || part.querySelector(".study-question");
    if (!section) return;
    section.open = true;

    const scrollTarget = header.contains(target) ? section : target;
    const stickyTop = parseFloat(getComputedStyle(header).top) || 0;
    // Leave room for the sticky header above a linked note on mobile.
    const scrollToTarget = () => {
      masterPage.style.setProperty("--study-anchor-offset", (header.offsetHeight + stickyTop + 8) + "px");
      scrollTarget.scrollIntoView();
    };
    const previousHeight = header.offsetHeight;
    scrollToTarget();
    updateReadingSource();
    if (header.offsetHeight !== previousHeight) scrollToTarget();
  }

  masterPage.addEventListener("toggle", updateReadingSource, true);
  window.addEventListener("scroll", updateReadingSource, { passive: true });
  window.addEventListener("resize", updateReadingSource);

  window.addEventListener("hashchange", followReadingFragment);
  window.addEventListener("pageshow", event => {
    if (!event.persisted) followReadingFragment();
    updateReadingSource();
  });
  followReadingFragment();
  updateReadingSource();
})();
