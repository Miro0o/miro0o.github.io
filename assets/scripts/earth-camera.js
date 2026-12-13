(() => {
  // Both the mosaic texture and the first frame of the home globe use this pose.
  const radians = Math.PI / 180;
  const latitude = -21 * radians;
  const longitude = 92.1694 * radians;
  const sinTilt = Math.sin(latitude);
  const cosTilt = Math.cos(latitude);
  window.earthOrientation = { longitude, sinTilt, cosTilt };

  const polarRatio = 6356.752 / 6378.137;
  const limbRatio = Math.hypot(polarRatio * cosTilt, sinTilt);

  // The home crop reaches the Bay of Bengal. Use 14°N on its central meridian
  // as a framing reference for shallower illustrations.
  const bayDepth = Math.cos(14 * radians - latitude);

  function coastalPerspective(groundHeight, verticalRadius) {
    const north = Math.max(0, 1 - 0.96 * groundHeight / verticalRadius);
    const depth = Math.sqrt(1 - north * north);
    // Inverse camera distance in globe radii; zero is the orthographic home view.
    return Math.max(0, (bayDepth - depth) / (1 - bayDepth * depth));
  }

  window.getEarthView = (width, height, scene = "home") => {
    const viewport = document.documentElement;
    const widthZoom = Math.max(0.43, Math.min(1.08, 0.26 + 320 / viewport.clientWidth));
    const heightLimit = Math.max(viewport.clientHeight * 0.65, viewport.clientHeight - 108);
    const compactZoom = Math.min(widthZoom, heightLimit / viewport.clientWidth);

    // Specify how far the wide horizon falls from the centre to either margin.
    // For a half-chord of 0.5 frame widths and sag s, the radius is (0.25 + s²) / (2s).
    // The shared reference crop is at most 396 mosaic tiles wide.
    const panoramaWidth = Math.min(viewport.clientWidth, 396 * 5.5);
    const panoramaDrop = Math.max(viewport.clientHeight * 0.16, (viewport.clientHeight - 210) * 0.4);
    const edgeDrop = Math.min(0.19, panoramaDrop / panoramaWidth, 0.77 * height / width);
    const sag = edgeDrop / limbRatio;
    const wideZoom = (0.25 + sag * sag) / (2 * sag);
    const t = Math.max(0, Math.min(1, (viewport.clientWidth - 880) / 144));
    const wide = t * t * (3 - 2 * t);
    const radius = width * (compactZoom + (wideZoom - compactZoom) * wide);
    const verticalRadius = radius * limbRatio;

    const compactRadius = width * compactZoom;
    const portraitHorizon = Math.max(height * 22 / 64, height - compactRadius * 0.86);
    let compactSky = Math.min(portraitHorizon, Math.max(height * 0.08, height - compactRadius * 0.54));
    // Give the home pin room near the lower edge as the camera comes closer.
    let wideSky = Math.min(compactSky, Math.max(height * 0.08, height - verticalRadius * 0.38));
    if (scene === "mosaic") {
      wideSky = Math.max(height * 0.17, compactSky + height * 0.04);
      // Keep the lower edge within the mosaic's upper-hemisphere texture.
      compactSky = Math.max(compactSky * 0.8, height - verticalRadius);
    }
    wideSky = Math.min(wideSky, height * 0.96 - width * edgeDrop);
    const horizon = compactSky + (wideSky - compactSky) * wide;
    const perspective = scene === "mosaic" ? coastalPerspective(height - horizon, verticalRadius) : 0;
    return { radius, verticalRadius, horizon, centerX: width / 2, centerY: horizon + verticalRadius, perspective };
  };
})();
