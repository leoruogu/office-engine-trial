// electron drive.cjs <outPrefix> <url>: drives the Qt-free engine's trial page with real input events.
// The page's own canvas takes the keys and forwards them through LibreOfficeKit.
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

const [out, url] = process.argv.slice(-2)
app.setPath('userData', path.join(path.dirname(out), '.lowa-profile'))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const report = { ok: false, steps: [] }
const log = (...a) => {
  console.log(...a)
  report.steps.push(a.join(' '))
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1160, height: 860, webPreferences: { offscreen: true } })
  const lines = []
  win.webContents.on('console-message', (...args) => { const e = args[0]; const m = e && e.message !== undefined ? e.message : args[2]; lines.push(String(m).slice(0, 300)) })
  report.console = lines
  const js = (code) => win.webContents.executeJavaScript(code)
  const until = async (code, ms, label) => {
    const t0 = Date.now()
    while (Date.now() - t0 < ms) {
      if (await js(code)) return Date.now() - t0
      if (await js('lw.errors.length')) throw new Error(label + ': ' + (await js('JSON.stringify(lw.errors)')))
      await wait(250)
    }
    throw new Error('timed out: ' + label)
  }
  const shot = async (n) => {
    await wait(900)
    fs.writeFileSync(`${out}-${n}.png`, (await win.webContents.capturePage()).toPNG())
  }
  const KEYS = { '\n': 'Enter', '\t': 'Tab', ' ': 'Space' }
  const type = async (text) => {
    for (const ch of text) {
      const upper = ch !== ch.toLowerCase()
      const keyCode = KEYS[ch] || (upper ? ch.toLowerCase() : ch)
      const modifiers = upper ? ['shift'] : []
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
      win.webContents.sendInputEvent({ type: 'char', keyCode: ch, modifiers })
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
      await wait(60)
    }
  }
  const key = async (keyCode, modifiers = []) => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
    await wait(250)
  }
  const mem = () => Math.round(app.getAppMetrics().reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024)
  try {
    const t0 = Date.now()
    await win.loadURL(url)
    log('isolated', await js('crossOriginIsolated'))
    await until('lw.ready', 180000, 'engine start')
    log('engine ready in', Date.now() - t0, 'ms; kit start', await js('JSON.stringify(lw.start)'), '; memory', mem(), 'MB')
    const run = async (file, act) => {
      const stem = file.split('.')[0]
      await js(`lwo.open('${file}')`)
      const took = await until(`lw.opened === '${file}'`, 120000, 'open ' + file)
      log(file, 'opened', await js('JSON.stringify(lw.open)'), 'seen', took, 'ms; memory', mem(), 'MB')
      await shot(`${stem}-1-opened`)
      await js('document.getElementById("page").focus()')
      await act()
      await wait(1200)
      await shot(`${stem}-2-typed`)
      await js(`lwo.save('${file}')`)
      await until('lw.saved', 60000, 'save ' + file)
      log(file, 'saved', await js('JSON.stringify(lw.saved)'), '; keys', await js('lw.keys'), '; paint ms', await js('JSON.stringify(lw.paints.slice(-4))'))
      await shot(`${stem}-3-saved`)
    }
    await run('brief.docx', async () => {
      await type('Typed here. ')
      await js(`lwo.toggle('Bold')`)
      await wait(400)
      await type('Bold through the kit. ')
      await js(`lwo.toggle('Bold')`)
      await wait(400)
    })
    await run('requests.xlsx', async () => {
      for (let i = 0; i < 6; i++) await key('Down')
      await type('Typed in A7')
      await key('Tab')
      await type('=B2*2')
      await key('Enter')
    })
    await run('roadmap.pptx', async () => {
      await wait(1500)
      const parts = [await js('lok.part()')]
      for (const k of ['Tab', 'Enter', 'End']) {
        await key(k)
        await wait(300)
        parts.push(`${k}:${await js('lok.part()')}`)
      }
      await type(' (edited)')
      await key('Escape')
      await key('Escape')
      log('slide after each key', parts.join(' '))
    })
    log('errors', await js('JSON.stringify(lw.errors)'))
    report.ok = true
  } catch (e) {
    log('FAILED', e.message)
    try {
      fs.writeFileSync(`${out}-failed.png`, (await win.webContents.capturePage()).toPNG())
      log('state', await js('JSON.stringify({ready: lw.ready, start: lw.start, opened: lw.opened, errors: lw.errors})'))
    } catch (e2) {
      log('no state', e2.message)
    }
  }
  fs.writeFileSync(`${out}-report.json`, JSON.stringify(report, null, 1))
  app.exit(report.ok ? 0 : 1)
})
