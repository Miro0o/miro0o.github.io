(() => {
  const overview = document.querySelector(".thinking-overview");
  const knowledgePanel = document.getElementById("human-knowledge");
  const gallery = knowledgePanel.querySelector(".knowledge-gallery");
  const diagramButton = gallery.querySelector(".knowledge-diagram");
  const diagramImage = diagramButton.querySelector("img");
  const diagramCaption = knowledgePanel.querySelector(".diagram-caption");
  const knowledgeClose = knowledgePanel.querySelector(".thinking-panel-close");
  const diagramStatus = knowledgePanel.querySelector('[role="status"]');
  const arrows = [...knowledgePanel.querySelectorAll(".knowledge-arrow")];
  const diagrams = {
    universe: {
      title: "Universe & Human Intelligence",
      src: diagramImage.getAttribute("src"),
      nightSrc: diagramImage.dataset.nightSrc,
      alt: diagramImage.alt,
      neighbors: { up: "human", left: "computer", right: "ai", down: "csIntelligence" }
    },
    csIntelligence: {
      title: "Computer Science and Intelligence",
      src: "assets/images/collections/CS_and_Intelligence.excalidraw.svg#artwork",
      nightSrc: "assets/images/collections/CS_and_Intelligence-night.excalidraw.svg#artwork",
      alt: "A concept map tracing how computer science approaches logic, emotion, and self-awareness in human and artificial intelligence.",
      neighbors: { up: "universe" }
    },
    human: {
      title: "Human and Knowledge",
      src: "assets/images/collections/Human_and_knowledge.excalidraw.svg?v=2#artwork",
      nightSrc: "assets/images/collections/Human_and_knowledge-night.excalidraw.svg#artwork",
      alt: "A map of human knowledge connecting nature, society, and human intelligence across space and time.",
      neighbors: { down: "universe" }
    },
    computer: {
      title: "Computer Architecture and Computer Science",
      src: "assets/images/collections/computer_architecture_and_computer_science.excalidraw.svg?v=2#artwork",
      nightSrc: "assets/images/collections/computer_architecture_and_computer_science-night.excalidraw.svg#artwork",
      alt: "A diagram tracing real-world problems through algorithms, applications, the operating system, and computer hardware.",
      neighbors: { right: "universe", down: "web" }
    },
    web: {
      title: "Web and Internet Architecture",
      src: "assets/images/collections/web_and_Internet_arch.excalidraw.svg#artwork",
      nightSrc: "assets/images/collections/web_and_Internet_arch-night.excalidraw.svg#artwork",
      alt: "A network diagram tracing requests from web clients through local networks, ISPs, and proxies to web servers, caches, and databases.",
      neighbors: { up: "computer", down: "languageProcessing" }
    },
    languageProcessing: {
      title: "Language and Programming Language Processing",
      src: "assets/images/collections/Language_and_Programming_Language_Processing.svg#artwork",
      nightSrc: "assets/images/collections/Language_and_Programming_Language_Processing-night.svg#artwork",
      alt: "A diagram relating formal grammars and the Chomsky hierarchy to compiler stages from scanning and parsing to machine code generation.",
      neighbors: { up: "web", down: "execution" }
    },
    execution: {
      title: "Application Execution and Computer Data Flow",
      src: "assets/images/collections/application_execution_and_computer_data_flow.excalidraw.svg#artwork",
      nightSrc: "assets/images/collections/application_execution_and_computer_data_flow-night.excalidraw.svg#artwork",
      alt: "A diagram following source code through compilation, linking, and loading, then tracing instructions and data through the CPU, memory, storage, and I/O devices.",
      neighbors: { up: "languageProcessing" }
    },
    ai: {
      title: "AI Layer",
      src: "assets/images/collections/AI-Layer.excalidraw.svg?v=2#artwork",
      nightSrc: "assets/images/collections/AI-Layer-night.excalidraw.svg#artwork",
      alt: "A diagram connecting language and multimodal models with tool use, agents, and embodied AI.",
      neighbors: { left: "universe" }
    }
  };
  let currentId = "universe";

  const sourceForTheme = (diagram) => (
    document.documentElement.dataset.theme === "night" && diagram.nightSrc ? diagram.nightSrc : diagram.src
  );

  const updateImage = () => {
    const diagram = diagrams[currentId];
    const src = sourceForTheme(diagram);
    if (diagramImage.getAttribute("src") !== src) diagramImage.src = src;
    diagramImage.toggleAttribute("data-day-only", !diagram.nightSrc);
  };

  const showDiagram = (id) => {
    const previousId = currentId;
    const arrowHadFocus = arrows.includes(document.activeElement);
    currentId = id;
    gallery.dataset.diagram = id;
    const diagram = diagrams[id];
    updateImage();
    diagramButton.setAttribute("aria-label", `Zoom ${diagram.title}`);
    diagramImage.alt = diagram.alt;
    diagramStatus.textContent = diagram.title;
    setDiagramSource(diagramCaption, diagram.src);

    for (const arrow of arrows) {
      const targetId = diagram.neighbors[arrow.dataset.direction];
      arrow.hidden = !targetId;
      if (!targetId) continue;
      arrow.title = diagrams[targetId].title;
      arrow.setAttribute("aria-label", `View ${arrow.title}`);
      if (arrowHadFocus && targetId === previousId) arrow.focus({ preventScroll: true });
    }
  };

  document.addEventListener("themechange", () => {
    if (!knowledgePanel.hidden) updateImage();
  });

  const { isZoomed, setZoomed } = setupDiagramZoom(knowledgePanel, (zoomed) => {
    knowledgeClose.querySelector(".knowledge-close-label").textContent = zoomed ? "Zoom out" : "Close";
    knowledgeClose.querySelector('[aria-hidden="true"]').textContent = zoomed ? "−" : "×";
    knowledgeClose.setAttribute("aria-label", zoomed ? "Zoom out" : "Close Human Knowledge");
  });

  const move = (direction) => {
    const destination = diagrams[currentId].neighbors[direction];
    if (destination) showDiagram(destination);
  };

  for (const arrow of arrows) {
    arrow.addEventListener("click", () => move(arrow.dataset.direction));
  }

  knowledgePanel.addEventListener("keydown", (event) => {
    if (isZoomed() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    move(event.key.slice(5).toLowerCase());
  });

  let touchStart = null;
  gallery.addEventListener("touchstart", (event) => {
    touchStart = !isZoomed() && event.touches.length === 1 && !event.target.closest("a, .knowledge-arrow")
      ? event.touches[0] : null;
  }, { passive: true });
  gallery.addEventListener("touchcancel", () => { touchStart = null; });
  gallery.addEventListener("touchend", (event) => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.clientX;
    const dy = event.changedTouches[0].clientY - touchStart.clientY;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return;
    event.preventDefault();
    // Drag the current diagram away to reveal its neighbor on the opposite side.
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? "left" : "right");
    else move(dy > 0 ? "up" : "down");
  }, { passive: false });

  let activeCard = null;

  const closePanel = () => {
    if (!activeCard) return;
    const { button, panel } = activeCard;
    if (panel === knowledgePanel && isZoomed()) {
      setZoomed(false);
      return;
    }
    activeCard = null;
    panel.querySelector(".experience-song iframe")?.remove();
    panel.hidden = true;
    overview.inert = false;
    button.setAttribute("aria-expanded", "false");
    button.focus({ preventScroll: true });
  };

  for (const button of overview.querySelectorAll("button[aria-controls]")) {
    const panel = document.getElementById(button.getAttribute("aria-controls"));
    const close = panel.querySelector(".thinking-panel-close");
    const playerTemplate = panel.querySelector(".experience-song template");

    button.addEventListener("click", () => {
      if (activeCard) return;
      activeCard = { button, panel };
      button.setAttribute("aria-expanded", "true");
      overview.inert = true;
      if (panel === knowledgePanel) showDiagram("universe");
      panel.hidden = false;
      if (playerTemplate) playerTemplate.after(playerTemplate.content.cloneNode(true));
      close.focus({ preventScroll: true });
    });
    close.addEventListener("click", closePanel);
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePanel();
  });
})();
