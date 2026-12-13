(() => {
  const shell = document.querySelector(".cosmos-shell");
  const readout = document.querySelector(".diagram-readout");
  const diagram = document.getElementById("worldmodel-diagram");
  const map = document.getElementById("ascii-map");
  const footerCompanions = document.querySelector(".footer-companions");
  const footerCompanionGroup = document.querySelector(".footer-companion-group");
  const thoughtBubble = document.getElementById("footer-thought");
  const skyWidth = 220;
  const skyHeight = 64;
  let width = 0;
  let height = 0;
  let cellWidth, cellHeight;
  let earth, earthSurfaceCells;
  const spaceCode = " ".charCodeAt(0);
  const rows = [];
  let frame, renderedChars, renderedRegions, renderedClasses;
  const regionNames = ["", "universe", "firework", "earth", "author", "self", "worldmodel"];
  const regionIds = Object.fromEntries(regionNames.map((name, index) => [name, index]));
  const toneNames = [""];
  const toneIds = new Map([["", 0]]);
  const toneIdFor = (tone) => {
    if (!tone) return 0;
    let id = toneIds.get(tone);
    if (id !== undefined) return id;
    id = toneNames.length;
    toneIds.set(tone, id);
    toneNames.push(tone);
    return id;
  };
  const classNameCache = new Map();
  let rotationAngle = window.earthOrientation.longitude;
  let previousTime = 0;
  let isAuthorHovered = false;
  let hoverClearTimer = 0;
  const labels = {
    universe: "The wider universe.",
    firework: "Fireworks over Hong Kong.",
    earth: "Planet earth. The home of all known life.",
    author: "I am here.",
    self: "Where am I?",
    worldmodel: "Human is gazing..."
  };
  const related = {
    universe: ["universe"],
    firework: ["firework"],
    earth: ["earth"],
    author: ["author", "earth"],
    self: ["self", "worldmodel"],
    worldmodel: ["worldmodel", "self"]
  };
  const regionClass = {
    universe: "is-universe",
    firework: "is-firework",
    earth: "is-earth",
    author: "is-author",
    self: "is-self",
    worldmodel: "is-worldmodel"
  };
  const terrainRows = window.EARTH_TERRAIN_ROWS || [];
  const shadeRows = window.EARTH_SHADE_ROWS || [];
  const hasTerrainData = Boolean(terrainRows.length && shadeRows.length);
  const terrainToneByCode = {
    r: "earth-rainforest",
    f: "earth-forest",
    g: "earth-grass",
    d: "earth-dry",
    m: "earth-mountain",
    t: "earth-tundra",
    i: "earth-ice"
  };
  let activeRegion = null;

  const createFrame = () => {
    frame.chars.fill(spaceCode);
    frame.regions.fill(0);
    frame.tones.fill(0);
    return frame;
  };

  const setCell = (target, x, y, char, region, tone = "", paintSpaces = false) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const index = y * width + x;
    if (char !== " " || paintSpaces) target.chars[index] = char.charCodeAt(0);
    if (region) target.regions[index] = regionIds[region];
    if (tone) target.tones[index] = toneIdFor(tone);
  };

  const put = (target, x, y, text, region, tone = "", paintSpaces = false) => {
    [...text].forEach((char, index) => {
      if (char === " " && !paintSpaces) return;
      setCell(target, x + index, y, char, region, tone, paintSpaces);
    });
  };

  const putSprite = (target, x, y, lines, region, tone = "", paintSpaces = false) => {
    lines.forEach((line, index) => put(target, x, y + index, line, region, tone, paintSpaces));
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const toRadians = (degrees) => degrees * Math.PI / 180;

  const earthRotation = () => rotationAngle;

  const { sinTilt, cosTilt } = window.earthOrientation;
  const projectEarthPoint = (longitude, sinLat, cosLat, angle) => {
    const localLon = longitude - angle;
    const front = cosLat * Math.cos(localLon);
    if (front * cosTilt + sinLat * sinTilt <= 0.22) return null;
    const east = cosLat * Math.sin(localLon);
    const north = sinLat * cosTilt - front * sinTilt;

    return {
      x: (earth.centerX + earth.radius * east) / cellWidth - 0.5,
      y: (earth.centerY - earth.verticalRadius * north) / cellHeight - 0.5
    };
  };

  const terrainCodeAt = (lon, lat) => {
    if (!hasTerrainData) return ".";
    const wrappedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
    const x = clamp(Math.floor((wrappedLon + 180) / 360 * terrainRows[0].length), 0, terrainRows[0].length - 1);
    const y = clamp(Math.floor((90 - lat) / 180 * terrainRows.length), 0, terrainRows.length - 1);
    return terrainRows[y]?.[x] || ".";
  };

  const terrainShadeAt = (lon, lat) => {
    if (!hasTerrainData) return 0;
    const wrappedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
    const x = clamp(Math.floor((wrappedLon + 180) / 360 * shadeRows[0].length), 0, shadeRows[0].length - 1);
    const y = clamp(Math.floor((90 - lat) / 180 * shadeRows.length), 0, shadeRows.length - 1);
    return Number(shadeRows[y]?.[x] || 0);
  };

  const landAt = (lon, lat) => terrainCodeAt(lon, lat) !== ".";

  const coastSamples = [
    [-1.8, 0],
    [1.8, 0],
    [0, -1.8],
    [0, 1.8],
    [-2.4, -2.4],
    [2.4, -2.4],
    [-2.4, 2.4],
    [2.4, 2.4]
  ];

  const spriteWidth = (lines) => Math.max(...lines.map((line) => [...line].length));

  const stars = (() => {
    let seed = 9;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    return Array.from({ length: 58 }, () => ({
      x: Math.floor(random() * skyWidth),
      y: Math.floor(random() * 34),
      char: [".", ".", "'", "*", "`", "+"][Math.floor(random() * 6)],
      tone: ["sky-star", "sky-star", "sky-blue", "sky-gold", "sky-violet"][Math.floor(random() * 5)],
      phase: random() * Math.PI * 2
    }));
  })();

  const skySwirls = [
    {
      x: 13,
      y: 11,
      tone: "sky-blue",
      lines: [
        "      .        `-._          .        .",
        "  .      _..-'      `-.   '      _.-'",
        "     .-'        .      '-.  _.-'     .",
        "  .-'      .        .      `"
      ]
    },
    {
      x: 44,
      y: 25,
      tone: "sky-silver",
      lines: [
        "   .      - .      .        .-",
        "      '      .-  '      .-'",
        "  .      _.-'        .-"
      ]
    },
    {
      x: 112,
      y: 12,
      tone: "sky-gold",
      lines: [
        "    .",
        "  --*--       .",
        "    '      --+--",
        "              '"
      ]
    },
    {
      x: 154,
      y: 9,
      tone: "sky-violet",
      lines: [
        "       .-.       .",
        " .  .-'   '-.       .",
        "     '-._.-'   ."
      ]
    },
    {
      x: 174,
      y: 25,
      tone: "sky-blue",
      lines: [
        " .       _..-._       .",
        "    _.-'       '-._",
        " .-'       .       '-."
      ]
    }
  ];

  let nightLightRows = window.NIGHT_LIGHT_ROWS || [];
  let nightLightSamples = nightLightRows.flatMap((row, rowIndex) => [...row].map((char, colIndex) => {
    const level = Number(char);
    if (!level) return null;
    return {
      lon: -180 + (colIndex + 0.5) * 2,
      lat: 90 - (rowIndex + 0.5) * 2,
      intensity: level / 9
    };
  }).filter(Boolean));

  const authorSite = { lon: 114.1694, lat: 22.3193 };
  const authorPin = [
    " . ",
    "/o\\",
    " v "
  ];
  const nightLightPatchOffsets = [
    [0, 0, 1],
    [-0.46, 0, 0.6],
    [0.46, 0, 0.6],
    [0, -0.36, 0.48],
    [0, 0.36, 0.48],
    [-0.7, 0.28, 0.3],
    [0.7, -0.28, 0.3]
  ];

  const cityLightPoints = (() => {
    const longitudes = [];
    const cosLatitudes = [];
    const sinLatitudes = [];
    const chars = [];
    const tones = [];
    nightLightSamples.forEach(({ lon, lat, intensity }) => {
      const spread = 0.22 + intensity * 0.54;
      const count = intensity > 0.74 ? nightLightPatchOffsets.length : intensity > 0.46 ? 5 : 1;
      for (let index = 0; index < count; index += 1) {
        const [lonOffset, latOffset, weight] = nightLightPatchOffsets[index];
        const pointLon = lon + lonOffset * spread;
        const pointLat = lat + latOffset * spread;
        const nearLand = landAt(pointLon, pointLat)
          || coastSamples.some(([coastLon, coastLat]) => landAt(pointLon + coastLon, pointLat + coastLat));
        if (!nearLand) continue;
        const pointIntensity = intensity * weight;
        const latitude = toRadians(pointLat);
        const char = pointIntensity > 0.78 ? "*" : pointIntensity > 0.48 ? "+" : pointIntensity > 0.24 ? ":" : ".";
        const tone = pointIntensity > 0.78
          ? "earth-city-hot"
          : pointIntensity > 0.52
            ? "earth-city-dense"
            : pointIntensity > 0.28
              ? "earth-city-light"
              : "earth-city-glow";
        longitudes.push(toRadians(pointLon));
        cosLatitudes.push(Math.cos(latitude));
        sinLatitudes.push(Math.sin(latitude));
        chars.push(char.charCodeAt(0));
        tones.push(toneIdFor(tone));
      }
    });
    return {
      length: longitudes.length,
      longitude: new Float64Array(longitudes),
      cosLatitude: new Float64Array(cosLatitudes),
      sinLatitude: new Float64Array(sinLatitudes),
      char: new Uint16Array(chars),
      tone: new Uint8Array(tones)
    };
  })();
  nightLightSamples = null;
  nightLightRows = null;
  window.NIGHT_LIGHT_ROWS = null;

  const buildGrid = () => {
    const cellCount = width * height;
    frame = {
      chars: new Uint16Array(cellCount),
      regions: new Uint8Array(cellCount),
      tones: new Uint8Array(cellCount)
    };
    renderedChars = new Uint16Array(cellCount).fill(0xffff);
    renderedRegions = new Uint8Array(cellCount);
    renderedClasses = new Uint16Array(cellCount);
    const fragment = document.createDocumentFragment();
    rows.length = 0;
    for (let y = 0; y < height; y += 1) {
      const row = document.createElement("span");
      row.className = "ascii-row";
      rows.push(row);
      fragment.appendChild(row);
    }
    map.replaceChildren(fragment);
  };

  const fitAsciiMap = () => {
    const { clientWidth, clientHeight } = diagram;
    const diagramStyle = window.getComputedStyle(diagram);
    const inlinePadding = parseFloat(diagramStyle.paddingLeft) + parseFloat(diagramStyle.paddingRight);
    const availableWidth = clientWidth - inlinePadding;
    const availableHeight = clientHeight * 0.96;
    if (availableWidth <= 0 || availableHeight <= 0) return;

    // Reflow roughly the original number of glyphs at their natural aspect.
    // Quantize the pitches to CSS layout units so long rows stay aligned.
    const fontSize = Math.sqrt(availableWidth * availableHeight / (skyWidth * skyHeight * 0.61));
    cellHeight = Math.max(1, Math.round(fontSize * 64) / 64);
    cellWidth = Math.max(1, Math.round(cellHeight * 0.61 * 64) / 64);
    const columns = Math.max(1, Math.floor(availableWidth / cellWidth));
    const lines = Math.max(1, Math.floor(availableHeight / cellHeight));
    if (columns !== width || lines !== height) {
      width = columns;
      height = lines;
      buildGrid();
    }
    map.style.fontSize = cellHeight + "px";
    map.style.setProperty("--ascii-cell-width", cellWidth + "px");
    earth = window.getEarthView(width * cellWidth, height * cellHeight);
    earthSurfaceCells = sampleEarthSurface();
    syncFrame(drawScene(previousTime));
  };

  const skyColumn = x => Math.round(x / skyWidth * width);
  const skyRow = y => Math.round(y / skyHeight * height);

  const drawSky = (frame, time) => {
    skySwirls.forEach((swirl) => putSprite(frame, skyColumn(swirl.x), skyRow(swirl.y), swirl.lines, "universe", swirl.tone));
    stars.forEach((star) => {
      const bright = Math.sin(time / 900 + star.phase) > 0.55;
      setCell(frame, skyColumn(star.x), skyRow(star.y), bright ? "*" : star.char, "universe", star.tone);
    });
  };

  const drawShootingStars = (frame, time) => {
    const cycle = 13000;
    const phase = (time + 2600) % cycle;
    if (phase > 1500) return;

    const progress = phase / 1500;
    const headX = skyColumn(skyWidth - 20 - progress * 92);
    const headY = skyRow(10 + progress * 14);
    const trail = ["*", "+", "-", "-", "."];

    trail.forEach((char, index) => {
      setCell(frame, headX + index * 2, headY - index, char, "universe", index < 2 ? "sky-gold" : "sky-silver");
    });
  };

  const drawFireworks = (frame, time, projection) => {
    if (
      !projection
      || projection.x < 0
      || projection.x >= width
      || projection.y < 0
      || projection.y >= height
    ) return;

    const cycle = 11000;
    const launchDuration = 1800;
    const burstDuration = 2800;
    const burstStep = 520;
    const phase = time % cycle;

    const centerX = Math.round(projection.x);
    const centerY = Math.round(clamp(projection.y - skyRow(20), skyRow(18), skyRow(20)));

    if (phase < launchDuration) {
      const progress = phase / launchDuration;
      const easedProgress = 1 - (1 - progress) ** 2;
      const launchY = Math.round(projection.y - 3);
      const rocketY = Math.round(launchY + (centerY - launchY) * easedProgress);
      const rocketX = Math.round(centerX + Math.sin(progress * Math.PI) * 2);
      setCell(frame, rocketX, rocketY, "*", "firework", "firework-blue");
      setCell(frame, rocketX, rocketY + 1, "+", "firework", "firework-gold");
      setCell(frame, rocketX, rocketY + 2, ".", "firework", "firework-violet");
      return;
    }

    const burstPhase = phase - launchDuration;
    if (burstPhase > burstDuration) return;

    const radius = 1 + Math.floor(burstPhase / burstStep);
    const innerRadius = Math.max(1, radius - 2);
    const sparkle = burstPhase % burstStep < burstStep / 2 ? "*" : "+";
    const points = [
      [0, 0, sparkle],
      [radius * 2, 0, "*"],
      [-radius * 2, 0, "*"],
      [0, radius, "+"],
      [0, -radius, "+"],
      [radius, radius, "."],
      [-radius, radius, "."],
      [radius, -radius, "."],
      [-radius, -radius, "."],
      [innerRadius * 2, 0, "+"],
      [-innerRadius * 2, 0, "+"],
      [0, innerRadius, "*"],
      [0, -innerRadius, "*"],
      [innerRadius, innerRadius, "+"],
      [-innerRadius, innerRadius, "+"],
      [innerRadius, -innerRadius, "+"],
      [-innerRadius, -innerRadius, "+"]
    ];

    points.forEach(([x, y, char], index) => {
      setCell(
        frame,
        centerX + Math.round(x * cellHeight / (2 * cellWidth)),
        centerY + y,
        char,
        "firework",
        ["firework-gold", "firework-red", "firework-blue", "firework-violet"][index % 4]
      );
    });
  };

  const terrainTone = (lon, lat, code) => {
    let nearLand = false;
    let nearSea = false;
    for (const [lonOffset, latOffset] of coastSamples) {
      if (landAt(lon + lonOffset, lat + latOffset)) nearLand = true;
      else nearSea = true;
      if (nearLand && nearSea) break;
    }
    const isLand = code !== ".";

    if (!isLand) return nearLand ? "earth-shallow-sea" : "earth-deep-sea";
    if (code === "i") return "earth-ice";
    if (nearSea) return "earth-coast";
    return terrainToneByCode[code] || "earth-forest";
  };

  const terrainNoise = (lon, lat, salt) => {
    const value = Math.sin(lon * 12.9898 + lat * 78.233 + salt * 37.719) * 43758.5453;
    return value - Math.floor(value);
  };

  const terrainTexture = (tone, lon, lat, shade) => {
    const rasterShade = clamp((shade || 1) / 9, 0, 1);
    const fineGrain = terrainNoise(Math.round(lon * 3) / 3, Math.round(lat * 3) / 3, 5) - 0.5;
    const broadGrain = terrainNoise(Math.round(lon * 0.9) / 0.9, Math.round(lat * 0.9) / 0.9, 11) - 0.5;
    const detail = fineGrain * 0.22 + broadGrain * 0.12;

    switch (tone) {
      case "earth-coast":
        return clamp(0.46 + rasterShade * 0.36 + detail, 0, 1);
      case "earth-rainforest":
        return clamp(0.48 + rasterShade * 0.42 + detail, 0, 1);
      case "earth-forest":
        return clamp(0.38 + rasterShade * 0.44 + detail, 0, 1);
      case "earth-grass":
        return clamp(0.34 + rasterShade * 0.42 + detail, 0, 1);
      case "earth-dry":
        return clamp(0.30 + rasterShade * 0.46 + detail, 0, 1);
      case "earth-mountain":
        return clamp(0.42 + rasterShade * 0.44 + detail, 0, 1);
      case "earth-tundra":
        return clamp(0.30 + rasterShade * 0.42 + detail, 0, 1);
      case "earth-ice":
        return clamp(0.45 + rasterShade * 0.44 + detail, 0, 1);
      default:
        return clamp(0.34 + rasterShade * 0.44 + detail, 0, 1);
    }
  };

  const terrainPalettes = {
    "earth-coast": ".,:+",
    "earth-rainforest": ";=++",
    "earth-forest": ",;=+",
    "earth-grass": ".,;:",
    "earth-dry": ".,:+",
    "earth-mountain": ".:^/",
    "earth-tundra": ".,:-",
    "earth-ice": ".:-^"
  };

  const sampleEarthSurface = () => {
    const earthTop = Math.max(0, Math.floor(earth.horizon / cellHeight));
    const capacity = width * (height - earthTop);
    const surface = {
      length: 0,
      x: new Uint16Array(capacity),
      y: new Uint16Array(capacity),
      longitude: new Float64Array(capacity),
      latitude: new Float64Array(capacity),
      rim: new Uint8Array(capacity)
    };
    for (let y = earthTop; y < height; y += 1) {
      const north = (earth.centerY - (y + 0.5) * cellHeight) / earth.verticalRadius;
      for (let x = 0; x < width; x += 1) {
        const east = ((x + 0.5) * cellWidth - earth.centerX) / earth.radius;
        const sphere = east * east + north * north;
        if (sphere > 1) continue;
        const depth = Math.sqrt(1 - sphere);
        const top = earth.centerY - earth.verticalRadius * Math.sqrt(1 - east * east);
        const index = surface.length++;
        surface.x[index] = x;
        surface.y[index] = y;
        surface.longitude[index] = Math.atan2(east, depth * cosTilt - north * sinTilt);
        surface.latitude[index] = Math.asin(clamp(north * cosTilt + depth * sinTilt, -1, 1));
        surface.rim[index] = Number((y + 0.5) * cellHeight - top < cellHeight * 0.62);
      }
    }
    return surface;
  };

  const drawEarth = (frame) => {
    // Project a rotating sphere, then sample compact Natural Earth-derived
    // land/terrain rasters so continents do not collapse into latitude bands.
    const angle = earthRotation();
    for (let surfaceIndex = 0; surfaceIndex < earthSurfaceCells.length; surfaceIndex += 1) {
      const lonDegrees = (earthSurfaceCells.longitude[surfaceIndex] + angle) * 180 / Math.PI;
      const latDegrees = earthSurfaceCells.latitude[surfaceIndex] * 180 / Math.PI;
      const terrainCode = terrainCodeAt(lonDegrees, latDegrees);
      const maskIsLand = terrainCode !== ".";
      let tone = terrainTone(lonDegrees, latDegrees, terrainCode);
      let char = " ";

      if (maskIsLand) {
        const palette = terrainPalettes[tone];
        const texture = terrainTexture(tone, lonDegrees, latDegrees, terrainShadeAt(lonDegrees, latDegrees));
        const index = Math.floor(texture * (palette.length - 1));
        char = palette[clamp(index, 0, palette.length - 1)];
      }

      if (earthSurfaceCells.rim[surfaceIndex]) {
        char = "-";
        tone = "earth-rim";
      }
      setCell(frame, earthSurfaceCells.x[surfaceIndex], earthSurfaceCells.y[surfaceIndex], char, "earth", tone, true);
    }
  };

  const putProjectedSprite = (frame, projection, lines, region, tone = "", paintSpaces = false) => {
    const x = Math.round(projection.x - spriteWidth(lines) / 2);
    const y = Math.round(projection.y - lines.length + 1);

    lines.forEach((line, row) => {
      [...line].forEach((char, col) => {
        if (char === " " && !paintSpaces) return;

        const cellX = x + col;
        const cellY = y + row;
        if (frame.regions[cellY * width + cellX] !== regionIds.earth) return;

        setCell(frame, cellX, cellY, char, region, tone, paintSpaces);
      });
    });
  };

  const lightRanks = { 42: 4, 43: 3, 46: 1, 58: 2 };

  const drawCityLights = (frame) => {
    const angle = earthRotation();
    for (let pointIndex = 0; pointIndex < cityLightPoints.length; pointIndex += 1) {
      const point = projectEarthPoint(
        cityLightPoints.longitude[pointIndex],
        cityLightPoints.sinLatitude[pointIndex],
        cityLightPoints.cosLatitude[pointIndex],
        angle
      );
      if (!point) continue;
      const x = Math.round(point.x);
      const y = Math.round(point.y);
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      const index = y * width + x;
      if (frame.regions[index] !== regionIds.earth) continue;
      const currentTone = toneNames[frame.tones[index]];
      if (
        currentTone.startsWith("earth-city")
        && lightRanks[frame.chars[index]] > lightRanks[cityLightPoints.char[pointIndex]]
      ) continue;
      frame.chars[index] = cityLightPoints.char[pointIndex];
      frame.regions[index] = regionIds.earth;
      frame.tones[index] = cityLightPoints.tone[pointIndex];
    }
  };

  const drawAuthorPin = (frame, projection) => {
    if (!projection) return null;

    putProjectedSprite(frame, projection, authorPin, "author", "author-pin");
    return projection;
  };

  const drawScene = (time) => {
    const frame = createFrame();
    const latitude = toRadians(authorSite.lat);
    const authorProjection = projectEarthPoint(
      toRadians(authorSite.lon), Math.sin(latitude), Math.cos(latitude), earthRotation()
    );
    drawSky(frame, time);
    drawShootingStars(frame, time);
    drawEarth(frame);
    drawCityLights(frame);
    drawAuthorPin(frame, authorProjection);
    drawFireworks(frame, time, authorProjection);
    return frame;
  };

  const syncFrame = (frame) => {
    const classKeyAt = (index) => {
      const charCode = frame.chars[index];
      const classRegionId = charCode === spaceCode ? 0 : frame.regions[index];
      const classToneId = charCode === spaceCode ? 0 : frame.tones[index];
      return classRegionId << 8 | classToneId;
    };

    for (let y = 0; y < height; y += 1) {
      const start = y * width;
      const end = start + width;
      let rowChanged = false;
      for (let index = start; index < end; index += 1) {
        const classKey = classKeyAt(index);
        if (
          renderedChars[index] !== frame.chars[index]
          || renderedRegions[index] !== frame.regions[index]
          || renderedClasses[index] !== classKey
        ) rowChanged = true;
        renderedChars[index] = frame.chars[index];
        renderedRegions[index] = frame.regions[index];
        renderedClasses[index] = classKey;
      }
      if (!rowChanged) continue;

      const fragment = document.createDocumentFragment();
      for (let index = start; index < end;) {
        const classKey = renderedClasses[index];
        const regionId = renderedRegions[index];
        let runEnd = index + 1;
        while (
          runEnd < end
          && renderedClasses[runEnd] === classKey
          && renderedRegions[runEnd] === regionId
        ) runEnd += 1;

        let nextClass = classNameCache.get(classKey);
        if (!nextClass) {
          const classRegionId = classKey >> 8;
          const classToneId = classKey & 0xff;
          const region = regionNames[classRegionId];
          const tone = toneNames[classToneId];
          nextClass = `ascii-cell${region ? ` ${regionClass[region]}` : ""}${tone ? ` tone-${tone}` : ""}`;
          classNameCache.set(classKey, nextClass);
        }

        const run = document.createElement("span");
        run.className = `${nextClass} ascii-run`;
        run.dataset.region = regionNames[regionId];
        run.style.setProperty("--ascii-run-length", runEnd - index);
        run.textContent = String.fromCharCode(...frame.chars.subarray(index, runEnd));
        fragment.appendChild(run);
        index = runEnd;
      }
      rows[y].replaceChildren(fragment);
    }
  };

  const clear = () => {
    activeRegion = null;
    isAuthorHovered = false;
    shell.classList.remove("is-reading");
    delete diagram.dataset.activeRegion;
    delete shell.dataset.activeRegion;
    delete shell.dataset.active;
    delete readout.dataset.activeRegion;
    readout.classList.remove("is-visible");
    readout.textContent = "";
  };

  const activate = (region) => {
    if (!region || !labels[region]) {
      clear();
      return;
    }
    if (activeRegion === region) return;
    activeRegion = region;
    isAuthorHovered = region === "author";
    readout.textContent = labels[region];
    readout.dataset.activeRegion = region;
    readout.classList.add("is-visible");
    diagram.dataset.activeRegion = region;
    shell.dataset.activeRegion = region;
    shell.dataset.active = related[region].join(" ");
    shell.classList.add("is-reading");
  };

  map.addEventListener("pointermove", (event) => {
    const cell = event.target.closest(".ascii-cell");
    const region = cell && map.contains(cell) ? cell.dataset.region : "";
    window.clearTimeout(hoverClearTimer);
    if (!region) {
      hoverClearTimer = activeRegion ? window.setTimeout(clear, 80) : 0;
      return;
    }
    hoverClearTimer = 0;
    activate(region);
  });
  map.addEventListener("pointerleave", () => {
    window.clearTimeout(hoverClearTimer);
    hoverClearTimer = 0;
    clear();
  });
  map.addEventListener("focus", () => activate("self"));
  map.addEventListener("blur", clear);
  map.addEventListener("click", (event) => {
    const cell = event.target.closest(".ascii-cell");
    if (cell) activate(cell.dataset.region);
  });
  const setThoughtBubbleOpen = (open) => {
    thoughtBubble.hidden = !open;
    footerCompanions.setAttribute("aria-expanded", String(open));
    if (open) activate("worldmodel");
    else if (activeRegion === "worldmodel") clear();
  };

  footerCompanionGroup.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "touch") setThoughtBubbleOpen(true);
  });
  footerCompanionGroup.addEventListener("pointerleave", (event) => {
    // Lifting a finger can fire pointerleave before the bubble link receives its click.
    if (event.pointerType === "touch") return;
    if (!footerCompanionGroup.contains(document.activeElement)) setThoughtBubbleOpen(false);
  });
  footerCompanionGroup.addEventListener("focusin", () => setThoughtBubbleOpen(true));
  footerCompanionGroup.addEventListener("focusout", (event) => {
    if (!footerCompanionGroup.contains(event.relatedTarget) && !footerCompanionGroup.matches(":hover")) {
      setThoughtBubbleOpen(false);
    }
  });
  footerCompanions.addEventListener("click", () => setThoughtBubbleOpen(true));

  document.addEventListener("pointerdown", (event) => {
    if (!footerCompanionGroup.contains(event.target)) setThoughtBubbleOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (thoughtBubble.contains(document.activeElement)) footerCompanions.focus();
    clear();
    setThoughtBubbleOpen(false);
  });
  if ("ResizeObserver" in window) {
    new ResizeObserver(fitAsciiMap).observe(diagram);
  } else {
    window.addEventListener("resize", fitAsciiMap);
  }

  let animationTimer = 0;
  const scheduleAnimation = () => {
    if (document.hidden || animationTimer) return;
    animationTimer = window.setTimeout(() => {
      animationTimer = 0;
      if (!document.hidden) window.requestAnimationFrame(animate);
    }, 130);
  };

  const animate = (time) => {
    if (!previousTime) previousTime = time;
    const delta = Math.min(time - previousTime, 600);
    previousTime = time;

    if (!isAuthorHovered) {
      rotationAngle += delta / 42000;
    }

    if (earth) syncFrame(drawScene(time));
    scheduleAnimation();
  };

  fitAsciiMap();
  scheduleAnimation();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      window.clearTimeout(animationTimer);
      animationTimer = 0;
    } else {
      previousTime = 0;
      scheduleAnimation();
    }
  });
})();
