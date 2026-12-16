import { useState, type FormEvent } from 'react';
import { Check, Copy, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatRwf, SHOP_WHATSAPP } from '../data/seedProducts';
import { CartItem, DeliveryMethod } from '../types';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
}

const KIGALI_AREAS = ['Kimironko', 'Remera', 'Nyamirambo', 'Kicukiro', 'Kibagabaga', 'Nyarugenge'];

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('Delivery');
  const [neighborhood, setNeighborhood] = useState('');
  const [formError, setFormError] = useState('');
  const [lastReceipt, setLastReceipt] = useState<{ message: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const subtotalRwf = items.reduce((sum, item) => sum + item.priceRwf * item.qty, 0);
  const hasFreeDelivery = items.some((item) => item.freeDelivery);

  const deliveryAgreement =
    deliveryMethod === 'Store Pickup'
      ? 'Store Pickup (Free — Pickup at AuraMart Kigali)'
      : hasFreeDelivery
        ? 'FREE Delivery across Kigali (Qualified item in cart)'
        : 'Delivery Available — Buyer pays rider transport fee upon arrival';

  const handleCheckout = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = customerName.trim();
    const trimmedArea = neighborhood.trim();

    if (!trimmedName) {
      setFormError('Please enter your name before placing the order.');
      return;
    }

    if (deliveryMethod === 'Delivery' && !trimmedArea) {
      setFormError('Please enter your Kigali neighborhood or landmark.');
      return;
    }

    const itemLines = items.map((item, idx) => {
      const sizeStr = item.size ? ` (Size: ${item.size})` : '';
      const freeTag = item.freeDelivery ? ' [Free Delivery]' : '';
      return `${idx + 1}. ${item.qty}x ${item.name}${sizeStr} — ${formatRwf(
        item.priceRwf * item.qty
      )}${freeTag}`;
    });

    const lines = [
      'Hello AuraMart! I would like to place an order:',
      '',
      '*Order Items:*',
      ...itemLines,
      '',
      `*Total Product Cost:* ${formatRwf(subtotalRwf)}`,
      `*Delivery & Transport Agreement:* ${deliveryAgreement}`,
      `*Customer Name:* ${trimmedName}`,
      `*Delivery Method:* ${deliveryMethod}`,
      `*Location / Landmark:* ${deliveryMethod === 'Store Pickup' ? 'Store Pickup' : trimmedArea}`,
    ];

    const message = lines.join('\n');
    const url = `https://wa.me/${SHOP_WHATSAPP}?text=${encodeURIComponent(message)}`;
    setLastReceipt({ message, url });
    onClearCart();
  };

  const handleCopyReceipt = async () => {
    if (!lastReceipt) return;
    try {
      await navigator.clipboard.writeText(lastReceipt.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#1E1420]/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl"
        aria-label="Shopping Bag and WhatsApp Checkout"
      >
        <div className="px-5 py-4 border-b border-[#EAE0D2] flex items-center justify-between bg-[#FAF6F0]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#4A1942]" />
            <h2 className="font-display text-xl font-semibold text-[#1E1420]">
              Your AuraMart Bag
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg border border-[#EAE0D2] bg-white text-[#1E1420] hover:bg-[#F5EFE6] flex items-center justify-center cursor-pointer"
            aria-label="Close bag"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {lastReceipt && items.length === 0 ? (
            <div className="p-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] space-y-3">
              <div className="text-sm font-semibold text-[#15803D]">
                WhatsApp Order Receipt Ready (+{SHOP_WHATSAPP})
              </div>
              <pre className="whitespace-pre-wrap text-xs bg-white border border-[#EAE0D2] rounded-lg p-3 text-[#1E1420] font-sans leading-relaxed">
                {lastReceipt.message}
              </pre>
              <div className="flex flex-col gap-2">
                <a
                  href={lastReceipt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1DA851] text-[#072B15] hover:text-white font-bold text-sm flex items-center justify-center transition-colors"
                >
                  Open WhatsApp Order Link
                </a>
                <button
                  type="button"
                  onClick={handleCopyReceipt}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-[#EAE0D2] bg-white text-xs font-semibold text-[#1E1420] flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Receipt Copied' : 'Copy Order Receipt'}
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#6B5A68]">
              Your shopping bag is currently empty. Add perfumes, mists, or essentials to begin.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.key}
                className="border border-[#EAE0D2] rounded-xl p-3 flex flex-col gap-2.5 bg-white"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#1E1420]">{item.name}</div>
                    <div className="text-xs text-[#6B5A68] mt-0.5">
                      {formatRwf(item.priceRwf)}
                      {item.size ? ` · Size: ${item.size}` : ''}
                      {item.freeDelivery ? ' · Free Delivery' : ''}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-[#1E1420] tabular-nums whitespace-nowrap">
                    {formatRwf(item.priceRwf * item.qty)}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center border border-[#EAE0D2] rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.key, -1)}
                      className="w-9 h-9 bg-[#FAF6F0] hover:bg-[#EFE6DA] flex items-center justify-center cursor-pointer"
                      aria-label={`Decrease quantity of ${item.name}`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-9 text-center text-xs font-semibold tabular-nums">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.key, 1)}
                      className="w-9 h-9 bg-[#FAF6F0] hover:bg-[#EFE6DA] flex items-center justify-center cursor-pointer"
                      aria-label={`Increase quantity of ${item.name}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.key)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer py-1 px-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#EAE0D2] bg-[#FAF6F0] px-5 py-4">
            <form onSubmit={handleCheckout} className="space-y-3">
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  hasFreeDelivery
                    ? 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]'
                    : 'bg-[#FEF7E5] text-[#6E4D08] border-[#F0DCAA]'
                }`}
              >
                {hasFreeDelivery
                  ? 'FREE Delivery (Qualified item in cart)'
                  : 'Delivery Available — Buyer pays rider transport fee upon arrival'}
              </div>

              <div className="flex items-center justify-between text-base font-bold text-[#1E1420] tabular-nums">
                <span>Total Product Cost</span>
                <span>{formatRwf(subtotalRwf)}</span>
              </div>

              <div>
                <label htmlFor="checkout-name" className="block text-xs font-semibold mb-1">
                  Customer Name
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Jean Paul Mugisha"
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-white text-sm"
                />
              </div>

              <div>
                <label htmlFor="checkout-method" className="block text-xs font-semibold mb-1">
                  Delivery Method
                </label>
                <select
                  id="checkout-method"
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-white text-sm"
                >
                  <option value="Delivery">Delivery to my location</option>
                  <option value="Store Pickup">Store Pickup (Free)</option>
                </select>
              </div>

              {deliveryMethod === 'Delivery' && (
                <div>
                  <label htmlFor="checkout-area" className="block text-xs font-semibold mb-1">
                    Neighborhood / Landmark
                  </label>
                  <input
                    id="checkout-area"
                    type="text"
                    required
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="e.g., Kimironko, Remera, Nyamirambo, Kicukiro"
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-white text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {KIGALI_AREAS.map((area) => (
                      <button
                        key={area}
                        type="button"
                        onClick={() => setNeighborhood(area)}
                        className="px-2 py-1 rounded-md text-[11px] font-medium bg-white border border-[#EAE0D2] text-[#5E525C] hover:text-[#4A1942] hover:border-[#4A1942] cursor-pointer"
                      >
                        {area}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {formError && (
                <p className="text-xs font-medium text-[#B91C1C]" role="alert">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#25D366] hover:bg-[#1DA851] text-[#072B15] hover:text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Order via WhatsApp
              </button>
            </form>
          </div>
        )}
      </aside>
    </div>
  );
}
