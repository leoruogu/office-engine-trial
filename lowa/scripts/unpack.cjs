// node lowa/scripts/unpack.cjs: puts the engine beside the page; the large files are stored Brotli-compressed.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

// A file stored in parts (name.br.part1, name.br.part2, …) is joined in part order first.
const ENGINE = path.join(__dirname, '..', 'engine')
const WEB = path.join(__dirname, '..', 'web')
const files = {}
for (const f of fs.readdirSync(ENGINE).sort()) {
  const m = f.match(/^(.*)\.part(\d+)$/)
  const key = m ? m[1] : f
  ;(files[key] = files[key] || []).push([m ? Number(m[2]) : 0, f])
}
for (const [f, parts] of Object.entries(files)) {
  const src = Buffer.concat(parts.sort((a, b) => a[0] - b[0]).map(([, p]) => fs.readFileSync(path.join(ENGINE, p))))
  const name = f.endsWith('.br') ? f.slice(0, -3) : f
  const out = f.endsWith('.br') ? zlib.brotliDecompressSync(src) : src
  fs.writeFileSync(path.join(WEB, name), out)
  console.log(name, (out.length / 1048576).toFixed(1), 'MB')
}
