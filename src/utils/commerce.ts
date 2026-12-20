import { CartItem, DeliveryMethod, Product } from '../types';

export const FREE_DELIVERY_STATUS = 'FREE Delivery (Qualified item in cart)';
export const PAID_DELIVERY_STATUS =
  'Delivery Available — Buyer pays rider transport fee upon arrival';

export function formatRwf(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 'Price TBA';
  }
  return `${Math.round(amount).toLocaleString('en-US')} RWF`;
}

export function formatCartTotal(items: CartItem[]): string {
  const pricedSum = items.reduce(
    (sum, item) => sum + (item.priceRwf > 0 ? item.priceRwf * item.qty : 0),
    0
  );
  const hasTba = items.some((item) => item.priceRwf <= 0);
  if (pricedSum === 0 && hasTba) {
    return 'To Be Confirmed on WhatsApp';
  }
  const formatted = `${Math.round(pricedSum).toLocaleString('en-US')} RWF`;
  return hasTba ? `${formatted} + TBA items` : formatted;
}

export function hasFreeDeliveryUpgrade(items: CartItem[]): boolean {
  return items.some((item) => item.freeDelivery);
}

export function getDeliveryAgreement(
  deliveryMethod: DeliveryMethod,
  items: CartItem[],
  shopName = 'AuraMart'
): string {
  if (deliveryMethod === 'Store Pickup') {
    return `Store Pickup (Free — Pickup at ${shopName} Kigali)`;
  }
  if (hasFreeDeliveryUpgrade(items)) {
    return 'FREE Delivery across Kigali (Qualified item in cart)';
  }
  return PAID_DELIVERY_STATUS;
}

export function validateProductSelection(
  product: Product | undefined,
  selectedSize: string
): { valid: boolean; error: string } {
  if (!product || !product.inStock) {
    return { valid: false, error: 'This item is currently out of stock.' };
  }
  if (product.sizes.length > 0 && !product.sizes.includes(selectedSize)) {
    return {
      valid: false,
      error: `Please select an option (${product.sizes.join(', ')}) first.`,
    };
  }
  return { valid: true, error: '' };
}

export function addItemToCart(
  cart: CartItem[],
  product: Product,
  size: string
): CartItem[] {
  const key = `${product.id}:${size}`;
  const existing = cart.find((item) => item.key === key);
  if (existing) {
    return cart.map((item) =>
      item.key === key ? { ...item, qty: item.qty + 1 } : item
    );
  }
  return [
    ...cart,
    {
      key,
      productId: product.id,
      name: product.name,
      category: product.category,
      priceRwf: product.priceRwf,
      qty: 1,
      size,
      freeDelivery: product.freeDelivery,
      imageUrl: product.imageUrl,
    },
  ];
}

export function updateCartItemQty(
  cart: CartItem[],
  key: string,
  delta: number
): CartItem[] {
  return cart
    .map((item) => (item.key === key ? { ...item, qty: item.qty + delta } : item))
    .filter((item) => item.qty > 0);
}

export function syncCartWithProducts(
  cart: CartItem[],
  products: Product[]
): CartItem[] {
  const productMap = new Map(products.map((p) => [p.id, p]));
  return cart
    .map((item) => {
      const product = productMap.get(item.productId);
      if (!product || !product.inStock) return null;
      return {
        ...item,
        name: product.name,
        priceRwf: product.priceRwf,
        freeDelivery: product.freeDelivery,
      };
    })
    .filter((item): item is CartItem => item !== null);
}

export const PAYMENT_METHODS = [
  'Pay via MTN MoMo (Now)',
  'Pay via Airtel Money (Now)',
  'MTN MoMo on Delivery',
  'Cash on Delivery',
  'Confirm on WhatsApp',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function getCartPricedSum(items: CartItem[]): number {
  return items.reduce(
    (sum, item) => sum + (item.priceRwf > 0 ? Math.round(item.priceRwf) * item.qty : 0),
    0
  );
}

export function hasTbaItems(items: CartItem[]): boolean {
  return items.some((item) => item.priceRwf <= 0);
}

export function toLocalRwandaPhone(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('250') && digits.length === 12) {
    return `0${digits.slice(3)}`;
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return `0${digits}`;
  }
  return digits;
}

export function buildMomoUssdCode(amountRwf: number, momoPhone: string): string {
  const amount = Math.round(amountRwf);
  if (!Number.isFinite(amount) || amount <= 0) return '';
  const localPhone = toLocalRwandaPhone(momoPhone);
  if (localPhone.length < 9) return '';
  return `*182*1*1*${localPhone}*${amount}#`;
}

export function buildAirtelUssdCode(airtelPhone: string): string {
  const localPhone = toLocalRwandaPhone(airtelPhone);
  if (localPhone.length < 9) return '';
  return `*182*1*2*${localPhone}#`;
}

export function buildTelUri(ussdCode: string): string {
  if (!ussdCode) return '';
  return `tel:${ussdCode.replace(/#/g, '%23')}`;
}

