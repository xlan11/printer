// HTML templates for packing slips and address labels.

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function addressLines(a) {
  if (!a) return [];
  const cityLine = [a.city, a.provinceCode || a.province, a.zip].filter(Boolean).join(' ');
  return [a.name, a.company, a.address1, a.address2, cityLine, a.country].filter(Boolean);
}

function money(set) {
  const m = set && set.shopMoney;
  if (!m) return '';
  const n = Number(m.amount);
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: m.currencyCode }).format(n);
  } catch {
    return `${n.toFixed(2)} ${m.currencyCode}`;
  }
}

function itemQty(li) {
  return li.currentQuantity ?? li.quantity;
}

function packingSlipHtml(order, shop, opts = {}) {
  const items = (order.lineItems?.nodes || []).filter((li) => itemQty(li) > 0);
  const date = new Date(order.createdAt).toLocaleDateString();
  const shipTo = addressLines(order.shippingAddress).map(esc).join('<br>');
  const from = shop ? [shop.name, ...addressLines(shop.billingAddress)].map(esc).join('<br>') : '';
  const rows = items.map((li) => `
    <tr>
      <td class="q">${esc(itemQty(li))}</td>
      <td>${esc(li.title)}${li.variantTitle ? `<div class="v">${esc(li.variantTitle)}</div>` : ''}</td>
      <td class="sku">${esc(li.sku || '')}</td>
    </tr>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Packing slip ${esc(order.name)}</title>
<style>
  @page { size: ${opts.paper === 'Letter' ? 'letter' : 'A4'}; margin: 14mm; }
  body { font: 11pt/1.4 "Segoe UI", Arial, sans-serif; color: #111; margin: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 8px; }
  h1 { font-size: 20pt; margin: 0; }
  .meta { text-align: right; }
  .cols { display: flex; gap: 40px; margin: 18px 0; }
  .cols h3 { font-size: 9pt; text-transform: uppercase; letter-spacing: .05em; color: #555; margin: 0 0 4px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9pt; text-transform: uppercase; color: #555; border-bottom: 1px solid #999; padding: 6px 4px; }
  td { border-bottom: 1px solid #ddd; padding: 8px 4px; vertical-align: top; }
  td.q { width: 40px; font-weight: 600; }
  td.sku { width: 140px; color: #555; }
  .v { color: #555; font-size: 9.5pt; }
  .note { margin-top: 18px; padding: 10px; border: 1px solid #ccc; }
  footer { margin-top: 28px; text-align: center; color: #555; }
</style></head><body>
<header>
  <div><h1>${esc(shop?.name || 'Packing slip')}</h1><div>Packing slip</div></div>
  <div class="meta"><strong>Order ${esc(order.name)}</strong><br>${esc(date)}</div>
</header>
<div class="cols">
  <div><h3>Ship to</h3>${shipTo || '<em>No shipping address</em>'}</div>
  ${order.shippingLine?.title ? `<div><h3>Shipping method</h3>${esc(order.shippingLine.title)}</div>` : ''}
  ${from ? `<div><h3>From</h3>${from}</div>` : ''}
</div>
<table><thead><tr><th>Qty</th><th>Item</th><th>SKU</th></tr></thead><tbody>${rows}</tbody></table>
${order.note ? `<div class="note"><strong>Note:</strong> ${esc(order.note)}</div>` : ''}
${opts.footer ? `<footer>${esc(opts.footer)}</footer>` : ''}
</body></html>`;
}

// Address label sized to the label stock (mm).
function addressLabelHtml(order, shop, { widthMm = 101.6, heightMm = 152.4 } = {}) {
  const to = addressLines(order.shippingAddress).map(esc).join('<br>');
  const from = shop ? [shop.name, ...addressLines(shop.billingAddress)].map(esc).join('<br>') : '';
  const small = Math.min(widthMm, heightMm) < 70;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Label ${esc(order.name)}</title>
<style>
  @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
  html, body { margin: 0; width: ${widthMm}mm; height: ${heightMm}mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #000; box-sizing: border-box; padding: ${small ? 2 : 5}mm; display: flex; flex-direction: column; }
  .from { font-size: ${small ? 6 : 8}pt; line-height: 1.25; border-bottom: 1px solid #000; padding-bottom: 2mm; }
  .to { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .to .lbl { font-size: ${small ? 6 : 8}pt; font-weight: 700; }
  .to .addr { font-size: ${small ? 10 : 15}pt; font-weight: 600; line-height: 1.3; }
  .foot { font-size: ${small ? 6 : 8}pt; display: flex; justify-content: space-between; border-top: 1px solid #000; padding-top: 1.5mm; }
</style></head><body>
${from && !small ? `<div class="from">${from}</div>` : ''}
<div class="to"><div class="lbl">SHIP TO</div><div class="addr">${to}</div></div>
<div class="foot"><span>${esc(order.name)}</span><span>${esc(order.shippingLine?.title || '')}</span></div>
</body></html>`;
}

module.exports = { packingSlipHtml, addressLabelHtml, addressLines, esc };
