'use strict';
// lok.js: drives the Qt-free LibreOffice engine through LibreOfficeKit from the page. The kit and document
// classes are tables of function pointers; the indexes follow include/LibreOfficeKit/LibreOfficeKit.h of the
// 26.8 source tree this engine was built from (wasm32: size_t and pointers are 4 bytes).
const KIT = { documentLoad: 1, getError: 2, getVersionInfo: 9 };
const DOC = { destroy: 0, saveAs: 1, getDocumentType: 2, getParts: 3, getPart: 5, setPart: 6, paintTile: 9, getTileMode: 10, getDocumentSize: 11, initializeForRendering: 12, postKeyEvent: 14, postMouseEvent: 15, postUnoCommand: 16 };
const KEY = { Enter: 1280, Escape: 1281, Tab: 1282, Backspace: 1283, Delete: 1286, ArrowDown: 1024, ArrowUp: 1025, ArrowLeft: 1026, ArrowRight: 1027, Home: 1028, End: 1029 };
const SHIFT = 0x1000;
const enc = new TextEncoder();

window.lok = {
  kit: 0,
  doc: 0,
  heap() { return Module.HEAPU32.buffer; },
  table() { return typeof wasmTable !== 'undefined' ? wasmTable : wasmExports.__indirect_function_table; },
  u32(p) { return Module.HEAPU32[p >>> 2]; },
  cstr(s) {
    const b = enc.encode(s + '\0');
    const p = Module._malloc(b.length);
    new Uint8Array(lok.heap(), p, b.length).set(b);
    return p;
  },
  call(obj, i, ...args) {
    const cls = lok.u32(obj);
    return lok.table().get(lok.u32(cls + 4 + 4 * i))(obj, ...args);
  },
  start() {
    const t0 = performance.now();
    lok.kit = Module._libreofficekit_hook_2(0, 0) >>> 0;
    if (!lok.kit) throw new Error('libreofficekit_hook_2 returned null');
    const v = lok.call(lok.kit, KIT.getVersionInfo) >>> 0;
    return { ms: Math.round(performance.now() - t0), version: v ? UTF8ToString(v).slice(0, 300) : null };
  },
  error() {
    const p = lok.call(lok.kit, KIT.getError) >>> 0;
    return p ? UTF8ToString(p) : '';
  },
  load(path) {
    if (lok.doc) lok.call(lok.doc, DOC.destroy);
    const url = lok.cstr('file://' + path);
    const t0 = performance.now();
    lok.doc = lok.call(lok.kit, KIT.documentLoad, url) >>> 0;
    Module._free(url);
    if (!lok.doc) throw new Error('documentLoad failed: ' + lok.error());
    lok.call(lok.doc, DOC.initializeForRendering, 0);
    return { ms: Math.round(performance.now() - t0), type: lok.call(lok.doc, DOC.getDocumentType), parts: lok.call(lok.doc, DOC.getParts) };
  },
  size() {
    const p = Module._malloc(8);
    lok.call(lok.doc, DOC.getDocumentSize, p, p + 4);
    const s = { w: lok.u32(p), h: lok.u32(p + 4) };
    Module._free(p);
    return s;
  },
  paint(canvas, tw) {
    const W = canvas.width, H = canvas.height, n = W * H * 4;
    const p = Module._malloc(n);
    new Uint8Array(lok.heap(), p, n).fill(0);
    const t0 = performance.now();
    lok.call(lok.doc, DOC.paintTile, p, W, H, tw.x, tw.y, tw.w, tw.h);
    const ms = performance.now() - t0;
    const src = new Uint8Array(lok.heap(), p, n);
    const img = new ImageData(W, H);
    const d = img.data;
    const bgra = lok.call(lok.doc, DOC.getTileMode) === 1;
    // The kit paints premultiplied colour; where it painted nothing (alpha 0) the desk shows through.
    for (let i = 0; i < n; i += 4) {
      const a = src[i + 3] / 255, k = 1 - a;
      d[i] = src[i + (bgra ? 2 : 0)] + 14 * k;
      d[i + 1] = src[i + 1] + 19 * k;
      d[i + 2] = src[i + (bgra ? 0 : 2)] + 34 * k;
      d[i + 3] = 255;
    }
    Module._free(p);
    canvas.getContext('2d').putImageData(img, 0, 0);
    return Math.round(ms);
  },
  key(e) {
    let code = 0, ch = 0;
    if (KEY[e.key] !== undefined) code = KEY[e.key] | (e.shiftKey ? SHIFT : 0);
    else if (e.key.length === 1) ch = e.key.codePointAt(0);
    else return false;
    lok.call(lok.doc, DOC.postKeyEvent, 0, ch, code);
    lok.call(lok.doc, DOC.postKeyEvent, 1, ch, code);
    return true;
  },
  part() {
    return lok.call(lok.doc, DOC.getPart);
  },
  uno(cmd) {
    const p = lok.cstr(cmd);
    lok.call(lok.doc, DOC.postUnoCommand, p, 0, 0);
    Module._free(p);
  },
  saveAs(path, format) {
    const url = lok.cstr('file://' + path), fmt = lok.cstr(format);
    const t0 = performance.now();
    const ok = lok.call(lok.doc, DOC.saveAs, url, fmt, 0);
    Module._free(url);
    Module._free(fmt);
    return { ok, ms: Math.round(performance.now() - t0) };
  },
};
