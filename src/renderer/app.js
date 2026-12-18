const $ = (s) => document.querySelector(s);
let orders = [];
let noticeTimer;

function notice(text, error = false) {
  const n = $('#notice');
  n.textContent = text;
  n.classList.toggle('error', error);
  n.classList.remove('hidden');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => n.classList.add('hidden'), error ? 9000 : 4000);
}
window.api.onNotice((n) => notice(n.text, n.error));

// Tabs
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === b));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('hidden', p.id !== b.dataset.tab));
}));

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function renderOrders() {
  const tbody = $('#orderRows');
  tbody.replaceChildren();
  if (!orders.length) {
    const tr = el('tr');
    const td = el('td', 'No orders to print.', 'empty');
    td.colSpan = 8;
    tr.append(td);
    tbody.append(tr);
    return;
  }
  orders.forEach((o, i) => {
    const tr = el('tr');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.dataset.index = i;
    cb.className = 'pick';
    const td0 = el('td'); td0.append(cb);
    const a = o.shippingAddress || {};
    const shipTo = el('td');
    shipTo.append(el('div', a.name || '—'), el('div', [a.city, a.provinceCode, a.countryCodeV2].filter(Boolean).join(', '), 'small'));
    const items = (o.lineItems?.nodes || []).filter((li) => (li.currentQuantity ?? li.quantity) > 0);
    const count = items.reduce((n, li) => n + (li.currentQuantity ?? li.quantity), 0);
    const itemsTd = el('td');
    itemsTd.append(el('div', `${count} item${count === 1 ? '' : 's'}`), el('div', items.map((li) => li.title).join(', '), 'small'));
    const links = el('td', null, 'links');
    for (const [label, what] of [['Slip', 'slip'], ['Label', 'label']]) {
      const b = el('button', `Preview ${label}`);
      b.addEventListener('click', () => window.api.preview(o, what));
      links.append(b, ' ');
    }
    tr.append(td0, el('td', o.name), el('td', new Date(o.createdAt).toLocaleDateString()), shipTo, itemsTd,
      el('td', o.shippingLine?.title || ''), el('td', o.displayFulfillmentStatus), links);
    tbody.append(tr);
  });
}

function selected() {
  return [...document.querySelectorAll('.pick:checked')].map((c) => orders[Number(c.dataset.index)]);
}

async function refresh() {
  const btn = $('#refresh');
  btn.disabled = true;
  try {
    const r = await window.api.listOrders({ includeFulfilled: $('#includeFulfilled').checked });
    orders = r.orders;
    renderOrders();
    $('#selectAll').checked = false;
    notice(`Loaded ${orders.length} order${orders.length === 1 ? '' : 's'}`);
  } catch (e) {
    notice(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);
  } finally {
    btn.disabled = false;
  }
}

async function doPrint(what) {
  const picks = selected();
  if (!picks.length) return notice('Tick the orders you want to print first.', true);
  try {
    const results = await window.api.print(picks, what);
    const bad = results.filter((r) => !r.ok);
    if (bad.length) notice(bad.map((r) => `${r.name}: ${r.errors.join('; ')}`).join('\n'), true);
    else notice(`Sent ${results.length} order${results.length === 1 ? '' : 's'} to the printer${what === 'both' ? 's' : ''}`);
  } catch (e) {
    notice(e.message, true);
  }
}

$('#refresh').addEventListener('click', refresh);
$('#includeFulfilled').addEventListener('change', refresh);
$('#selectAll').addEventListener('change', (e) => document.querySelectorAll('.pick').forEach((c) => { c.checked = e.target.checked; }));
$('#printSlips').addEventListener('click', () => doPrint('slip'));
$('#printLabels').addEventListener('click', () => doPrint('label'));
$('#printBoth').addEventListener('click', () => doPrint('both'));
$('#printPdf').addEventListener('click', async () => {
  try {
    const n = await window.api.printLabelPdf();
    if (n) notice(`Sent ${n} label PDF${n === 1 ? '' : 's'} to the label printer`);
  } catch (e) { notice(e.message, true); }
});

// Settings
const form = $('#settingsForm');

async function loadPrinters(current) {
  const printers = await window.api.listPrinters();
  for (const name of ['slipPrinter', 'labelPrinter']) {
    const sel = form.elements[name];
    sel.replaceChildren(el('option', '— choose —'));
    sel.firstChild.value = '';
    for (const p of printers) { const o = el('option', p); o.value = p; sel.append(o); }
    sel.value = current[name] || '';
  }
}

async function loadSettings() {
  const s = await window.api.getSettings();
  for (const [k, v] of Object.entries(s)) {
    const f = form.elements[k];
    if (!f) continue;
    if (f.type === 'checkbox') f.checked = !!v; else f.value = v ?? '';
  }
  await loadPrinters(s);
  return s;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = {};
  for (const f of form.elements) {
    if (!f.name) continue;
    data[f.name] = f.type === 'checkbox' ? f.checked : f.value.trim();
  }
  await window.api.saveSettings(data);
  notice('Settings saved');
});
$('#reloadPrinters').addEventListener('click', async () => loadPrinters(await window.api.getSettings()));
$('#pickFolder').addEventListener('click', async () => {
  const dir = await window.api.pickFolder();
  if (dir) form.elements.watchFolder.value = dir;
});

loadSettings().then((s) => { if (s.shop) refresh(); });
