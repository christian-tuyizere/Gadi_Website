import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Search,
  ShoppingBag,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { LanguageGateModal } from './components/LanguageGateModal';
import { ProductCard } from './components/ProductCard';
import { CATEGORIES, HERO_IMAGE_URL, SEED_PRODUCTS } from './data/seedProducts';
import { auth, googleProvider, isVerifiedOwnerEmail, testConnection } from './firebase';
import {
  adminSaveProductOverride,
  adminUpdateOrder,
  checkAdminDoc,
  clearCartInFirestore,
  createOrderInFirestore,
  deleteCartItemFromFirestore,
  loadCartFromFirestore,
  loadUserPreferences,
  mergeProductsWithOverrides,
  saveCartItemToFirestore,
  subscribeAllOrders,
  subscribeProductOverrides,
  upsertUserPreferences,
  type ProductOverrideRecord,
} from './services/storeDb';
import {
  type CartItem,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentChannel,
  type PaymentStatus,
  type Product,
  type StoreOrder,
} from './types';
import {
  addItemToCart,
  formatCartTotal,
  getCartPricedSum,
  hasFreeDeliveryUpgrade,
  hasTbaItems,
  updateCartItemQty,
} from './utils/commerce';
import { TRANSLATIONS, type Lang } from './utils/i18n';

const STORAGE_CART_KEY = 'auramart_cart_v3';
const STORAGE_LANG_KEY = 'auramart_lang_v1';
const STORAGE_LANG_CHOSEN_KEY = 'auramart_lang_chosen_v1';

