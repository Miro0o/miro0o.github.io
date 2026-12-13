(() => {
  const masterPage = document.getElementById("academic-right");
  const topics = Array.from(masterPage.querySelectorAll("[data-source-for]"), source => ({
    section: document.getElementById(source.dataset.sourceFor),
    source
  }));
  let activeTopic = topics[0];

  const showSource = (topic) => {
    if (topic === activeTopic) return;
    activeTopic.source.hidden = true;
    topic.source.hidden = false;
    activeTopic = topic;
  };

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
    showSource(current);
  };

  function followReadingFragment() {
    const target = document.getElementById(location.hash.slice(1));
    const part = target?.closest(".study-part");
    if (!part) return;
    const header = part.querySelector("header");
    const section = target.closest(".study-question") || part.querySelector(".study-question");
    const topic = topics.find(item => item.section === section);
    if (!topic) return;
    section.open = true;
    showSource(topic);
    // The compact layout stacks both sticky headers in one grid cell. Scroll
    // the actual notes into view, leaving the selected header above them.
    const inset = header.offsetHeight + (parseFloat(getComputedStyle(header).top) || 0) + 8;
    masterPage.style.setProperty("--study-anchor-offset", inset + "px");
    (header.contains(target) ? section : target).scrollIntoView();
  }

  for (const topic of topics) {
    topic.section.addEventListener("focusin", () => showSource(topic));
    topic.section.querySelector("summary").addEventListener("click", () => showSource(topic));
  }
  window.addEventListener("scroll", updateReadingSource, { passive: true });
  window.addEventListener("resize", updateReadingSource);

  document.querySelector(".study-back-to-top").addEventListener("click", updateReadingSource);
  window.addEventListener("hashchange", followReadingFragment);
  window.addEventListener("pageshow", event => {
    if (!event.persisted) followReadingFragment();
    updateReadingSource();
  });
  followReadingFragment();
  updateReadingSource();
})();
