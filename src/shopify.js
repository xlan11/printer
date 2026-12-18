// Minimal Shopify Admin GraphQL client.
// Supports either a ready-made Admin API access token (shpat_...) or a
// Dev Dashboard app's client ID + secret (client credentials grant).

const API_VERSION = '2026-10';

const ORDERS_QUERY = `
query Orders($first: Int!, $query: String) {
  orders(first: $first, sortKey: CREATED_AT, reverse: true, query: $query) {
    nodes {
      id
      name
      createdAt
      email
      note
      displayFulfillmentStatus
      shippingLine { title }
      shippingAddress {
        name company address1 address2 city province provinceCode zip country countryCodeV2 phone
      }
      subtotalPriceSet { shopMoney { amount currencyCode } }
      totalShippingPriceSet { shopMoney { amount currencyCode } }
      totalPriceSet { shopMoney { amount currencyCode } }
      lineItems(first: 100) {
        nodes { title variantTitle sku quantity currentQuantity }
      }
    }
  }
  shop { name email billingAddress { address1 address2 city provinceCode zip country } }
}`;

function normalizeShopDomain(input) {
  let s = String(input || '').trim().toLowerCase();
  s = s.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!s) return '';
  if (!s.endsWith('.myshopify.com')) s = `${s}.myshopify.com`;
  return s;
}

function createClient({ shop, accessToken, clientId, clientSecret, fetchImpl = fetch }) {
  const domain = normalizeShopDomain(shop);
  let cached = null; // { token, expiresAt }

  async function getToken() {
    if (accessToken) return accessToken;
    if (!clientId || !clientSecret) {
      throw new Error('Add an Admin API access token, or a client ID and secret, in Settings.');
    }
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
    const res = await fetchImpl(`https://${domain}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Shopify sign-in failed (${res.status}): ${text.slice(0, 300)}`);
    const data = JSON.parse(text);
    cached = { token: data.access_token, expiresAt: Date.now() + (data.expires_in || 86399) * 1000 };
    return cached.token;
  }

  async function graphql(query, variables) {
    if (!domain) throw new Error('Set your store address in Settings.');
    const token = await getToken();
    const res = await fetchImpl(`https://${domain}/admin/api/${API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query, variables }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Shopify API error (${res.status}): ${text.slice(0, 300)}`);
    const data = JSON.parse(text);
    if (data.errors && data.errors.length) {
      throw new Error(`Shopify API error: ${data.errors.map((e) => e.message).join('; ')}`);
    }
    return data.data;
  }

  async function listOrders({ includeFulfilled = false, first = 50 } = {}) {
    const query = includeFulfilled ? 'status:open' : 'status:open AND fulfillment_status:unfulfilled';
    const data = await graphql(ORDERS_QUERY, { first, query });
    return { shop: data.shop, orders: data.orders.nodes };
  }

  return { listOrders, graphql };
}

module.exports = { createClient, normalizeShopDomain, API_VERSION };