export default function App() {
  const [overrides, setOverrides] = useState<ProductOverrideRecord[]>([]);
  const products = useMemo(
    () => mergeProductsWithOverrides(SEED_PRODUCTS, overrides),
    [overrides]
  );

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

  const [activeCategory, setActiveCategory] = useState<'All' | Product['category']>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'store' | 'admin'>('store');

  const [langChosen, setLangChosen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_LANG_CHOSEN_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY);
      if (saved === 'rw' || saved === 'en') return saved;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const [savedArea, setSavedArea] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [allOrders, setAllOrders] = useState<StoreOrder[]>([]);

  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;

  const t = TRANSLATIONS[lang];

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === message ? '' : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const unsub = subscribeProductOverrides(
      (list) => setOverrides(list),
      () => {
        // Keep bundled catalog silently if offline
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore quota errors
    }
  }, [cart]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);

      if (!user) {
        setIsAdmin(false);
        setAllOrders([]);
        setViewMode('store');
        setAuthReady(true);
        return;
      }

      const verifiedEmailAdmin = isVerifiedOwnerEmail(user);
      const hasDocAdmin = verifiedEmailAdmin ? true : await checkAdminDoc(user.uid);
      setIsAdmin(verifiedEmailAdmin || hasDocAdmin);

      try {
        const prefs = await loadUserPreferences(user.uid);
        if (prefs) {
          setLang(prefs.lang);
          setSavedArea(prefs.savedArea);
          try {
            localStorage.setItem(STORAGE_LANG_KEY, prefs.lang);
            localStorage.setItem(STORAGE_LANG_CHOSEN_KEY, '1');
          } catch {
            // ignore storage errors
          }
          setLangChosen(true);
        }
      } catch {
        // Non-blocking: local preferences still apply
      }

      try {
        const cloudCart = await loadCartFromFirestore(user.uid, productsRef.current);
        if (cloudCart.length > 0) {
          setCart(cloudCart);
        }
      } catch {
        // Non-blocking: local bag still works
      }

      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!currentUser || !isAdmin) {
      setAllOrders([]);
      return;
    }
    const unsub = subscribeAllOrders(setAllOrders);
    return () => unsub();
  }, [currentUser, isAdmin]);

  const [adminHashRequested, setAdminHashRequested] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.hash === '#admin'
  );

  useEffect(() => {
    const syncHashView = () => {
      const wantsAdmin = window.location.hash === '#admin';
      setAdminHashRequested(wantsAdmin);
      if (wantsAdmin && isAdmin) {
        setViewMode('admin');
      } else if (!wantsAdmin) {
        setViewMode('store');
      }
    };
    syncHashView();
    window.addEventListener('hashchange', syncHashView);
    return () => window.removeEventListener('hashchange', syncHashView);
  }, [isAdmin]);

  const persistPreferences = useCallback(
    (nextLang: Lang, nextArea: string) => {
      if (!currentUser || !currentUser.emailVerified) return;
      void upsertUserPreferences({
        uid: currentUser.uid,
        displayName: currentUser.displayName ?? '',
        lang: nextLang,
        savedArea: nextArea,
      }).catch(() => {
        // Keep UI responsive even if offline
      });
    },
    [currentUser]
  );

  const handleSelectLanguage = (nextLang: Lang) => {
    setLang(nextLang);
    setLangChosen(true);
    try {
      localStorage.setItem(STORAGE_LANG_KEY, nextLang);
      localStorage.setItem(STORAGE_LANG_CHOSEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
    persistPreferences(nextLang, savedArea);
  };

  const handleSignIn = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user.emailVerified) {
        void upsertUserPreferences({
          uid: result.user.uid,
          displayName: result.user.displayName ?? '',
          lang,
          savedArea,
        }).catch(() => {});
      }
    } catch {
      showToast(t.authErrorText);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setViewMode('store');
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: products.length };
    for (const p of products) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [products]);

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
    const nextCart = addItemToCart(cart, product, size);
    setCart(nextCart);
    setIsCartOpen(true);
    if (currentUser?.emailVerified) {
      const added = nextCart.find((i) => i.productId === product.id && i.size === size);
      if (added) {
        void saveCartItemToFirestore(currentUser.uid, added).catch(() => {});
      }
    }
  };

  const handleUpdateQty = (key: string, delta: number) => {
    const existing = cart.find((i) => i.key === key);
    const nextCart = updateCartItemQty(cart, key, delta);
    setCart(nextCart);
    if (currentUser?.emailVerified && existing) {
      const updated = nextCart.find((i) => i.key === key);
      if (updated) {
        void saveCartItemToFirestore(currentUser.uid, updated).catch(() => {});
      } else {
        void deleteCartItemFromFirestore(currentUser.uid, existing.productId, existing.size).catch(
          () => {}
        );
      }
    }
  };

  const handleRemoveItem = (key: string) => {
    const existing = cart.find((i) => i.key === key);
    setCart((prev) => prev.filter((item) => item.key !== key));
    if (currentUser?.emailVerified && existing) {
      void deleteCartItemFromFirestore(currentUser.uid, existing.productId, existing.size).catch(
        () => {}
      );
    }
  };

  const handleClearCart = () => {
    setCart([]);
    if (currentUser?.emailVerified) {
      void clearCartInFirestore(currentUser.uid).catch(() => {});
    }
  };

  const handleAreaChange = (area: string) => {
    setSavedArea(area);
    persistPreferences(lang, area);
  };

  const handleRecordOrder = async (params: {
    deliveryMethod: DeliveryMethod;
    neighborhood: string;
    paymentChannel: PaymentChannel;
    paymentStatus: 'Unpaid' | 'Awaiting Verification';
  }) => {
    if (!currentUser?.emailVerified || cart.length === 0) return;
    try {
      const created = await createOrderInFirestore({
        ownerId: currentUser.uid,
        items: cart,
        subtotalRwf: getCartPricedSum(cart),
        subtotalLabel: formatCartTotal(cart),
        hasTbaItems: hasTbaItems(cart),
        hasFreeDelivery: hasFreeDeliveryUpgrade(cart),
        deliveryMethod: params.deliveryMethod,
        neighborhood: params.neighborhood,
        lang,
        paymentChannel: params.paymentChannel,
        paymentStatus: params.paymentStatus,
      });
      showToast(t.orderSavedToast(created.orderCode));
    } catch {
      // Order link still opened smoothly; surface error silently to console
    }
  };

  const handleAdminAddProduct = async (productInput: Omit<Product, 'id'>) => {
    if (!currentUser || !isAdmin) return;
    const maxId = products.reduce((max, p) => Math.max(max, p.id), 0);
    const nextProduct: Product = { ...productInput, id: maxId + 1 };
    await adminSaveProductOverride({ uid: currentUser.uid, product: nextProduct });
  };

  const handleAdminUpdateProduct = async (product: Product) => {
    if (!currentUser || !isAdmin) return;
    await adminSaveProductOverride({ uid: currentUser.uid, product });
  };

  const handleAdminDeleteProduct = async (product: Product) => {
    if (!currentUser || !isAdmin) return;
    await adminSaveProductOverride({ uid: currentUser.uid, product, deleted: true });
  };

  const handleAdminUpdateOrder = async (
    orderId: string,
    patch: { status?: OrderStatus; paymentStatus?: PaymentStatus }
  ) => {
    if (!currentUser || !isAdmin) return;
    await adminUpdateOrder(orderId, patch);
  };

  const navItems: Array<{ label: string; category: 'All' | Product['category'] }> = [
    { label: t.navStorefront, category: 'All' },
    { label: t.categoryLabels.Perfumes, category: 'Perfumes' },
    { label: t.categoryLabels['Body Mists'], category: 'Body Mists' },
    { label: t.categoryLabels.Undergarments, category: 'Undergarments' },
    { label: t.categoryLabels['Caps & Hats'], category: 'Caps & Hats' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--am-bg)] text-[var(--am-ink)]">
      {/* First-visit Language Chooser Gate (shown before browsing) */}
      <LanguageGateModal isOpen={authReady && !langChosen} onSelect={handleSelectLanguage} />

      {/* Honest Delivery & Transport Policy Banner */}
      <div className="bg-gradient-to-r from-[#4A1942] via-[#5E2252] to-[#4A1942] border-b border-[var(--am-gold)]/35 px-4 py-2 text-center text-xs sm:text-[13px] text-[#FAF6F0] leading-snug">
        {t.bannerLead}
        <strong className="font-semibold text-[#F8D06B]">{t.bannerBold}</strong>
        {t.bannerTail}
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[var(--am-border)]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => {
              setViewMode('store');
              setActiveCategory('All');
            }}
            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--am-plum)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            AuraMart
          </button>

          <nav
            className="hidden lg:flex items-center gap-5 text-sm font-medium text-[var(--am-muted)]"
            aria-label="Primary Navigation"
          >
            {navItems.map((item) => {
              const isActive = viewMode === 'store' && activeCategory === item.category;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setViewMode('store');
                    setActiveCategory(item.category);
                  }}
                  className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[var(--am-plum)] hover:underline underline-offset-4 ${
                    isActive ? 'text-[var(--am-plum)] underline font-semibold' : ''
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              className="inline-flex rounded-[10px] border border-[var(--am-border)] bg-white p-0.5 text-xs font-bold"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => handleSelectLanguage('en')}
                className={`px-2 py-1.5 rounded-[8px] cursor-pointer transition-colors ${
                  lang === 'en'
                    ? 'bg-[var(--am-plum)] text-white'
                    : 'text-[var(--am-muted)] hover:text-[var(--am-plum)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => handleSelectLanguage('rw')}
                className={`px-2 py-1.5 rounded-[8px] cursor-pointer transition-colors ${
                  lang === 'rw'
                    ? 'bg-[var(--am-plum)] text-white'
                    : 'text-[var(--am-muted)] hover:text-[var(--am-plum)]'
                }`}
              >
                RW
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-2 min-h-[44px] px-3 sm:px-4 py-2 rounded-[10px] bg-[var(--am-plum)] hover:bg-[var(--am-plum-hover)] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Open shopping bag"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">{t.bag}</span>
              <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-md bg-[var(--am-gold)] text-[var(--am-ink)] text-xs font-bold tabular-nums">
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {toastMsg && (
        <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div
            role="status"
            className="rounded-xl border border-[var(--am-gold-border)] bg-[var(--am-gold-soft)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--am-gold-ink)]"
          >
            {toastMsg}
          </div>
        </div>
      )}

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6">
        {(viewMode === 'admin' || adminHashRequested) && isAdmin && currentUser ? (
          <AdminPanel
            products={products}
            orders={allOrders}
            ownerEmail={currentUser.email ?? ''}
            onBack={() => {
              setViewMode('store');
              setAdminHashRequested(false);
              if (window.location.hash === '#admin') {
                window.history.replaceState(null, '', window.location.pathname);
              }
            }}
            onLogout={handleSignOut}
            onAddProduct={handleAdminAddProduct}
            onUpdateProduct={handleAdminUpdateProduct}
            onDeleteProduct={handleAdminDeleteProduct}
            onUpdateOrder={handleAdminUpdateOrder}
          />
        ) : adminHashRequested ? (
          <section className="max-w-md mx-auto my-16 bg-white border border-[var(--am-border)] rounded-2xl p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-display text-2xl font-semibold text-[var(--am-ink)]">
              Store Owner Access
            </h1>
            <p className="text-sm text-[var(--am-muted)]">
              Sign in with the verified AuraMart owner Google account to manage orders and prices.
            </p>
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--am-plum)] hover:bg-[var(--am-plum-hover)] text-white text-sm font-semibold cursor-pointer"
            >
              Owner Google Sign-In
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminHashRequested(false);
                window.history.replaceState(null, '', window.location.pathname);
              }}
              className="text-xs font-semibold text-[var(--am-muted)] hover:text-[var(--am-plum)] underline cursor-pointer"
            >
              {t.backToStore}
            </button>
          </section>
        ) : (
          <>
            {/* Editorial Storefront Hero */}
            <section className="mt-6 bg-gradient-to-br from-white via-[#FFFDF9] to-[#FDF2F5] border border-[var(--am-border)] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center gap-4">
                <div className="text-xs font-semibold text-[var(--am-gold-ink)]">
                  {t.heroEyebrow}
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight text-[var(--am-ink)] text-balance">
                  {t.heroTitle}
                </h1>
                <p className="text-sm sm:text-base text-[var(--am-muted)] leading-relaxed max-w-xl">
                  {t.heroSubtitleBefore}
                  <strong>MTN MoMo</strong> {lang === 'rw' ? 'cyangwa' : 'or'}{' '}
                  <strong>Airtel Money</strong>
                  {t.heroSubtitleAfter}
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <a
                    href="#catalog"
                    className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-[10px] bg-[var(--am-plum)] hover:bg-[var(--am-plum-hover)] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    {t.browseCollection(products.length)}
                  </a>
                  <a
                    href="#catalog"
                    onClick={() => setActiveCategory('Perfumes')}
                    className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[var(--am-gold-soft)] hover:bg-[#FCECC5] text-[var(--am-gold-ink)] border border-[var(--am-gold-border)] text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    {t.shopPerfumes}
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
              className="mt-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:pb-0 lg:flex-wrap">
                {CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat;
                  const count = categoryCounts[cat] ?? 0;
                  const label = cat === 'All' ? t.allLabel : t.categoryLabels[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[var(--am-plum)] text-white border-[var(--am-plum)]'
                          : 'bg-white text-[var(--am-muted)] border-[var(--am-border)] hover:text-[var(--am-plum)] hover:border-[var(--am-gold)]'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full lg:max-w-[300px]">
                <Search className="w-4 h-4 text-[var(--am-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label="Search boutique products"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-[10px] border border-[var(--am-border)] bg-white text-sm text-[var(--am-ink)]"
                />
              </div>
            </section>

            {/* Product Grid */}
            {filteredProducts.length > 0 ? (
              <section
                className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-stretch"
                aria-label="Product catalog"
              >
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    lang={lang}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </section>
            ) : (
              <div className="mt-6 bg-white border border-[var(--am-border)] rounded-2xl p-10 text-center text-sm text-[var(--am-muted)]">
                {t.noMatches}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('All');
                    setSearchQuery('');
                  }}
                  className="font-semibold text-[var(--am-plum)] underline cursor-pointer"
                >
                  {t.resetFilters}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer with Hygiene & Return Policy */}
      <footer className="mt-16 bg-white border-t border-[var(--am-border)] py-8 px-4 sm:px-6">
        <div className="max-w-[1200px] mx-auto space-y-4">
          <div className="p-4 rounded-[10px] bg-[var(--am-bg)] border border-[var(--am-border)] text-xs sm:text-sm text-[#4A3B45]">
            <strong className="font-semibold text-[var(--am-ink)]">{t.policyTitle}</strong>{' '}
            {t.policyBody}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--am-muted)]">
            <span>{t.footerMeta}</span>
            <a
              href="https://wa.me/250781555266"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--am-plum)] underline font-semibold"
            >
              {t.footerWhatsapp}
            </a>
          </div>
        </div>
      </footer>

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        lang={lang}
        isSignedIn={Boolean(currentUser?.emailVerified)}
        defaultArea={savedArea}
        onClose={() => setIsCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onAreaChange={handleAreaChange}
        onRecordOrder={handleRecordOrder}
      />
    </div>
  );
}
