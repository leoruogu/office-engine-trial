'use strict';
// The office thread for the trial page: LibreOffice's own bars hidden, a file opened from the engine's file system,
// Bold/Italic/Underline state reported to the page, a save on request.
let zetajs, css, context, desktop, xModel, ctrl;
const listeners = [];

function hideBars() {
  const config = css.configuration.ReadWriteAccess.create(context, 'en-US');
  for (const app of ['WriterWindowState', 'CalcWindowState', 'ImpressWindowState']) {
    let states;
    try {
      states = config.getByHierarchicalName('/org.openoffice.Office.UI.' + app + '/UIElements/States');
    } catch (e) {
      continue;
    }
    for (const name of states.getElementNames()) {
      const el = states.getByName(name);
      if (el.getByName('Visible')) el.setPropertyValue('Visible', false);
    }
  }
  config.commitChanges();
}

function transformUrl(unoUrl) {
  const io = {val: new css.util.URL({Complete: unoUrl})};
  css.util.URLTransformer.create(context).parseStrict(io);
  return io.val;
}

function dispatch(unoUrl) {
  const u = transformUrl(unoUrl);
  const d = ctrl.queryDispatch(u, '_self', 0);
  if (d) d.dispatch(u, []);
  return !!d;
}

function watchFormats() {
  for (const id of ['Bold', 'Italic', 'Underline']) {
    const u = transformUrl('.uno:' + id);
    const d = ctrl.queryDispatch(u, '_self', 0);
    if (!d) continue;
    const l = zetajs.unoObject([css.frame.XStatusListener], {
      disposing() {},
      statusChanged(state) {
        let v = zetajs.fromAny(state.State);
        if (typeof v !== 'boolean') v = false;
        zetajs.mainPort.postMessage({cmd: 'format', id, state: v});
      },
    });
    d.addStatusListener(l, u);
    listeners.push(l);
  }
}

function open(filename) {
  const t0 = Date.now();
  if (xModel) {
    try { xModel.close(true); } catch (e) { /* the previous document may already be gone */ }
  }
  xModel = desktop.loadComponentFromURL('file:///tmp/office/' + filename, '_default', 0, []);
  ctrl = xModel.getCurrentController();
  ctrl.getFrame().getContainerWindow().FullScreen = true;
  ctrl.getFrame().LayoutManager.hideElement('private:resource/menubar/menubar');
  dispatch('.uno:Sidebar');
  watchFormats();
  zetajs.mainPort.postMessage({cmd: 'opened', filename, ms: Date.now() - t0});
}

Module.zetajs.then(function (z) {
  zetajs = z;
  css = zetajs.uno.com.sun.star;
  context = zetajs.getUnoComponentContext();
  hideBars();
  desktop = css.frame.Desktop.create(context);
  zetajs.mainPort.onmessage = function (e) {
    try {
      switch (e.data.cmd) {
        case 'open':
          open(e.data.filename);
          break;
        case 'toggle':
          zetajs.mainPort.postMessage({cmd: 'toggled', id: e.data.id, ok: dispatch('.uno:' + e.data.id)});
          break;
        case 'save': {
          const t0 = Date.now();
          xModel.store();
          zetajs.mainPort.postMessage({cmd: 'stored', filename: e.data.filename, ms: Date.now() - t0});
          break;
        }
        default:
          zetajs.mainPort.postMessage({cmd: 'error', message: 'unknown ' + e.data.cmd});
      }
    } catch (err) {
      zetajs.mainPort.postMessage({cmd: 'error', message: String(err && (err.message || err))});
    }
  };
  zetajs.mainPort.postMessage({cmd: 'thread_ready'});
});
