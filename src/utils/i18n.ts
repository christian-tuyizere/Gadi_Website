import type { ProductCategory } from '../types';

export type Lang = 'en' | 'rw';

export interface Translations {
  bannerLead: string;
  bannerBold: string;
  bannerTail: string;
  navStorefront: string;
  bag: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitleBefore: string;
  heroSubtitleAfter: string;
  browseCollection: (count: number) => string;
  shopPerfumes: string;
  searchPlaceholder: string;
  noMatches: string;
  resetFilters: string;
  allLabel: string;
  categoryLabels: Record<ProductCategory, string>;
  inStock: string;
  outOfStock: string;
  priceTbaShort: string;
  priceTbaBadge: string;
  freeDeliveryCard: string;
  paidDeliveryCard: string;
  selectOption: string;
  addToBag: string;
  bagTitle: string;
  bagEmpty: string;
  totalLabel: string;
  deliveryOption: string;
  pickupOption: string;
  whereInKigali: string;
  freeDeliveryBanner: string;
  paidDeliveryBanner: string;
  pickupBanner: string;
  payHostedNow: (total: string) => string;
  payMomoNow: (total: string) => string;
  payAirtelNow: string;
  orderOnWhatsapp: string;
  copyOrder: string;
  copied: string;
  clearBag: string;
  removeItem: string;
  tbaConfirmNote: string;
  paymentHint: (phone: string) => string;
  optionPrefix: string;
  freeDeliveryTag: string;
  policyTitle: string;
  policyBody: string;
  footerMeta: string;
  footerWhatsapp: string;
  signIn: string;
  signOut: string;
  myOrders: string;
  manageStore: string;
  ordersEmpty: string;
  ordersSignInPrompt: string;
  cancelOrder: string;
  iHavePaid: string;
  orderSavedToast: (code: string) => string;
  orderStatuses: Record<'Pending' | 'Confirmed' | 'Out for Delivery' | 'Delivered' | 'Cancelled', string>;
  paymentStatuses: Record<'Unpaid' | 'Awaiting Verification' | 'Paid' | 'Pay on Delivery', string>;
  backToStore: string;
  guestCheckoutHint: string;
  closeLabel: string;
  authErrorText: string;
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  en: {
    bannerLead: 'Delivery is available across Kigali. ',
    bannerBold: 'Selected perfumes include FREE Delivery.',
    bannerTail: ' For other items, transport is paid upon arrival (or free store pickup).',
    navStorefront: 'Storefront',
    bag: 'Bag',
    heroEyebrow: 'AuraMart Kigali · Perfumes, Mists, Caps & Essentials',
    heroTitle: 'Signature Scents & Daily Essentials',
    heroSubtitleBefore:
      'Shop authentic Eau de Parfum, body mists, undergarments, caps, sleep bonnets, belts, and chains. Pay with ',
    heroSubtitleAfter: ' (+250 781 555 266) or order straight on WhatsApp.',
    browseCollection: (count) => `Browse Collection (${count})`,
    shopPerfumes: 'Shop Perfumes',
    searchPlaceholder: 'Search perfumes, caps, bonnets...',
    noMatches: 'No items matched your search.',
    resetFilters: 'Reset filters',
    allLabel: 'All',
    categoryLabels: {
      Perfumes: 'Perfumes',
      'Body Mists': 'Body Mists',
      Undergarments: 'Undergarments',
      'Caps & Hats': 'Caps & Hats',
      'Hair Bonnets': 'Hair Bonnets',
      'Belts & Jewelry': 'Belts & Jewelry',
      Essentials: 'Essentials',
    },
    inStock: 'In Stock',
    outOfStock: 'Out of Stock',
    priceTbaShort: 'Price TBA',
    priceTbaBadge: 'Price TBA · Confirm on WhatsApp',
    freeDeliveryCard: 'Free Delivery across Kigali',
    paidDeliveryCard: 'Delivery Available (Buyer Pays Transport)',
    selectOption: 'Select Option / Size',
    addToBag: 'Add to Bag',
    bagTitle: 'Your AuraMart Bag',
    bagEmpty: 'Your bag is empty. Tap Add to Bag on any item to begin.',
    totalLabel: 'Total',
    deliveryOption: 'Delivery',
    pickupOption: 'Pickup (Free)',
    whereInKigali: 'Kigali area (optional)',
    freeDeliveryBanner: 'FREE Delivery across Kigali',
    paidDeliveryBanner: 'Buyer pays rider transport upon arrival',
    pickupBanner: 'Free Store Pickup at AuraMart Kigali',
    payHostedNow: (total) => `Pay ${total} Now`,
    payMomoNow: (total) => `Pay ${total} via MTN MoMo`,
    payAirtelNow: 'Pay via Airtel Money',
    orderOnWhatsapp: 'Order on WhatsApp',
    copyOrder: 'Copy Order',
    copied: 'Copied',
    clearBag: 'Clear Bag',
    removeItem: 'Remove',
    tbaConfirmNote: 'Includes Price TBA item(s) — confirm the final total on WhatsApp before paying.',
    paymentHint: (phone) =>
      `Payments go directly to ${phone}. After paying, tap Order on WhatsApp so we dispatch right away.`,
    optionPrefix: 'Option',
    freeDeliveryTag: 'Free Delivery',
    policyTitle: 'Hygiene & Return Policy:',
    policyBody:
      'For hygiene reasons, opened perfumes, body mists, and undergarments cannot be returned or exchanged.',
    footerMeta:
      'AuraMart Kigali · Perfumes, Mists, Undergarments, Caps, Bonnets & Essentials · +250 781 555 266',
    footerWhatsapp: 'Order on WhatsApp (+250 781 555 266)',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    myOrders: 'My Orders',
    manageStore: 'Manage Store',
    ordersEmpty: 'No saved orders yet. When you tap a payment or WhatsApp button while signed in, your order appears here.',
    ordersSignInPrompt: 'Sign in with Google to save your language, bag, and order history securely across devices.',
    cancelOrder: 'Cancel Order',
    iHavePaid: 'I Have Paid',
    orderSavedToast: (code) => `Order ${code} saved to your account.`,
    orderStatuses: {
      Pending: 'Pending',
      Confirmed: 'Confirmed',
      'Out for Delivery': 'Out for Delivery',
      Delivered: 'Delivered',
      Cancelled: 'Cancelled',
    },
    paymentStatuses: {
      Unpaid: 'Unpaid',
      'Awaiting Verification': 'Awaiting Verification',
      Paid: 'Paid',
      'Pay on Delivery': 'Pay on Delivery',
    },
    backToStore: 'Back to Storefront',
    guestCheckoutHint: 'Sign in to track orders (optional)',
    closeLabel: 'Close',
    authErrorText: 'Could not complete Google Sign-In. Please try again and allow popups.',
  },
  rw: {
    bannerLead: 'Delivery irahari hose i Kigali. ',
    bannerBold: 'Parufe zatoranyijwe zifite FREE Delivery.',
    bannerTail: ' Ku bindi bicuruzwa, umuguzi yishyura transport bimugezeho (cyangwa gufata ku iduka ku buntu).',
    navStorefront: 'Iduka',
    bag: 'Igikapu',
    heroEyebrow: 'AuraMart Kigali · Parufe, Imibavu, Ingofero & Ibindi',
    heroTitle: 'Signature Scents & Daily Essentials',
    heroSubtitleBefore:
      "Gura parufe z'umwimerere, body mists, imyenda y'imbere, ingofero, bonnet z'imisatsi, imikandara n'imikufi. Ishyura kuri ",
    heroSubtitleAfter: ' (+250 781 555 266) cyangwa utumize kuri WhatsApp.',
    browseCollection: (count) => `Reba Ibicuruzwa (${count})`,
    shopPerfumes: 'Gura Parufe',
    searchPlaceholder: 'Shakisha parufe, ingofero, bonnet...',
    noMatches: 'Nta gicuruzwa kibonetse.',
    resetFilters: 'Subiramo',
    allLabel: 'Byose',
    categoryLabels: {
      Perfumes: 'Parufe',
      'Body Mists': 'Body Mists',
      Undergarments: "Imyenda y'Imbere",
      'Caps & Hats': 'Ingofero',
      'Hair Bonnets': "Bonnet z'Imisatsi",
      'Belts & Jewelry': 'Imikandara & Imitako',
      Essentials: 'Ibya Buri Munsi',
    },
    inStock: 'Birahari',
    outOfStock: 'Byashize',
    priceTbaShort: 'Igiciro TBA',
    priceTbaBadge: 'Igiciro kiri kuri WhatsApp',
    freeDeliveryCard: 'FREE Delivery i Kigali hose',
    paidDeliveryCard: 'Delivery irahari (Umuguzi yishyura transport)',
    selectOption: 'Hitamo Size / Ubwoko',
    addToBag: 'Shyira mu Gikapu',
    bagTitle: 'Igikapu Cyawe',
    bagEmpty: 'Igikapu kirimo ubusa. Kanda Shyira mu Gikapu ku gicuruzwa.',
    totalLabel: 'Igiteranyo',
    deliveryOption: 'Delivery',
    pickupOption: 'Gufata ku iduka (Ubuntu)',
    whereInKigali: 'Agace i Kigali (si itegeko)',
    freeDeliveryBanner: 'FREE Delivery i Kigali hose',
    paidDeliveryBanner: 'Umuguzi yishyura transport bimugezeho',
    pickupBanner: 'Gufata ku iduka kwa AuraMart Kigali (Ubuntu)',
    payHostedNow: (total) => `Ishyura ${total} Ubu`,
    payMomoNow: (total) => `Ishyura ${total} kuri MTN MoMo`,
    payAirtelNow: 'Ishyura kuri Airtel Money',
    orderOnWhatsapp: 'Tumiza kuri WhatsApp',
    copyOrder: 'Koporora Order',
    copied: 'Byakoporowe',
    clearBag: 'Siba Byose',
    removeItem: 'Kura',
    tbaConfirmNote: 'Harimo igicuruzwa kidafite igiciro — emezanya kuri WhatsApp mbere yo kwishyura.',
    paymentHint: (phone) =>
      `Amafaranga ajya kuri ${phone}. Umaze kwishyura, kanda Tumiza kuri WhatsApp tukugezeho vuba.`,
    optionPrefix: 'Ubwoko',
    freeDeliveryTag: 'Free Delivery',
    policyTitle: "Amabwiriza y'Isuku no Gusubiza:",
    policyBody:
      "Kubera impamvu z'isuku, parufe, body mists, n'imyenda y'imbere byafunguwe ntibisubizwa cyangwa ngo bihindurwe.",
    footerMeta:
      "AuraMart Kigali · Parufe, Imibavu, Imyenda y'Imbere, Ingofero & Ibindi · +250 781 555 266",
    footerWhatsapp: 'Tumiza kuri WhatsApp (+250 781 555 266)',
    signIn: 'Injira',
    signOut: 'Sohoka',
    myOrders: 'Order Zanjye',
    manageStore: 'Genzura Iduka',
    ordersEmpty: 'Nta order zirabikwa. Iyo winjiye ukishyura cyangwa ugatumiza kuri WhatsApp, order iboneka hano.',
    ordersSignInPrompt: 'Injira ukoresheje Google kugira ngo ubike ururimi, igikapu, na order zawe mu mutekano.',
    cancelOrder: 'Hagarika Order',
    iHavePaid: 'Nishyuye',
    orderSavedToast: (code) => `Order ${code} yabitswe kuri konti yawe.`,
    orderStatuses: {
      Pending: 'Itegerejwe',
      Confirmed: 'Yemejwe',
      'Out for Delivery': 'Iri mu nzira',
      Delivered: 'Yagejejweho',
      Cancelled: 'Yahagaritswe',
    },
    paymentStatuses: {
      Unpaid: 'Ntirayishyurwa',
      'Awaiting Verification': 'Biri kugenzurwa',
      Paid: 'Yishyuwe',
      'Pay on Delivery': 'Kwishyura igeze',
    },
    backToStore: 'Subira ku Iduka',
    guestCheckoutHint: 'Injira kugira ngo ukurikire order (si itegeko)',
    closeLabel: 'Funga',
    authErrorText: 'Ntibishobotse kwinjira na Google. Ongera ugerageze.',
  },
};
