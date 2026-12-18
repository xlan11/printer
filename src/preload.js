const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  listPrinters: () => ipcRenderer.invoke('printers:list'),
  pickFolder: () => ipcRenderer.invoke('folder:pick'),
  listOrders: (opts) => ipcRenderer.invoke('orders:list', opts),
  print: (orders, what) => ipcRenderer.invoke('print', { orders, what }),
  printLabelPdf: () => ipcRenderer.invoke('label:pdf'),
  preview: (order, what) => ipcRenderer.invoke('preview', { order, what }),
  onNotice: (fn) => ipcRenderer.on('notice', (_e, n) => fn(n)),
});
