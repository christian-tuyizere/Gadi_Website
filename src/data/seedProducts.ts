import { Product } from '../types';

export const HERO_IMAGE_URL = '/src/assets/images/auramart_hero_display_1797434638104.jpg';

export const SHOP_WHATSAPP = '250781555266';

export const CATEGORIES: Array<'All' | Product['category']> = [
  'All',
  'Perfumes',
  'Body Mists',
  'Undergarments',
];

export const SEED_PRODUCTS: Product[] = [
  {
    id: 1,
    name: 'Kiss Me Eau de Parfum (100ml)',
    category: 'Perfumes',
    priceRwf: 15000,
    description:
      'Signature glossy golden-yellow bottle with sweet floral, fruity nectar, and warm vanilla musk notes.',
    sizes: [],
    imageUrl: '/src/assets/images/auramart_kiss_me_parfum_1797434636097.jpg',
    freeDelivery: true,
    inStock: true,
  },
  {
    id: 2,
    name: 'Elixir Luxury Perfume (100ml)',
    category: 'Perfumes',
    priceRwf: 22000,
    description:
      'Deep sapphire and gold Eau de Parfum with rich amber, spiced woods, and long-lasting projection.',
    sizes: [],
    imageUrl: '/src/assets/images/auramart_elixir_perfume_1797434637731.jpg',
    freeDelivery: true,
    inStock: true,
  },
  {
    id: 3,
    name: 'Velvet Body Mist (250ml)',
    category: 'Body Mists',
    priceRwf: 8000,
    description:
      'Refreshing lush petals and praline cashmere body mist in a 250ml spray bottle for everyday wear.',
    sizes: [],
    imageUrl: '/src/assets/images/auramart_velvet_mist_1797434636584.jpg',
    freeDelivery: false,
    inStock: true,
  },
  {
    id: 4,
    name: "Men's Plaid Cotton Boxers (3-Pack)",
    category: 'Undergarments',
    priceRwf: 10000,
    description:
      'Breathable 100% woven cotton checkered plaid boxer shorts with soft elastic waistband (3-pack assortment).',
    sizes: ['M', 'L', 'XL'],
    imageUrl: '/src/assets/images/auramart_plaid_boxers_1797434637947.jpg',
    freeDelivery: false,
    inStock: true,
  },
];

export function formatRwf(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} RWF`;
}
