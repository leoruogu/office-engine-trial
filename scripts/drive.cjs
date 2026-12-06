// electron drive.cjs <outPrefix> <url>: drives the ZetaOffice trial page with real input events.
// The output path comes first: Electron exits 127 when a URL argument is followed by another argument.
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

// The last two arguments: on Linux Electron keeps its Chromium switches in process.argv.
const [out, url] = process.argv.slice(-2)
// ZT_GL=swiftshader draws WebGL in software, for a machine with no GPU (a CI runner's VM).
if (process.env.ZT_GL) {
  app.commandLine.appendSwitch('ignore-gpu-blocklist')
  app.commandLine.appendSwitch('use-gl', 'angle')
  app.commandLine.appendSwitch('use-angle', process.env.ZT_GL)
  app.commandLine.appendSwitch('enable-unsafe-swiftshader')
}
app.setPath('userData', path.join(path.dirname(out), '.zeta-profile'))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const report = { ok: false, steps: [] }
const log = (...a) => {
  console.log(...a)
  report.steps.push(a.join(' '))
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1160, height: 860, webPreferences: { offscreen: true } })
  const consoleLines = []
  win.webContents.on('console-message', (...args) => { const e = args[0]; const msg = e && e.message !== undefined ? e.message : args[2]; consoleLines.push(String(msg).slice(0, 300)) })
  report.console = consoleLines
  const js = (code) => win.webContents.executeJavaScript(code)
  const until = async (code, ms, label) => {
    const t0 = Date.now()
    while (Date.now() - t0 < ms) {
      if (await js(code)) return Date.now() - t0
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
      if (!KEYS[ch] || ch === ' ') win.webContents.sendInputEvent({ type: 'char', keyCode: ch, modifiers })
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
      await wait(70)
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
    log('gpu status', JSON.stringify(app.getGPUFeatureStatus()))
    log('gpu', JSON.stringify(((await app.getGPUInfo('basic')) || {}).gpuDevice || null))
    log('webgl', await js(`(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return 'none'; const x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) })()`))
    await until('window.ztState && ztState.thread', 90000, 'engine start')
    log('engine ready in', Date.now() - t0, 'ms; page says', await js('ztState.threadMs'), 'ms; memory', mem(), 'MB')

    const run = async (file, act) => {
      const stem = file.split('.')[0]
      await js(`zt.open('${file}')`)
      const took = await until(`ztState.opened === '${file}'`, 120000, 'open ' + file)
      log(file, 'opened; engine', await js('ztState.openMs'), 'ms; seen', took, 'ms; memory', mem(), 'MB')
      await shot(`${stem}-1-opened`)
      await js('canvas.focus()')
      await act()
      await shot(`${stem}-2-typed`)
      await js(`zt.save('${file}')`)
      await until('ztState.saved', 60000, 'save ' + file)
      log(file, 'saved', JSON.stringify(await js('ztState.saved')), 'store', await js('ztState.stored.ms'), 'ms; formats', JSON.stringify(await js('ztState.fmt')))
      await shot(`${stem}-3-saved`)
    }
    await run('brief.docx', async () => {
      await type('Typed here. ')
      await js(`zt.toggle('Bold')`)
      await wait(400)
      await type('Bold through ZetaOffice. ')
      await js(`zt.toggle('Bold')`)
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
      await key('Tab')
      await key('Enter')
      await key('End')
      await type(' (edited)')
      await key('Escape')
      await key('Escape')
    })
    log('errors', JSON.stringify(await js('ztState.errors')))
    report.ok = true
  } catch (e) {
    log('FAILED', e.message)
    try {
      fs.writeFileSync(`${out}-failed.png`, (await win.webContents.capturePage()).toPNG())
      log('state', JSON.stringify(await js('ztState')))
    } catch (e2) {
      log('no state', e2.message)
    }
  }
  fs.writeFileSync(`${out}-report.json`, JSON.stringify(report, null, 1))
  app.exit(report.ok ? 0 : 1)
})
