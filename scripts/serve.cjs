// node serve.cjs <web root> <out dir> <port>: serves the test page with the cross-origin isolation headers
// the engine's threads need (SharedArrayBuffer), and saves what the page posts to /save?name=…
const http = require('http')
const fs = require('fs')
const path = require('path')

const [root, out, port] = process.argv.slice(2)
const ROOT = path.resolve(root)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.data': 'application/octet-stream', '.metadata': 'application/json', '.docx': 'application/octet-stream', '.xlsx': 'application/octet-stream', '.pptx': 'application/octet-stream' }
const ISOLATE = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store' }

http
  .createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    console.log(req.method, u.pathname)
    if (req.method === 'POST' && u.pathname === '/save') {
      const name = path.basename(u.searchParams.get('name') || 'saved.bin')
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const buf = Buffer.concat(chunks)
        fs.writeFileSync(path.join(out, name), buf)
        res.writeHead(200, { 'Content-Type': 'application/json', ...ISOLATE })
        res.end(JSON.stringify({ saved: name, bytes: buf.length }))
      })
      return
    }
    const file = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname))
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, ISOLATE)
      return res.end('no')
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', ...ISOLATE })
    fs.createReadStream(file).pipe(res)
  })
  .listen(Number(port), '127.0.0.1', () => console.log('serving', ROOT, 'on', port))
