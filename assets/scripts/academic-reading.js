(() => {
  const masterPage = document.getElementById("academic-right");
  const topics = Array.from(masterPage.querySelectorAll("[data-source-for]"), source => ({
    section: document.getElementById(source.dataset.sourceFor),
    source
  }));
  let activeTopic = topics[0];

  const updateReadingSource = () => {
    const height = window.innerHeight;
    const remaining = document.scrollingElement.scrollHeight - window.scrollY - height;
    // Follow the last headings down the viewport when there is little page left to scroll.
    const readingLine = window.scrollY > 0 ? Math.max(height / 3, height - remaining) : 0;
    let current = topics[0];
    for (const topic of topics) {
      if (topic.section.getBoundingClientRect().top > readingLine) break;
      current = topic;
    }
    if (current === activeTopic) return;

    // Keep the topic at the reading line when the sticky header changes height.
    const previousTop = current.section.getBoundingClientRect().top;
    activeTopic.source.hidden = true;
    current.source.hidden = false;
    activeTopic = current;
    const shift = current.section.getBoundingClientRect().top - previousTop;
    if (Math.abs(shift) >= 1) window.scrollBy(0, shift);
  };

  function followReadingFragment() {
    const target = document.getElementById(location.hash.slice(1));
    const part = target?.closest(".study-part");
    if (!part) return;
    const header = part.querySelector("header");
    const section = target.closest(".study-question") || part.querySelector(".study-question");
    if (!topics.some(topic => topic.section === section)) return;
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
