import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addItemToCart,
  buildAirtelUssdCode,
  buildMomoUssdCode,
  buildQuickWhatsappOrder,
  buildTelUri,
  buildWhatsappOrder,
  formatCartTotal,
  formatRwf,
  getCartPricedSum,
  getDeliveryAgreement,
  hasFreeDeliveryUpgrade,
  hasTbaItems,
  syncCartWithProducts,
  toLocalRwandaPhone,
  updateCartItemQty,
  validateProductSelection,
} from '../utils/commerce.ts';
import { Product } from '../types.ts';

const kissMe: Product = {
  id: 1,
  name: 'Kiss Me Eau de Parfum (100ml)',
  category: 'Perfumes',
  priceRwf: 15000,
  description: '',
  sizes: [],
  imageUrl: '',
  freeDelivery: true,
  inStock: true,
};

const boxers: Product = {
  id: 4,
  name: "Men's Plaid Cotton Boxers (3-Pack)",
  category: 'Undergarments',
  priceRwf: 10000,
  description: '',
  sizes: ['M', 'L', 'XL'],
  imageUrl: '',
  freeDelivery: false,
  inStock: true,
};

const pendingPerfume: Product = {
  id: 5,
  name: 'Blue Elixir Eau de Parfum (100ml)',
  category: 'Perfumes',
  priceRwf: 0,
  description: '',
  sizes: [],
  imageUrl: '',
  freeDelivery: false,
  inStock: true,
};

const soldOut: Product = {
  ...boxers,
  id: 99,
  name: 'Sold Out Item',
  inStock: false,
};

test('formatRwf handles priced, zero, negative, and invalid inputs', () => {
  assert.equal(formatRwf(15000), '15,000 RWF');
  assert.equal(formatRwf(0), 'Price TBA');
  assert.equal(formatRwf(-200), 'Price TBA');
  assert.equal(formatRwf(Number.NaN), 'Price TBA');
});

test('validateProductSelection enforces stock and required variants', () => {
  assert.equal(validateProductSelection(soldOut, 'M').valid, false);
  assert.equal(validateProductSelection(boxers, '').valid, false);
  assert.equal(validateProductSelection(boxers, 'XXL').valid, false);
  assert.equal(validateProductSelection(boxers, 'L').valid, true);
  assert.equal(validateProductSelection(kissMe, '').valid, true);
});

test('cart add, qty update, removal, and free delivery upgrade rules', () => {
  let cart = addItemToCart([], boxers, 'L');
  cart = addItemToCart(cart, boxers, 'L');
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 2);
  assert.equal(hasFreeDeliveryUpgrade(cart), false);
  assert.equal(formatCartTotal(cart), '20,000 RWF');

  cart = addItemToCart(cart, kissMe, '');
  assert.equal(hasFreeDeliveryUpgrade(cart), true);
  assert.equal(formatCartTotal(cart), '35,000 RWF');

  cart = updateCartItemQty(cart, '4:L', -1);
  assert.equal(cart.find((item) => item.key === '4:L')?.qty, 1);

  cart = updateCartItemQty(cart, '4:L', -1);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].productId, 1);
});

test('TBA pricing and syncing stock/price changes from admin updates', () => {
  let cart = addItemToCart([], pendingPerfume, '');
  assert.equal(formatCartTotal(cart), 'To Be Confirmed on WhatsApp');

  cart = addItemToCart(cart, kissMe, '');
  assert.equal(formatCartTotal(cart), '15,000 RWF + TBA items');

  const updatedProducts: Product[] = [
    { ...kissMe, inStock: false },
    { ...pendingPerfume, priceRwf: 18000, freeDelivery: true },
  ];
  const synced = syncCartWithProducts(cart, updatedProducts);
  assert.equal(synced.length, 1);
  assert.equal(synced[0].priceRwf, 18000);
  assert.equal(synced[0].freeDelivery, true);
  assert.equal(formatCartTotal(synced), '18,000 RWF');
});

