export type ProductCategory = 'Perfumes' | 'Body Mists' | 'Undergarments';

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
