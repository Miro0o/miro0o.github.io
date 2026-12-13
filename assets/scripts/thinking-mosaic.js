(() => {
  const scene = document.querySelector(".thinking-mosaic-scene");
  const land = document.querySelector(".thinking-mosaic-art");
  const image = land.querySelector("img");
  const canvas = land.querySelector("canvas");
  const samples = document.createElement("canvas");
  samples.width = canvas.width;
  const sampler = samples.getContext("2d");
  const context = canvas.getContext("2d");
  const daySource = image.getAttribute("src");
  const texture = document.createElement("canvas");
  const textureContext = texture.getContext("2d", { willReadFrequently: true });
  let textureSource, texturePixels;

  // A seven-pixel square with a one-pixel gutter on each side.
  const tile = document.createElement("canvas");
  tile.width = tile.height = 9;
  tile.getContext("2d")?.fillRect(1, 1, 7, 7);
  const pattern = context?.createPattern(tile, "repeat");
  canvas.width = samples.width * tile.width;

  function cacheTexture() {
    if (textureSource === image.currentSrc) return;
    texture.width = image.naturalWidth;
    texture.height = image.naturalHeight;
    textureContext.drawImage(image, 0, 0);
    try {
      const rgba = textureContext.getImageData(0, 0, texture.width, texture.height);
      texturePixels = new Uint32Array(rgba.data.buffer);
    } catch (error) {
      // A local file preview may only sample this texture through drawImage.
      if (error.name !== "SecurityError") throw error;
      texturePixels = null;
    }
    textureSource = image.currentSrc;
  }

  function sampleGlobe(view, pitch) {
    const radius = view.radius / pitch;
    const verticalRadius = view.verticalRadius / pitch;
    const centerY = view.centerY / pitch;
    const textureRadius = image.naturalWidth / 2;
    if (!view.perspective) {
      sampler.drawImage(image, samples.width / 2 - radius, view.horizon / pitch, 2 * radius, verticalRadius);
      return;
    }

    cacheTexture();
    const raster = texturePixels && sampler.createImageData(samples.width, samples.height);
    const pixels = raster && new Uint32Array(raster.data.buffer);
    const perspective = view.perspective;
    const focalScale = Math.sqrt(1 - perspective * perspective);
    const rimWidth = 1.25 * verticalRadius / textureRadius;
    const left = Math.max(0, Math.floor(samples.width / 2 - view.centerX / pitch));
    for (let x = left; x < samples.width - left; x += 1) {
      const east = (x + 0.5 - samples.width / 2) / radius;
      if (Math.abs(east) >= 1) continue;
      const limb = centerY - verticalRadius * Math.sqrt(1 - east * east);
      for (let y = Math.max(0, Math.ceil(limb - 0.5)); y < samples.height; y += 1) {
        let sx = textureRadius, sy = 0;
        if (y + 0.5 - limb >= rimWidth) {
          const north = (centerY - y - 0.5) / verticalRadius;
          const depth = Math.sqrt(Math.max(0, 1 - east * east - north * north));
          // Intersect the viewing ray with the sphere, then look up that same point
          // in the orthographic artwork. The limb stays at the shared camera radius.
          const k = focalScale / (1 + perspective * depth);
          sx = Math.floor(textureRadius * (1 + east * k));
          sy = Math.floor(textureRadius * (1 - north * k));
        }
        if (pixels) pixels[y * samples.width + x] = texturePixels[sy * texture.width + sx];
        else sampler.drawImage(texture, sx, sy, 1, 1, x, y, 1, 1);
      }
    }
    if (raster) sampler.putImageData(raster, 0, 0);
  }

  function paint() {
    const frame = scene.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const view = window.getEarthView(frame.width, frame.height, "mosaic");
    scene.style.setProperty("--earth-radius", view.radius + "px");
    scene.style.setProperty("--earth-vertical-radius", view.verticalRadius + "px");
    scene.style.setProperty("--earth-horizon", view.horizon + "px");
    if (!pattern || !sampler || !image.complete || !image.naturalWidth) return;
    const pitch = canvas.getBoundingClientRect().width / samples.width;
    if (!pitch) return;

    // Sample the projected globe once at the centre of each visible tile.
    samples.height = Math.ceil(frame.height / pitch);
    sampler.imageSmoothingEnabled = false;
    sampleGlobe(view, pitch);

    canvas.height = samples.height * tile.height;
    context.imageSmoothingEnabled = false;
    context.drawImage(samples, 0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "destination-in";
    context.fillStyle = pattern;
    context.fillRect(0, 0, canvas.width, canvas.height);
    land.classList.add("is-sampled");
  }

  function setTheme() {
    const source = document.documentElement.dataset.theme === "night" ? image.dataset.nightSrc : daySource;
    if (image.getAttribute("src") !== source) image.src = source;
  }

  image.addEventListener("load", paint);
  document.addEventListener("themechange", setTheme);
  setTheme();
  const resize = new ResizeObserver(paint);
  resize.observe(scene);
  resize.observe(document.documentElement);
})();