export function buildQuickWhatsappOrder(params: {
  items: CartItem[];
  deliveryMethod: DeliveryMethod;
  neighborhood?: string;
  shopWhatsapp: string;
  lang?: 'en' | 'rw';
  shopName?: string;
}): { message: string; url: string } {
  const shopName = params.shopName ?? 'AuraMart';
  const lang = params.lang ?? 'en';
  const area = (params.neighborhood ?? '').trim();
  const cleanPhone = params.shopWhatsapp.replace(/\D/g, '');

  if (params.items.length === 0) {
    return { message: '', url: `https://wa.me/${cleanPhone}` };
  }

  const itemLines = params.items.map((item, idx) => {
    const sizeStr = item.size ? ` (${item.size})` : '';
    const lineCost = item.priceRwf > 0 ? formatRwf(item.priceRwf * item.qty) : (lang === 'rw' ? 'Igiciro TBA' : 'Price TBA');
    return `${idx + 1}. ${item.qty}x ${item.name}${sizeStr} — ${lineCost}`;
  });

  const deliveryLine =
    params.deliveryMethod === 'Store Pickup'
      ? lang === 'rw'
        ? 'Gufata ku iduka (Ubuntu)'
        : 'Store Pickup (Free)'
      : hasFreeDeliveryUpgrade(params.items)
      ? lang === 'rw'
        ? `FREE Delivery${area ? ` — ${area}` : ' (Kigali)'}`
        : `FREE Delivery${area ? ` — ${area}` : ' (Kigali)'}`
      : lang === 'rw'
      ? `Delivery (Umuguzi yishyura transport)${area ? ` — ${area}` : ''}`
      : `Delivery (Buyer pays transport)${area ? ` — ${area}` : ''}`;

  const lines =
    lang === 'rw'
      ? [
          `Muraho ${shopName}! Ndashaka gutumiza:`,
          '',
          ...itemLines,
          '',
          `Igiteranyo: ${formatCartTotal(params.items)}`,
          `Delivery: ${deliveryLine}`,
        ]
      : [
          `Hello ${shopName}! I would like to order:`,
          '',
          ...itemLines,
          '',
          `Total: ${formatCartTotal(params.items)}`,
          `Delivery: ${deliveryLine}`,
        ];

  const message = lines.join('\n');
  return {
    message,
    url: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`,
  };
}

export function buildWhatsappOrder(params: {
  items: CartItem[];
  customerName: string;
  deliveryMethod: DeliveryMethod;
  neighborhood: string;
  shopWhatsapp: string;
  shopName?: string;
  orderCode?: string;
  customerPhone?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  paymentReference?: string;
  orderNote?: string;
}): { message: string; url: string; error: string } {
  const shopName = params.shopName ?? 'AuraMart';
  const trimmedName = params.customerName.trim();
  const trimmedArea = params.neighborhood.trim();
  const trimmedPhone = (params.customerPhone ?? '').trim();
  const trimmedNote = (params.orderNote ?? '').trim();
  const trimmedRef = (params.paymentReference ?? '').trim();

  if (params.items.length === 0) {
    return { message: '', url: '', error: 'Your shopping bag is empty.' };
  }
  if (!trimmedName) {
    return {
      message: '',
      url: '',
      error: 'Please enter your name before placing the order.',
    };
  }
  if (params.deliveryMethod === 'Delivery' && !trimmedArea) {
    return {
      message: '',
      url: '',
      error: 'Please enter your Kigali neighborhood or landmark.',
    };
  }

  const itemLines = params.items.map((item, idx) => {
    const sizeStr = item.size ? ` (Option: ${item.size})` : '';
    const freeTag = item.freeDelivery ? ' [Free Delivery]' : '';
    const lineCost =
      item.priceRwf > 0 ? formatRwf(item.priceRwf * item.qty) : 'Price TBA';
    return `${idx + 1}. ${item.qty}x ${item.name}${sizeStr} — ${lineCost}${freeTag}`;
  });

  const header = params.orderCode
    ? `Hello ${shopName}! Order *${params.orderCode}*:`
    : `Hello ${shopName}! I would like to place an order:`;

  const lines = [
    header,
    '',
    '*Order Items:*',
    ...itemLines,
    '',
    `*Total Product Cost:* ${formatCartTotal(params.items)}`,
    `*Delivery & Transport Agreement:* ${getDeliveryAgreement(
      params.deliveryMethod,
      params.items,
      shopName
    )}`,
  ];

  if (params.paymentMethod) {
    lines.push(`*Payment Method:* ${params.paymentMethod}`);
  }
  if (params.paymentStatus) {
    lines.push(`*Payment Status:* ${params.paymentStatus}`);
  }
  if (trimmedRef) {
    lines.push(`*MoMo Ref / Transaction ID:* ${trimmedRef}`);
  }

  lines.push(`*Customer Name:* ${trimmedName}`);
  if (trimmedPhone) {
    lines.push(`*Phone:* ${trimmedPhone}`);
  }
  lines.push(`*Delivery Method:* ${params.deliveryMethod}`);
  lines.push(
    `*Location / Landmark:* ${
      params.deliveryMethod === 'Store Pickup' ? 'Store Pickup' : trimmedArea
    }`
  );
  if (trimmedNote) {
    lines.push(`*Note:* ${trimmedNote}`);
  }

  const message = lines.join('\n');
  const cleanPhone = params.shopWhatsapp.replace(/\D/g, '');
  const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  return { message, url, error: '' };
}
