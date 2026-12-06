// node inspect.cjs <out dir>: reads the saved Office files' XML for the trial's edits.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

function entries(file) {
  const b = fs.readFileSync(file)
  const out = {}
  let e = b.length - 22
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--
  const count = b.readUInt16LE(e + 10)
  let p = b.readUInt32LE(e + 16)
  for (let i = 0; i < count; i++) {
    const method = b.readUInt16LE(p + 10)
    const csize = b.readUInt32LE(p + 20)
    const nlen = b.readUInt16LE(p + 28)
    const xlen = b.readUInt16LE(p + 30)
    const clen = b.readUInt16LE(p + 32)
    const local = b.readUInt32LE(p + 42)
    const name = b.slice(p + 46, p + 46 + nlen).toString()
    const lnlen = b.readUInt16LE(local + 26)
    const lxlen = b.readUInt16LE(local + 28)
    const data = b.slice(local + 30 + lnlen + lxlen, local + 30 + lnlen + lxlen + csize)
    out[name] = method === 8 ? zlib.inflateRawSync(data).toString() : data.toString()
    p += 46 + nlen + xlen + clen
  }
  return out
}

const dir = process.argv[2]
const doc = entries(path.join(dir, 'zeta-brief.docx'))['word/document.xml']
const i = doc.indexOf('Typed here')
console.log('DOCX  first paragraph runs:')
for (const m of doc.slice(i - 400, i + 900).matchAll(/<w:r>(.*?)<\/w:r>/g)) {
  const t = (m[1].match(/<w:t[^>]*>([^<]*)<\/w:t>/) || [])[1]
  const bold = /<w:b\/>|<w:b w:val="(true|1)"\/>/.test(m[1]) ? 'bold' : /<w:b w:val="(false|0)"\/>/.test(m[1]) ? 'not bold' : 'as its style'
  if (t) console.log('   ', JSON.stringify(t), '->', bold)
}
const xl = entries(path.join(dir, 'zeta-requests.xlsx'))
const sheet = xl['xl/worksheets/sheet1.xml']
console.log('XLSX  cells with formulas:')
for (const m of sheet.matchAll(/<c r="([A-Z]+\d+)"[^>]*>(.*?)<\/c>/g)) {
  if (m[2].includes('<f')) console.log('   ', m[1], (m[2].match(/<f[^>]*>([^<]*)<\/f>/) || [])[1], 'cached', (m[2].match(/<v>([^<]*)<\/v>/) || [])[1], /t="e"/.test(m[0]) ? '(error)' : '')
}
const shared = xl['xl/sharedStrings.xml'] || ''
console.log('XLSX  "Typed in A7" kept:', shared.includes('Typed in A7') || sheet.includes('Typed in A7'))
const pp = entries(path.join(dir, 'zeta-roadmap.pptx'))
const slide = pp['ppt/slides/slide1.xml']
console.log('PPTX  title text:', (slide.match(/<a:t>([^<]*Depth[^<]*)<\/a:t>/g) || []).join(' '))
