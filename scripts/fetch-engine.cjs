// node scripts/fetch-engine.cjs: puts the ZetaOffice engine (LibreOffice as WebAssembly) beside the page.
// The CDN stores the .wasm and .data files Brotli-encoded; a body that arrives still encoded is decoded here.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const BASE = 'https://cdn.zetaoffice.net/zetaoffice_latest/'
const WEB = path.join(__dirname, '..', 'web')
const MAGIC = { 'soffice.wasm': '0061736d', 'soffice.data': '504b0304' }

;(async () => {
  for (const f of ['soffice.js', 'soffice.wasm', 'soffice.data', 'soffice.data.js.metadata']) {
    const r = await fetch(BASE + f)
    if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`)
    let b = Buffer.from(await r.arrayBuffer())
    if (MAGIC[f] && b.subarray(0, 4).toString('hex') !== MAGIC[f]) b = zlib.brotliDecompressSync(b)
    if (MAGIC[f] && b.subarray(0, 4).toString('hex') !== MAGIC[f]) throw new Error(`${f}: not ${MAGIC[f]} after decoding`)
    fs.writeFileSync(path.join(WEB, f), b)
    console.log(f, (b.length / 1048576).toFixed(1), 'MB')
  }
})().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
