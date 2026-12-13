(() => {
  const main = document.querySelector(".academic-main");
  const viewer = document.getElementById("academic-image-viewer");
  const viewport = viewer.querySelector(".knowledge-viewport");
  const imageButton = viewport.querySelector(".knowledge-diagram");
  const viewerImage = imageButton.querySelector("img");
  const viewerCaption = viewer.querySelector(".diagram-caption");
  const viewerCredit = document.getElementById("academic-viewer-credit");
  const zoomAction = viewer.querySelector("[data-viewer-zoom]");
  let sourceImage = null;

  function fullSource(image) {
    if (document.documentElement.dataset.theme === "night" && image.dataset.fullNightSrc) {
      return image.dataset.fullNightSrc;
    }
    return image.dataset.fullSrc || image.getAttribute("src");
  }

  const zoom = setupDiagramZoom(viewer, updateZoomControls);
  function updateZoomControls() {
    if (!viewer.open) return;
    const zoomed = zoom.isZoomed();
    const width = Number(viewerImage.getAttribute("width")) || viewerImage.naturalWidth;
    const height = Number(viewerImage.getAttribute("height")) || viewerImage.naturalHeight;
    const fits = !zoomed &&
      width <= viewport.clientWidth && height <= viewport.clientHeight;
    imageButton.disabled = fits;
    zoomAction.hidden = fits;
    zoomAction.textContent = zoomed ? "Fit to screen" : "Actual size";
  }

  function clearPreview() {
    imageButton.style.removeProperty("background-image");
    viewerImage.removeAttribute("width");
    viewerImage.removeAttribute("height");
    viewerImage.style.removeProperty("--original-width");
    viewerImage.style.removeProperty("--original-ratio");
  }

  viewerImage.addEventListener("load", () => {
    if (!viewerImage.complete) return;
    clearPreview();
    updateZoomControls();
  });
  viewerImage.addEventListener("error", () => {
    clearPreview();
    const preview = sourceImage?.currentSrc;
    if (preview && viewerImage.src !== preview) viewerImage.src = preview;
  });
  new ResizeObserver(updateZoomControls).observe(viewport);
  zoomAction.addEventListener("click", () => zoom.toggleZoom());
  for (const trigger of main.querySelectorAll('[aria-controls="academic-image-viewer"]')) {
    trigger.addEventListener("click", () => {
      sourceImage = trigger.querySelector("img");
      clearPreview();
      viewerImage.alt = sourceImage.alt;
      viewerImage.src = fullSource(sourceImage);
      // Keep the preview visible and zoomable at the original's dimensions while it loads.
      if (!viewerImage.complete && sourceImage.currentSrc && sourceImage.currentSrc !== viewerImage.src) {
        const width = Number(sourceImage.getAttribute("width"));
        const height = Number(sourceImage.getAttribute("height"));
        imageButton.style.backgroundImage = `url("${sourceImage.currentSrc}")`;
        viewerImage.width = width;
        viewerImage.height = height;
        viewerImage.style.setProperty("--original-width", width + "px");
        viewerImage.style.setProperty("--original-ratio", width / height);
      }
      if (trigger.classList.contains("study-diagram")) setDiagramSource(viewerCaption, fullSource(sourceImage));
      const credit = document.getElementById(trigger.getAttribute("aria-describedby"));
      viewerCredit.textContent = credit?.textContent.trim() ?? "";
      viewerCredit.hidden = !credit;
      if (zoom.isZoomed()) zoom.setZoomed(false);
      viewer.showModal();
      viewport.scrollTo(0, 0);
      updateZoomControls();
    });
  }
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer || event.target === viewport) viewer.close();
  });
  viewer.addEventListener("close", () => {
    if (viewer.open) return;
    sourceImage?.closest("button").focus({ preventScroll: true });
    sourceImage = null;
    clearPreview();
    viewerImage.removeAttribute("src");
    viewerImage.alt = "";
  });

  const diagrams = Array.from(main.querySelectorAll(".study-diagram img[data-night-src]"), image => ({
    image,
    daySrc: image.getAttribute("src")
  }));

  for (const { image, daySrc } of diagrams) {
    const caption = document.createElement("figcaption");
    setDiagramSource(caption, image.dataset.fullSrc || daySrc);
    if (caption.hidden) continue;
    caption.className = "diagram-caption";
    const button = image.closest(".study-diagram");
    const figure = document.createElement("figure");
    figure.className = "study-figure";
    button.before(figure);
    figure.append(button, caption);
  }

  const updateDiagrams = () => {
    const night = document.documentElement.dataset.theme === "night";
    for (const { image, daySrc } of diagrams) {
      const src = night ? image.dataset.nightSrc : daySrc;
      if (image.getAttribute("src") !== src) image.src = src;
    }
    if (sourceImage && viewerImage.getAttribute("src") !== fullSource(sourceImage)) {
      viewerImage.src = fullSource(sourceImage);
    }
  };
  updateDiagrams();
  document.addEventListener("themechange", updateDiagrams);
})();
