import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = path => readFileSync(join(root, path), "utf8");
const layout = read("templates/content-page.html");
const viewer = read("templates/academic-viewer.html").trimEnd();
const check = process.argv.includes("--check");

const academicPages = [
  ["profile", "Academic", "Academic profile of Yiqing Sun, an MSc student in Computer Science and Engineering at DTU."],
  ["master", "Topics in My Master", "Yiqing Sun's master's notes on formal methods, deep learning, language models, and neuro-symbolic methods."],
  ["undergraduate", "Questions Leading my (Undergraduate) CS Study", "The questions and diagrams behind Yiqing Sun's undergraduate computer science studies."]
];
const sharedStyles = ["base-home", "site-shell-worldmodel", "collection"];
const versionedFiles = [
  ...[...sharedStyles, "academic"].map(name => `assets/styles/${name}.css`),
  ...["theme-switcher", "academic-pages", "academic-reading", "academic-viewer", "diagram-zoom", "earth-camera", "home-scene", "thinking-mosaic", "thinking-accordion"]
    .map(name => `assets/scripts/${name}.js`)
];
const versions = new Map(versionedFiles.map(path => [
  path, createHash("sha256").update(read(path)).digest("hex").slice(0, 10)
]));

function versionAssets(html) {
  return html.replace(/(src|href)="(assets\/(?:styles|scripts)\/[\w-]+\.(?:css|js))(?:\?v=[^"]+)?"/g,
    (original, attribute, path) => versions.has(path) ? `${attribute}="${path}?v=${versions.get(path)}"` : original);
}

function emit(path, html) {
  const output = versionAssets(html);
  if (existsSync(join(root, path)) && read(path) === output) return;
  if (check) {
    console.error(`Regenerate ${path} with node scripts/build-pages.mjs`);
    process.exitCode = 1;
  } else {
    writeFileSync(join(root, path), output);
  }
}

const indent = (html, count) => html.replace(/^([^\n])/gm, " ".repeat(count) + "$1");
const escape = text => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
function renderPage(path, { title, description, main, academic = false, scripts = [] }) {
  // Academic overrides sit between the collection controls and the shared shell.
  const styles = academic ? ["base-home", "collection", "academic", "site-shell-worldmodel"] : sharedStyles;
  const assets = [
    ...styles.map(name => `  <link rel="stylesheet" href="assets/styles/${name}.css">`),
    ...["nav-menu", ...scripts].map(name => `  <script src="assets/scripts/${name}.js" defer></script>`)
  ].join("\n");
  const slots = {
    title: "Yiqing Sun - " + escape(title), description: escape(description), assets,
    bodyClass: academic ? ' class="academic-page"' : "",
    academicCurrent: academic ? ' aria-current="page"' : "",
    main: indent(main, 4), viewer: academic ? indent(viewer, 2) + "\n" : ""
  };
  emit(path, layout.replace(/\{\{(\w+)\}\}/g, (_, key) => slots[key]));
}

for (const [section, title, description] of academicPages) {
  const profile = section === "profile";
  const path = profile ? "academic.html" : `academic-${section}.html`;
  const body = read(`content/academic/${section}.html`).trimEnd();
  const top = [
    '  <div class="study-back-to-top-row">',
    '    <button class="study-back-to-top" type="button" hidden><span aria-hidden="true">↑</span> Back to top</button>',
    '  </div>'
  ].join("\n");
  const main = ['<main class="content-main academic-main">', indent(body, 2), ...(profile ? [] : [top]), "</main>"].join("\n");
  const scripts = ["diagram-zoom", ...(profile ? [] : ["diagram-sources"]), "academic-pages", "academic-viewer"];
  if (section === "master") scripts.push("academic-reading");
  renderPage(path, { title, description, main, scripts, academic: true });
}

// Hand-authored pages reuse the same asset URLs as the generated pages.
for (const path of ["index.html", "worldmodel.html", "human-thinking.html"]) {
  emit(path, read(path));
}
