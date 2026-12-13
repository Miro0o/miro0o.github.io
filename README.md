# miro0o.github.io

Personal meta homepage for Yiqing Sun.

The site serves static HTML, CSS, JavaScript and media.

- `index.html` is the meta homepage.
- `academic.html` links the academic profile to the master's and undergraduate notes.
- `personal-life.html` is a placeholder for personal-life material.
- `worldmodel.html` is an interactive, Canvas-rendered 2D atlas of the public knowledge-base structure.
- `assets/styles/` contains the stylesheet entry point and focused style modules.
- `assets/scripts/` contains browser-side interactions and visualizations.
- `assets/data/` contains the JavaScript data snapshots used by the pages.
- `assets/images/` and `assets/media/` contain static visual and media resources.

Private source metadata, local maintenance tools, and caches are kept outside the public repository.

### Editing pages

Edit the profile and study notes in `content/academic/`. The Academic pages share `templates/content-page.html`.

Run `node scripts/build-pages.mjs` after editing those sources, templates, or shared assets. It writes the static HTML and synchronizes shared asset URLs. Commit the generated pages with their sources. Run `node scripts/build-pages.mjs --check` to verify that they match.

For a new or changed academic illustration, follow the existing `srcset` or themed SVG markup in the notes. Run `python3 scripts/build-academic-previews.py` (requires Pillow) to regenerate the inline previews. The viewer reads the original file from `data-full-src`.
