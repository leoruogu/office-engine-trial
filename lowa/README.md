# LibreOffice as WebAssembly, without Qt

The engine in `engine/` is LibreOffice 26.8.3 compiled to WebAssembly with no user interface of its own
(`--disable-gui`): the page in `web/` calls LibreOfficeKit from JavaScript, paints each page into its own canvas,
sends key events, saves, and the workflow reads the saved files back.

- Source: the unmodified release tarball
  [libreoffice-26.8.3.1.tar.xz](https://download.documentfoundation.org/libreoffice/src/26.8.3/libreoffice-26.8.3.1.tar.xz)
  (SHA-256 `83006a81376988d04a73eaa4dcf44f6f12774a81fd763726406a831905a9de28`), configured with `autogen.input`
  and built with Emscripten 4.0.10. Its third-party sources are those listed in the tarball's `download.lst`,
  served at https://dev-www.libreoffice.org/src/.
- Licences: LibreOffice is under the Mozilla Public License 2.0; `LICENSE` and `NOTICE` are the build's own
  statements, covering every bundled component.
- `engine/*.br` are Brotli-compressed; `scripts/unpack.cjs` restores them beside the page.

The three sample documents are synthetic.
