module.exports.order = {
  id: 'gid://shopify/Order/1', name: '#1001', createdAt: '2026-12-17T10:00:00Z', email: 'a@example.com',
  note: 'Gift <wrap> please', displayFulfillmentStatus: 'UNFULFILLED', shippingLine: { title: 'Standard' },
  shippingAddress: { name: 'Jane Doe', company: '', address1: '1 Main St', address2: 'Apt 2', city: 'Dublin', provinceCode: 'D', zip: 'D01 X2', country: 'Ireland', countryCodeV2: 'IE' },
  lineItems: { nodes: [
    { title: 'Blue Mug', variantTitle: 'Large', sku: 'MUG-L', quantity: 2, currentQuantity: 2 },
    { title: 'Removed item', variantTitle: null, sku: 'X', quantity: 1, currentQuantity: 0 },
  ] },
};
module.exports.shop = { name: 'Test Shop', billingAddress: { address1: '9 Shop Rd', city: 'Cork', zip: 'T12', country: 'Ireland' } };
