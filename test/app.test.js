const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createClient, normalizeShopDomain, API_VERSION } = require('../src/shopify');
const { packingSlipHtml, addressLabelHtml } = require('../src/templates');
const { createSettingsStore } = require('../src/settings');
const { order, shop } = require('./fixtures');

const res = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });

test('normalizes store address', () => {
  assert.equal(normalizeShopDomain('https://My-Store.myshopify.com/admin'), 'my-store.myshopify.com');
  assert.equal(normalizeShopDomain('my-store'), 'my-store.myshopify.com');
});

test('client credentials grant then GraphQL, token cached', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/admin/oauth/access_token')) return res(200, { access_token: 'tok', expires_in: 86399 });
    return res(200, { data: { orders: { nodes: [order] }, shop } });
  };
  const c = createClient({ shop: 'my-store', clientId: 'id', clientSecret: 'sec', fetchImpl });
  const r = await c.listOrders();
  await c.listOrders();
  assert.equal(r.orders[0].name, '#1001');
  assert.equal(calls.filter((x) => x.url.includes('oauth')).length, 1);
  const gql = calls[1];
  assert.equal(gql.url, `https://my-store.myshopify.com/admin/api/${API_VERSION}/graphql.json`);
  assert.equal(gql.init.headers['X-Shopify-Access-Token'], 'tok');
  assert.match(JSON.parse(gql.init.body).variables.query, /fulfillment_status:unfulfilled/);
  assert.match(calls[0].init.body, /grant_type=client_credentials/);
});

test('uses access token directly and surfaces GraphQL errors', async () => {
  const fetchImpl = async (url, init) => {
    assert.ok(!url.includes('oauth'));
    assert.equal(init.headers['X-Shopify-Access-Token'], 'shpat_x');
    return res(200, { errors: [{ message: 'Access denied for orders field' }] });
  };
  const c = createClient({ shop: 's', accessToken: 'shpat_x', fetchImpl });
  await assert.rejects(c.listOrders(), /Access denied/);
});

test('packing slip escapes input and skips removed items', () => {
  const html = packingSlipHtml(order, shop, { paper: 'A4', footer: 'Thanks' });
  assert.match(html, /Blue Mug/);
  assert.doesNotMatch(html, /Removed item/);
  assert.match(html, /Gift &lt;wrap&gt; please/);
  assert.match(html, /size: A4/);
});

test('address label sized to stock', () => {
  const html = addressLabelHtml(order, shop, { widthMm: 62, heightMm: 100 });
  assert.match(html, /size: 62mm 100mm/);
  assert.match(html, /Jane Doe/);
});

test('settings round-trip encrypts secrets on disk', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'op-'));
  const fake = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(`enc:${s}`),
    decryptString: (b) => b.toString().replace(/^enc:/, ''),
  };
  const store = createSettingsStore(dir, fake);
  store.save({ shop: 'x', clientSecret: 'topsecret' });
  const disk = fs.readFileSync(path.join(dir, 'settings.json'), 'utf8');
  assert.doesNotMatch(disk, /topsecret/);
  assert.equal(store.load().clientSecret, 'topsecret');
  assert.equal(store.load().labelWidthMm, 101.6);
});
