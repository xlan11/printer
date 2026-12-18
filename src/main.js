const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createClient } = require('./shopify');
const { packingSlipHtml, addressLabelHtml } = require('./templates');
const { createSettingsStore } = require('./settings');

let win;
let store;
let client;
let clientKey = '';
let lastShop = null;
let watcher = null;
const printedFiles = new Set();

function getClient() {
  const s = store.load();
  const key = [s.shop, s.accessToken, s.clientId, s.clientSecret].join('|');
  if (!client || key !== clientKey) {
    client = createClient(s);
    clientKey = key;
  }
  return client;
}

const mm = (v) => Math.round(Number(v) * 1000); // mm -> microns

async function printHtml(html, { printer, pageSize, landscape = false }) {
  if (!printer) throw new Error('Choose a printer in Settings first.');
  const tmp = path.join(os.tmpdir(), `order-printer-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadFile(tmp);
    await new Promise((resolve, reject) => {
      w.webContents.print(
        { silent: true, deviceName: printer, printBackground: true, landscape, pageSize, margins: { marginType: 'none' } },
        (ok, reason) => (ok ? resolve() : reject(new Error(`Printing to "${printer}" failed: ${reason}`))),
      );
    });
  } finally {
    w.destroy();
    fs.rm(tmp, () => {});
  }
}

async function printPdf(file, printer) {
  if (!printer) throw new Error('Choose a label printer in Settings first.');
  if (process.platform !== 'win32') throw new Error('PDF printing is only set up for Windows.');
  const { print } = require('pdf-to-printer');
  await print(file, { printer, scale: 'fit' });
}

function slipJob(order) {
  const s = store.load();
  const html = packingSlipHtml(order, lastShop, { paper: s.slipPaper, footer: s.slipFooter });
  const pageSize = s.slipPaper === 'A4' ? 'A4' : 'Letter';
  return printHtml(html, { printer: s.slipPrinter, pageSize });
}

function labelJob(order) {
  const s = store.load();
  const w = Number(s.labelWidthMm) || 101.6;
  const h = Number(s.labelHeightMm) || 152.4;
  const html = addressLabelHtml(order, lastShop, { widthMm: w, heightMm: h });
  return printHtml(html, { printer: s.labelPrinter, pageSize: { width: mm(w), height: mm(h) } });
}

// Watch a folder (e.g. Downloads) and send new label PDFs straight to the label printer.
function restartWatcher() {
  if (watcher) { watcher.close(); watcher = null; }
  const s = store.load();
  if (!s.watchEnabled || !s.watchFolder || !fs.existsSync(s.watchFolder)) return;
  const startedAt = Date.now();
  const pattern = String(s.watchPattern || '').toLowerCase();
  watcher = fs.watch(s.watchFolder, (event, name) => {
    if (!name || !name.toLowerCase().endsWith('.pdf')) return;
    if (pattern && !name.toLowerCase().includes(pattern)) return;
    const full = path.join(s.watchFolder, name);
    if (printedFiles.has(full)) return;
    // Wait for the browser to finish writing the file, then print once.
    setTimeout(async () => {
      try {
        const st = fs.statSync(full);
        if (st.mtimeMs < startedAt || printedFiles.has(full)) return;
        printedFiles.add(full);
        await printPdf(full, store.load().labelPrinter);
        notify(`Printed label ${name}`);
      } catch (e) {
        if (e.code !== 'ENOENT') notify(`Could not print ${name}: ${e.message}`, true);
      }
    }, 1500);
  });
}

function notify(text, error = false) {
  if (win && !win.isDestroyed()) win.webContents.send('notice', { text, error });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 760,
    title: 'Order Printer',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  store = createSettingsStore(app.getPath('userData'), safeStorage);

  ipcMain.handle('settings:get', () => store.load());
  ipcMain.handle('settings:save', (_e, next) => { const s = store.save(next); restartWatcher(); return s; });
  ipcMain.handle('printers:list', async () => (await win.webContents.getPrintersAsync()).map((p) => p.name));
  ipcMain.handle('folder:pick', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    return r.canceled ? '' : r.filePaths[0];
  });
  ipcMain.handle('orders:list', async (_e, opts) => {
    const r = await getClient().listOrders(opts);
    lastShop = r.shop;
    return r;
  });
  ipcMain.handle('print', async (_e, { orders, what }) => {
    const results = [];
    for (const order of orders) {
      const jobs = [];
      if (what === 'slip' || what === 'both') jobs.push(slipJob(order));
      if (what === 'label' || what === 'both') jobs.push(labelJob(order));
      // Slip and label go to their two printers at the same time.
      const settled = await Promise.allSettled(jobs);
      const errors = settled.filter((x) => x.status === 'rejected').map((x) => x.reason.message);
      results.push({ name: order.name, ok: errors.length === 0, errors });
    }
    return results;
  });
  ipcMain.handle('label:pdf', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled) return 0;
    for (const f of r.filePaths) await printPdf(f, store.load().labelPrinter);
    return r.filePaths.length;
  });
  ipcMain.handle('preview', async (_e, { order, what }) => {
    const s = store.load();
    const html = what === 'label'
      ? addressLabelHtml(order, lastShop, { widthMm: s.labelWidthMm, heightMm: s.labelHeightMm })
      : packingSlipHtml(order, lastShop, { paper: s.slipPaper, footer: s.slipFooter });
    const tmp = path.join(os.tmpdir(), `order-printer-preview-${what}.html`);
    fs.writeFileSync(tmp, html, 'utf8');
    await shell.openPath(tmp);
  });

  createWindow();
  restartWatcher();
});

app.on('window-all-closed', () => app.quit());
