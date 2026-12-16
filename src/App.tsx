import { useEffect, useMemo, useState } from 'react';
import { Search, ShoppingBag } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { ProductCard } from './components/ProductCard';
import { CATEGORIES, HERO_IMAGE_URL, SEED_PRODUCTS } from './data/seedProducts';
import { CartItem, Product } from './types';

const STORAGE_PRODUCTS_KEY = 'auramart_products_v2';
const STORAGE_CART_KEY = 'auramart_cart_v2';

export default function App() {
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PRODUCTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return SEED_PRODUCTS;
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CART_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [activeView, setActiveView] = useState<'store' | 'admin'>('store');
  const [activeCategory, setActiveCategory] = useState<'All' | Product['category']>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRODUCTS_KEY, JSON.stringify(products));
    } catch {
      // ignore quota errors
    }
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore quota errors
    }
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory = activeCategory === 'All' || p.category === activeCategory;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [products, activeCategory, searchQuery]);

  const totalBagCount = cart.reduce((sum, item) => sum + item.qty, 0);

  const handleAddToCart = (product: Product, size: string) => {
    const key = `${product.id}:${size}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...prev,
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
    });
    setIsCartOpen(true);
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleAuthenticate = (password: string) => {
    if (password === 'admin123') {
      setIsAdminAuthenticated(true);
      return true;
    }
    return false;
  };

  const handleAddProduct = (newItem: Omit<Product, 'id'>) => {
    setProducts((prev) => {
      const nextId = prev.reduce((max, p) => Math.max(max, p.id), 0) + 1;
      return [{ id: nextId, ...newItem }, ...prev];
    });
  };

  const handleToggleStock = (id: number) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, inStock: !p.inStock } : p))
    );
  };

  const handleToggleDelivery = (id: number) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, freeDelivery: !p.freeDelivery } : p
      )
    );
  };

  const handleDeleteProduct = (id: number) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setCart((prev) => prev.filter((item) => item.productId !== id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6F0] text-[#1E1420]">
      {/* Honest Delivery & Transport Policy Banner */}
      <div className="bg-gradient-to-r from-[#4A1942] via-[#5E2252] to-[#4A1942] border-b border-[#D49B1A]/40 px-4 py-2.5 text-center text-xs sm:text-sm text-[#FAF6F0] leading-snug">
        Delivery is available across Kigali.{' '}
        <strong className="font-semibold text-[#F8D06B]">
          Selected perfumes include FREE Delivery.
        </strong>{' '}
        For all other items, delivery is available with the transport/moto fee paid directly by the buyer upon arrival (or free store pickup).
      </div>

      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#EAE0D2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => {
              setActiveView('store');
              setActiveCategory('All');
            }}
            className="font-display text-2xl font-bold tracking-tight text-[#4A1942] whitespace-nowrap shrink-0 cursor-pointer"
          >
            AuraMart
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5E525C]">
            <button
              type="button"
              onClick={() => {
                setActiveView('store');
                setActiveCategory('All');
              }}
              className="hover:text-[#4A1942] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('store');
                setActiveCategory('Perfumes');
              }}
              className="hover:text-[#4A1942] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Perfumes
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('store');
                setActiveCategory('Body Mists');
              }}
              className="hover:text-[#4A1942] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Body Mists
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('store');
                setActiveCategory('Undergarments');
              }}
              className="hover:text-[#4A1942] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Undergarments
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`hover:text-[#4A1942] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'admin' ? 'text-[#4A1942] underline underline-offset-4 font-semibold' : ''
              }`}
            >
              Owner Admin
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView(activeView === 'admin' ? 'store' : 'admin')}
              className="md:hidden min-h-[40px] px-3 py-2 rounded-lg border border-[#EAE0D2] text-xs font-semibold text-[#4A1942] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeView === 'admin' ? 'Store' : 'Admin'}
            </button>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#4A1942] hover:bg-[#381132] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Open shopping bag"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Bag</span>
              <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-md bg-[#D49B1A] text-[#1E1420] text-xs font-bold tabular-nums">
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6">
        {activeView === 'admin' ? (
          <AdminPanel
            products={products}
            isAuthenticated={isAdminAuthenticated}
            onAuthenticate={handleAuthenticate}
            onLogout={() => setIsAdminAuthenticated(false)}
            onAddProduct={handleAddProduct}
            onToggleStock={handleToggleStock}
            onToggleDelivery={handleToggleDelivery}
            onDeleteProduct={handleDeleteProduct}
          />
        ) : (
          <>
            {/* Editorial Storefront Hero */}
            <section className="mt-6 bg-gradient-to-br from-white via-[#FFFDF9] to-[#FDF2F5] border border-[#EAE0D2] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-sm">
              <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center gap-4">
                <div className="text-xs font-bold tracking-wider text-[#B87D0B]">
                  AuraMart Kigali · Perfumes, Mists &amp; Essentials
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight text-[#1E1420] text-balance">
                  Signature Scents &amp; Daily Comfort in Rwandan Francs
                </h1>
                <p className="text-sm sm:text-base text-[#5E525C] leading-relaxed max-w-xl">
                  Shop authentic Eau de Parfum, refreshing body mists, and breathable woven plaid boxers. Order directly on WhatsApp (+250 781 555 266) for Kigali delivery or free store pickup.
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <a
                    href="#catalog"
                    className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[#4A1942] hover:bg-[#381132] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Browse Collection
                  </a>
                  <a
                    href="#catalog"
                    onClick={() => setActiveCategory('Perfumes')}
                    className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FEF7E5] hover:bg-[#FCECC5] text-[#6E4D08] border border-[#F0DCAA] text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Free Delivery Perfumes
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6 min-h-[220px] lg:min-h-[340px] bg-[#F5E9D6]">
                <img
                  src={HERO_IMAGE_URL}
                  alt="AuraMart Kigali luxury fragrance shelf display"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
              </div>
            </section>

            {/* Category Filter Tabs & Search */}
            <section
              id="catalog"
              className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                {CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[#4A1942] text-white border-[#4A1942]'
                          : 'bg-white text-[#5E525C] border-[#EAE0D2] hover:text-[#4A1942] hover:border-[#D49B1A]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:max-w-xs">
                <Search className="w-4 h-4 text-[#6B5A68] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search perfumes, mists, boxers..."
                  aria-label="Search boutique products"
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl border border-[#EAE0D2] bg-white text-sm text-[#1E1420] focus:outline-2 focus:outline-[#D49B1A]"
                />
              </div>
            </section>

            {/* Product Grid */}
            {filteredProducts.length > 0 ? (
              <section
                className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
                aria-label="Product catalog"
              >
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </section>
            ) : (
              <div className="mt-6 bg-white border border-[#EAE0D2] rounded-2xl p-10 text-center text-sm text-[#5E525C]">
                No items matched your search.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('All');
                    setSearchQuery('');
                  }}
                  className="font-semibold text-[#4A1942] underline cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer with Hygiene & Return Policy */}
      <footer className="mt-16 bg-white border-t border-[#EAE0D2] py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="p-4 rounded-xl bg-[#FAF6F0] border border-[#EAE0D2] text-xs sm:text-sm text-[#4A3B45]">
            <strong className="font-semibold text-[#1E1420]">Hygiene &amp; Return Policy:</strong>{' '}
            For hygiene reasons, opened perfumes, body mists, and undergarments cannot be returned or exchanged.
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#5E525C]">
            <span>AuraMart Kigali · Perfumes, Body Mists &amp; Men&apos;s Essentials · WhatsApp: +250 781 555 266</span>
            <div className="flex items-center gap-4">
              <a
                href="/auramart-kigali.zip"
                download="auramart-kigali.zip"
                className="hover:text-[#4A1942] underline font-semibold"
              >
                Download Flask Source (.zip)
              </a>
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="hover:text-[#4A1942] underline cursor-pointer"
              >
                Owner Inventory Panel
              </button>
            </div>
          </div>
        </div>
      </footer>

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        onClose={() => setIsCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />
    </div>
  );
}
