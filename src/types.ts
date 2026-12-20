export type ProductCategory =
  | 'Perfumes'
  | 'Body Mists'
  | 'Undergarments'
  | 'Caps & Hats'
  | 'Hair Bonnets'
  | 'Belts & Jewelry'
  | 'Essentials';

export interface Product {
  id: number;
  name: string;
  category: ProductCategory;
  priceRwf: number;
  description: string;
  sizes: string[];
  imageUrl: string;
  freeDelivery: boolean;
  inStock: boolean;
}

export interface CartItem {
  key: string;
  productId: number;
  name: string;
  category: ProductCategory;
  priceRwf: number;
  qty: number;
  size: string;
  freeDelivery: boolean;
  imageUrl: string;
}

export type DeliveryMethod = 'Delivery' | 'Store Pickup';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus =
  | 'Unpaid'
  | 'Awaiting Verification'
  | 'Paid'
  | 'Pay on Delivery';

export type PaymentChannel =
  | 'WhatsApp'
  | 'MTN MoMo'
  | 'Airtel Money'
  | 'Hosted Link';

export interface OrderItemSnapshot {
  productId: number;
  name: string;
  priceRwf: number;
  qty: number;
  size: string;
  freeDelivery: boolean;
}

export interface StoreOrder {
  id: string;
  orderCode: string;
  ownerId: string;
  items: OrderItemSnapshot[];
  subtotalRwf: number;
  subtotalLabel: string;
  hasTbaItems: boolean;
  hasFreeDelivery: boolean;
  deliveryMethod: DeliveryMethod;
  neighborhood: string;
  lang: 'en' | 'rw';
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentChannel: PaymentChannel;
  createdAtMs: number;
  updatedAtMs: number;
}

