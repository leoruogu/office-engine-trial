# Office engine trial

Opens a Word file, a spreadsheet and a slide deck in [ZetaOffice](https://zetaoffice.net) (LibreOffice built to
WebAssembly, driven through [zetajs](https://github.com/allotropia/zetajs)) inside Electron, types into each,
toggles Bold, enters a formula, saves, and reads the saved files back. The workflow runs it on GitHub's macOS
runners (Apple silicon and Intel) and keeps the screenshots and saved files as artifacts.

- `web/` the test page and its office thread; the engine is fetched at run time by `scripts/fetch-engine.cjs`.
- `scripts/serve.cjs` serves the page with the cross-origin isolation headers the engine's threads need.
- `scripts/drive.cjs` drives the page with real input events; `scripts/inspect.cjs` reads the saved files.

The three sample documents are synthetic.