test('buildWhatsappOrder validates fields and formats WhatsApp URL & receipt', () => {
  const emptyResult = buildWhatsappOrder({
    items: [],
    customerName: 'Alice',
    deliveryMethod: 'Delivery',
    neighborhood: 'Remera',
    shopWhatsapp: '250781555266',
  });
  assert.ok(emptyResult.error.length > 0);

  const items = addItemToCart(addItemToCart([], kissMe, ''), pendingPerfume, '');
  const missingArea = buildWhatsappOrder({
    items,
    customerName: 'Alice',
    deliveryMethod: 'Delivery',
    neighborhood: ' ',
    shopWhatsapp: '250781555266',
  });
  assert.ok(missingArea.error.length > 0);

  const deliveryOrder = buildWhatsappOrder({
    items,
    customerName: 'Jean Paul',
    deliveryMethod: 'Delivery',
    neighborhood: 'Kimironko',
    shopWhatsapp: '+250781555266',
  });
  assert.equal(deliveryOrder.error, '');
  assert.match(deliveryOrder.message, /15,000 RWF \[Free Delivery\]/);
  assert.match(deliveryOrder.message, /Price TBA/);
  assert.match(deliveryOrder.message, /15,000 RWF \+ TBA items/);
  assert.match(deliveryOrder.message, /FREE Delivery across Kigali/);
  assert.ok(deliveryOrder.url.startsWith('https://wa.me/250781555266?text='));

  assert.match(
    getDeliveryAgreement('Store Pickup', items),
    /Store Pickup \(Free/
  );
});

test('MTN MoMo helpers format Kigali number, USSD code, tel URI, and enriched receipts', () => {
  assert.equal(toLocalRwandaPhone('+250781555266'), '0781555266');
  assert.equal(toLocalRwandaPhone('250 781 555 266'), '0781555266');
  assert.equal(toLocalRwandaPhone('0781555266'), '0781555266');

  const ussd = buildMomoUssdCode(15000, '250781555266');
  assert.equal(ussd, '*182*1*1*0781555266*15000#');
  assert.equal(buildMomoUssdCode(0, '250781555266'), '');
  assert.equal(buildTelUri(ussd), 'tel:*182*1*1*0781555266*15000%23');

  const airtelUssd = buildAirtelUssdCode('+250781555266');
  assert.equal(airtelUssd, '*182*1*2*0781555266#');
  assert.equal(buildTelUri(airtelUssd), 'tel:*182*1*2*0781555266%23');

  const pricedAndTba = addItemToCart(addItemToCart([], kissMe, ''), pendingPerfume, '');
  assert.equal(getCartPricedSum(pricedAndTba), 15000);
  assert.equal(hasTbaItems(pricedAndTba), true);

  const onlyPriced = addItemToCart([], kissMe, '');
  assert.equal(hasTbaItems(onlyPriced), false);

  const order = buildWhatsappOrder({
    items: onlyPriced,
    customerName: 'Aline',
    customerPhone: '+250788123456',
    deliveryMethod: 'Delivery',
    neighborhood: 'Remera',
    paymentMethod: 'Pay via MTN MoMo (Now)',
    paymentStatus: 'Awaiting Verification',
    paymentReference: 'TX987654321',
    orderCode: 'AM-4201',
    orderNote: 'Call when near Kisimenti',
    shopWhatsapp: '250781555266',
  });
  assert.equal(order.error, '');
  assert.match(order.message, /AM-4201/);
  assert.match(order.message, /Pay via MTN MoMo \(Now\)/);
  assert.match(order.message, /Awaiting Verification/);
  assert.match(order.message, /TX987654321/);
  assert.match(order.message, /\+250788123456/);
  assert.match(order.message, /Call when near Kisimenti/);
});

test('buildQuickWhatsappOrder works without name or phone in EN and RW', () => {
  const items = addItemToCart([], kissMe, '');
  const en = buildQuickWhatsappOrder({
    items,
    deliveryMethod: 'Delivery',
    neighborhood: 'Remera',
    shopWhatsapp: '+250781555266',
    lang: 'en',
  });
  assert.match(en.message, /Hello AuraMart!/);
  assert.match(en.message, /Remera/);
  assert.ok(en.url.startsWith('https://wa.me/250781555266?text='));

  const rw = buildQuickWhatsappOrder({
    items,
    deliveryMethod: 'Store Pickup',
    shopWhatsapp: '250781555266',
    lang: 'rw',
  });
  assert.match(rw.message, /Muraho AuraMart!/);
  assert.match(rw.message, /Gufata ku iduka/);
  assert.ok(rw.url.startsWith('https://wa.me/250781555266?text='));
});

