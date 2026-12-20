import { useState, type FormEvent } from 'react';
import { ArrowLeft, Package, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { formatRwf, PRODUCT_CATEGORIES } from '../data/seedProducts';
import {
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductCategory,
  type StoreOrder,
} from '../types';
import { isSafeHttpUrl } from '../services/storeDb';

interface AdminPanelProps {
  products: Product[];
  orders: StoreOrder[];
  ownerEmail: string;
  onBack: () => void;
  onLogout: () => void;
  onAddProduct: (product: Omit<Product, 'id'>) => Promise<void>;
  onUpdateProduct: (product: Product) => Promise<void>;
  onDeleteProduct: (product: Product) => Promise<void>;
  onUpdateOrder: (
    orderId: string,
    patch: { status?: OrderStatus; paymentStatus?: PaymentStatus }
  ) => Promise<void>;
}

const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = [
  'Unpaid',
  'Awaiting Verification',
  'Paid',
  'Pay on Delivery',
];

export function AdminPanel({
  products,
  orders,
  ownerEmail,
  onBack,
  onLogout,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrder,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<'orders' | 'catalog'>('orders');

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Perfumes');
  const [priceRwf, setPriceRwf] = useState('');
  const [description, setDescription] = useState('');
  const [sizesInput, setSizesInput] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [formMsg, setFormMsg] = useState('');

  const [adminSearch, setAdminSearch] = useState('');
  const [showOnlyUnpriced, setShowOnlyUnpriced] = useState(false);
  const [draftPrices, setDraftPrices] = useState<Record<number, string>>({});
  const [savedNoticeId, setSavedNoticeId] = useState<number | null>(null);
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [busyProduct, setBusyProduct] = useState(false);

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    const rawTrimmed = priceRwf.replace(/,/g, '').trim();
    const numericPrice = rawTrimmed === '' ? 0 : Number(rawTrimmed);
    if (!name.trim() || !Number.isFinite(numericPrice) || numericPrice < 0) {
      setFormMsg('Please enter a product name and valid RWF price (or 0 for Price TBA).');
      return;
    }
    if (imageUrl.trim() && !isSafeHttpUrl(imageUrl)) {
      setFormMsg('Please enter a valid https:// image link or leave it blank.');
      return;
    }

    const parsedSizes = sizesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setBusyProduct(true);
    try {
      await onAddProduct({
        name: name.trim(),
        category,
        priceRwf: Math.round(numericPrice),
        description: description.trim(),
        sizes: parsedSizes,
        imageUrl: imageUrl.trim(),
        freeDelivery,
        inStock: true,
      });

      setName('');
      setPriceRwf('');
      setDescription('');
      setSizesInput('');
      setImageUrl('');
      setFreeDelivery(false);
      setFormMsg('Product saved to database and live on AuraMart.');
    } catch {
      setFormMsg('Could not save product. Please try again.');
    } finally {
      setBusyProduct(false);
    }
  };

  const handleSaveInlinePrice = async (product: Product) => {
    const raw = (draftPrices[product.id] ?? '').replace(/,/g, '').trim();
    const parsed = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    await onUpdateProduct({ ...product, priceRwf: Math.round(parsed) });
    setSavedNoticeId(product.id);
    window.setTimeout(() => {
      setSavedNoticeId((curr) => (curr === product.id ? null : curr));
    }, 1500);
  };

  const handleOrderPatch = async (
    orderId: string,
    patch: { status?: OrderStatus; paymentStatus?: PaymentStatus }
  ) => {
    setSavingOrderId(orderId);
    try {
      await onUpdateOrder(orderId, patch);
    } finally {
      setSavingOrderId((curr) => (curr === orderId ? null : curr));
    }
  };

  const unpricedCount = products.filter((p) => p.priceRwf <= 0).length;
  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending').length;
  const visibleProducts = products.filter((p) => {
    if (showOnlyUnpriced && p.priceRwf > 0) return false;
    const q = adminSearch.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  return (
    <section className="my-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--am-free)]">
            <ShieldCheck className="w-4 h-4" />
            <span>Verified Owner · {ownerEmail}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1420]">
            AuraMart Store Management
          </h1>
          <p className="text-sm text-[#5E525C]">
            Manage incoming customer orders, verify Mobile Money payments, and update live prices.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-[#EAE0D2] bg-white text-xs font-semibold text-[#1E1420] hover:bg-[#FAF6F0] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Storefront
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-[#EAE0D2] bg-white text-xs font-semibold text-[#1E1420] hover:bg-[#FAF6F0] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-[var(--am-border)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`min-h-[40px] px-4 py-2 rounded-[10px] text-sm font-semibold border cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'orders'
              ? 'bg-[var(--am-plum)] text-white border-[var(--am-plum)]'
              : 'bg-white text-[var(--am-muted)] border-[var(--am-border)] hover:text-[var(--am-plum)]'
          }`}
        >
          <Package className="w-4 h-4" />
          Incoming Orders ({orders.length})
          {pendingOrdersCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[var(--am-gold)] text-[var(--am-ink)] text-xs font-bold tabular-nums">
              {pendingOrdersCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`min-h-[40px] px-4 py-2 rounded-[10px] text-sm font-semibold border cursor-pointer ${
            activeTab === 'catalog'
              ? 'bg-[var(--am-plum)] text-white border-[var(--am-plum)]'
              : 'bg-white text-[var(--am-muted)] border-[var(--am-border)] hover:text-[var(--am-plum)]'
          }`}
        >
          Catalog &amp; Prices ({products.length})
        </button>
      </div>

      {activeTab === 'orders' ? (
        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#1E1420]">
            Customer Orders ({orders.length})
          </h2>

          {orders.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#5E525C]">
              No saved orders yet. Orders placed by signed-in shoppers appear here automatically.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="border border-[#EAE0D2] rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#1E1420]">
                        {order.orderCode}
                        <span className="ml-2 text-xs font-medium text-[#5E525C]">
                          {new Date(order.createdAtMs).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-xs text-[#5E525C] mt-0.5">
                        {order.deliveryMethod}
                        {order.neighborhood ? ` · ${order.neighborhood}` : ''} ·{' '}
                        {order.paymentChannel} · {order.hasFreeDelivery ? 'Free Delivery' : 'Buyer Pays Transport'}
                      </div>
                    </div>
                    <div className="text-base font-bold text-[#4A1942] tabular-nums">
                      {order.subtotalLabel}
                    </div>
                  </div>

                  <ul className="text-xs text-[#4A3B45] bg-[#FAF6F0] rounded-lg p-3 space-y-1">
                    {order.items.map((item, idx) => (
                      <li key={`${order.id}-item-${idx}`}>
                        {item.qty}x {item.name}
                        {item.size ? ` (${item.size})` : ''} —{' '}
                        {item.priceRwf > 0 ? formatRwf(item.priceRwf * item.qty) : 'Price TBA'}
                      </li>
                    ))}
                  </ul>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="text-xs font-semibold text-[#5E525C] space-y-1">
                      <span>Order Status</span>
                      <select
                        value={order.status}
                        disabled={savingOrderId === order.id}
                        onChange={(e) =>
                          handleOrderPatch(order.id, { status: e.target.value as OrderStatus })
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-white text-xs font-semibold text-[#1E1420]"
                      >
                        {ORDER_STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-semibold text-[#5E525C] space-y-1">
                      <span>Payment Status</span>
                      <select
                        value={order.paymentStatus}
                        disabled={savingOrderId === order.id}
                        onChange={(e) =>
                          handleOrderPatch(order.id, {
                            paymentStatus: e.target.value as PaymentStatus,
                          })
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-white text-xs font-semibold text-[#1E1420]"
                      >
                        {PAYMENT_STATUS_OPTIONS.map((ps) => (
                          <option key={ps} value={ps}>
                            {ps}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5">
            <h2 className="font-display text-xl font-semibold mb-3 text-[#1E1420]">
              Add New Product
            </h2>
            <form onSubmit={handleCreateProduct} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Yara Candy Perfume (100ml)"
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Price (RWF — use 0 for Price TBA)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={priceRwf}
                  onChange={(e) => setPriceRwf(e.target.value)}
                  placeholder="e.g., 15000 (or 0 for TBA)"
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Scent profile, fabric blend, or options..."
                  className="w-full px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Sizes / Variants (Optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={sizesInput}
                  onChange={(e) => setSizesInput(e.target.value)}
                  placeholder="e.g., M, L, XL"
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Product Image URL (Optional https:// link)
                </label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#F0DCAA] bg-[#FEF7E5] text-xs font-semibold text-[#6E4D08] cursor-pointer">
                <input
                  type="checkbox"
                  checked={freeDelivery}
                  onChange={(e) => setFreeDelivery(e.target.checked)}
                  className="w-4 h-4 accent-[#D49B1A]"
                />
                <span>Include Free Kigali Delivery</span>
              </label>

              {formMsg && (
                <p className="text-xs font-medium text-[#15803D]">{formMsg}</p>
              )}

              <button
                type="submit"
                disabled={busyProduct}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D49B1A] hover:bg-[#BA8611] text-[#1E1420] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                Publish Product
              </button>
            </form>
          </div>

          <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-[#1E1420]">
                Catalog Inventory ({visibleProducts.length} / {products.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOnlyUnpriced((prev) => !prev)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    showOnlyUnpriced
                      ? 'bg-[#4A1942] text-white border-[#4A1942]'
                      : 'bg-[#FEF7E5] text-[#6E4D08] border-[#F0DCAA]'
                  }`}
                >
                  Price TBA Only ({unpricedCount})
                </button>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#6B5A68] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={adminSearch}
                    onChange={(e) => setAdminSearch(e.target.value)}
                    placeholder="Filter inventory..."
                    className="min-h-[36px] pl-8 pr-3 py-1 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {visibleProducts.map((p) => {
                const draftVal =
                  draftPrices[p.id] !== undefined
                    ? draftPrices[p.id]
                    : p.priceRwf > 0
                    ? String(p.priceRwf)
                    : '';
                return (
                  <div
                    key={p.id}
                    className="border border-[#EAE0D2] rounded-xl p-3.5 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-[210px] flex-1">
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-lg object-cover border border-[#EAE0D2] shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-[#F5E9D6] border border-[#EAE0D2] flex items-center justify-center text-[11px] font-semibold text-[#6E4D08] shrink-0">
                            Item
                          </div>
                        )}
                        <div>
                          <div className="text-sm font-bold text-[#1E1420]">{p.name}</div>
                          <div className="text-xs text-[#5E525C] tabular-nums">
                            {p.category} · {formatRwf(p.priceRwf)}
                            {p.sizes.length > 0 ? ` · Options: ${p.sizes.join(', ')}` : ''}
                          </div>
                          <div className="text-xs font-semibold mt-0.5">
                            <span className={p.inStock ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                              {p.inStock ? 'In Stock' : 'Out of Stock'}
                            </span>
                            <span className="text-[#5E525C] mx-1.5">·</span>
                            <span className={p.freeDelivery ? 'text-[#15803D]' : 'text-[#5E525C]'}>
                              {p.freeDelivery ? 'Free Delivery' : 'Buyer Pays Transport'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            step={100}
                            value={draftVal}
                            onChange={(e) =>
                              setDraftPrices((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            placeholder="RWF"
                            aria-label={`Price in RWF for ${p.name}`}
                            className="w-24 min-h-[36px] px-2.5 py-1 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveInlinePrice(p)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#D49B1A] hover:bg-[#BA8611] text-[#1E1420] text-xs font-bold cursor-pointer"
                          >
                            {savedNoticeId === p.id ? 'Saved' : 'Set Price'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onUpdateProduct({ ...p, inStock: !p.inStock })}
                          className="min-h-[36px] px-3 py-1 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#FAF6F0] text-xs font-semibold cursor-pointer"
                        >
                          {p.inStock ? 'Mark Out of Stock' : 'Mark In Stock'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateProduct({ ...p, freeDelivery: !p.freeDelivery })}
                          className="min-h-[36px] px-3 py-1 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#FAF6F0] text-xs font-semibold cursor-pointer"
                        >
                          {p.freeDelivery ? 'Disable Free Delivery' : 'Enable Free Delivery'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(p)}
                          className="min-h-[36px] px-3 py-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
