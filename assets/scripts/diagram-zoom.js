function setupDiagramZoom(panel, onZoomChange) {
  const viewport = panel.querySelector(".knowledge-viewport");
  const button = viewport.querySelector(".knowledge-diagram");
  const image = button.querySelector("img");
  const isZoomed = () => panel.classList.contains("is-zoomed");

  const setZoomed = (zoomed) => {
    panel.classList.toggle("is-zoomed", zoomed);
    button.setAttribute("aria-pressed", String(zoomed));
    onZoomChange(zoomed);
    button.focus({ preventScroll: true });
  };

  const toggleZoom = (x, y) => {
    if (isZoomed()) {
      setZoomed(false);
      return;
    }
    const before = image.getBoundingClientRect();
    if ((!image.naturalWidth && !image.hasAttribute("width")) || !before.width || !before.height) return;
    const focusX = x ?? before.left + before.width / 2;
    const focusY = y ?? before.top + before.height / 2;
    setZoomed(true);
    const after = image.getBoundingClientRect();
    // Keep the same detail under the pointer at the image's intrinsic size.
    viewport.scrollBy(
      after.left + (focusX - before.left) / before.width * after.width - focusX,
      after.top + (focusY - before.top) / before.height * after.height - focusY
    );
  };

  let pan = null;
  let dragged = false;
  button.addEventListener("pointerdown", (event) => {
    dragged = false;
    if (!isZoomed() || event.pointerType !== "mouse" || event.button !== 0) return;
    pan = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop
    };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointermove", (event) => {
    if (pan?.id !== event.pointerId) return;
    const dx = event.clientX - pan.x;
    const dy = event.clientY - pan.y;
    if (!dragged && Math.hypot(dx, dy) < 5) return;
    dragged = true;
    viewport.scrollTo(pan.left - dx, pan.top - dy);
  });
  button.addEventListener("lostpointercapture", () => { pan = null; });
  button.addEventListener("click", (event) => {
    if (!event.detail) toggleZoom();
    else if (!dragged) toggleZoom(event.clientX, event.clientY);
  });

  return { isZoomed, setZoomed, toggleZoom };
}
