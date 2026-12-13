"""Rebuild the inline previews referenced by the academic notes (requires Pillow)."""

import base64
import math
from html.parser import HTMLParser
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SVG = "{http://www.w3.org/2000/svg}"


def local_path(url):
    return ROOT / unquote(urlsplit(url).path)


def encode_webp(image, *, lossless):
    result = BytesIO()
    image.save(result, "WEBP", lossless=lossless, quality=94, method=5,
               icc_profile=image.info.get("icc_profile", b""))
    return result.getvalue()


def vector_preview(source):
    # Keep the Excalidraw fonts, paths, masks, theme and #artwork view intact.
    # Only the bitmap illustrations inside its symbols need a smaller resolution.
    svg = source.read_text()
    root = ElementTree.fromstring(svg)
    scale = min(1, 2400 / float(root.get("width")))  # 800 CSS pixels at 3x
    bounds = {}
    for use in root.iter(SVG + "use"):
        key = use.get("href", "").removeprefix("#")
        if key and "width" in use.attrib and "height" in use.attrib:
            w, h = bounds.get(key, (0, 0))
            bounds[key] = max(w, float(use.get("width"))), max(h, float(use.get("height")))

    for symbol in root.iter(SVG + "symbol"):
        image = symbol.find(SVG + "image")
        if image is None or symbol.get("id") not in bounds:
            continue
        href = image.get("href", "")
        if not href.startswith(("data:image/png;base64,", "data:image/jpeg;base64,")):
            continue
        width, height = bounds[symbol.get("id")]
        with Image.open(BytesIO(base64.b64decode(href.split(",", 1)[1]))) as raster:
            ratio = min(1, scale * max(width / raster.width, height / raster.height))
            size = (math.ceil(raster.width * ratio), math.ceil(raster.height * ratio))
            if raster.mode == "P":
                raster = raster.convert("RGBA")
            preview = raster.resize(size, Image.Resampling.LANCZOS)
            webp = "data:image/webp;base64," + base64.b64encode(encode_webp(preview, lossless=True)).decode()
        if len(webp) < len(href):
            svg = svg.replace(href, webp)
    return svg.encode()


class Previews(HTMLParser):
    def handle_starttag(self, tag, attributes):
        image = dict(attributes)
        if tag != "img" or "data-full-src" not in image:
            return
        source = local_path(image["data-full-src"])
        if source.suffix == ".svg":
            for full, inline in [(source, local_path(image["src"])),
                                 (local_path(image["data-full-night-src"]), local_path(image["data-night-src"]))]:
                inline.parent.mkdir(exist_ok=True)
                inline.write_bytes(vector_preview(full))
        else:
            with Image.open(source) as raster:
                for candidate in image["srcset"].split(","):
                    url, descriptor = candidate.split()
                    width = int(descriptor.removesuffix("w"))
                    target = local_path(url)
                    target.parent.mkdir(exist_ok=True)
                    height = round(raster.height * width / raster.width)
                    preview = raster.resize((width, height), Image.Resampling.LANCZOS)
                    target.write_bytes(encode_webp(preview, lossless=width == raster.width))


if __name__ == "__main__":
    for notes in (ROOT / "content/academic").glob("*.html"):
        Previews().feed(notes.read_text())
