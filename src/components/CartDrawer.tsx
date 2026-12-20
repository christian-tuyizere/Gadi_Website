import { useState } from 'react';
import {
  Check,
  Copy,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { SHOP_WHATSAPP } from '../data/seedProducts';
import { CartItem, DeliveryMethod, PaymentChannel } from '../types';
import {
  buildAirtelUssdCode,
  buildMomoUssdCode,
  buildQuickWhatsappOrder,
  buildTelUri,
  formatCartTotal,
  formatRwf,
  getCartPricedSum,
  hasFreeDeliveryUpgrade,
  hasTbaItems,
  toLocalRwandaPhone,
} from '../utils/commerce';
import { TRANSLATIONS, type Lang } from '../utils/i18n';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  lang: Lang;
  isSignedIn: boolean;
  defaultArea: string;
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
  onAreaChange?: (area: string) => void;
  onSignIn?: () => void;
  onRecordOrder?: (params: {
    deliveryMethod: DeliveryMethod;
    neighborhood: string;
    paymentChannel: PaymentChannel;
    paymentStatus: 'Unpaid' | 'Awaiting Verification';
  }) => void;
}

const KIGALI_AREAS = ['Kimironko', 'Remera', 'Nyamirambo', 'Kicukiro', 'Kibagabaga', 'Nyarugenge'];
const MOMO_PHONE = toLocalRwandaPhone(SHOP_WHATSAPP);

function getSafePaymentLink(): string {
  const raw = String(import.meta.env.VITE_PAYMENT_LINK_URL ?? '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

const HOSTED_PAYMENT_LINK = getSafePaymentLink();

export function CartDrawer({
  isOpen,
  items,
  lang,
  isSignedIn,
  defaultArea,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onAreaChange,
  onSignIn,
  onRecordOrder,
}: CartDrawerProps) {
  const t = TRANSLATIONS[lang];
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('Delivery');
  const [neighborhood, setNeighborhood] = useState(defaultArea);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const activeNeighborhood = deliveryMethod === 'Delivery' ? (neighborhood || defaultArea) : '';
  const cartTotalLabel = formatCartTotal(items);
  const amountRwf = getCartPricedSum(items);
  const hasTba = hasTbaItems(items);
  const hasFreeDelivery = hasFreeDeliveryUpgrade(items);

  const quickOrder = buildQuickWhatsappOrder({
    items,
    deliveryMethod,
    neighborhood: activeNeighborhood,
    shopWhatsapp: SHOP_WHATSAPP,
    lang,
  });

  const canPayNow = amountRwf > 0 && !hasTba;
  const momoTelUri = canPayNow ? buildTelUri(buildMomoUssdCode(amountRwf, MOMO_PHONE)) : '';
  const airtelTelUri = canPayNow ? buildTelUri(buildAirtelUssdCode(MOMO_PHONE)) : '';

  const deliveryBannerText =
    deliveryMethod === 'Store Pickup'
      ? t.pickupBanner
      : hasFreeDelivery
      ? t.freeDeliveryBanner
      : t.paidDeliveryBanner;

  const handleCopy = async () => {
    if (!quickOrder.message) return;
    try {
      await navigator.clipboard.writeText(quickOrder.message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleAreaSelect = (area: string) => {
    const next = activeNeighborhood === area ? '' : area;
    setNeighborhood(next);
    onAreaChange?.(next);
  };

  const recordClick = (channel: PaymentChannel, status: 'Unpaid' | 'Awaiting Verification') => {
    if (!isSignedIn || !onRecordOrder) return;
    onRecordOrder({
      deliveryMethod,
      neighborhood: activeNeighborhood,
      paymentChannel: channel,
      paymentStatus: status,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#1E1420]/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className="relative z-10 w-full max-w-[440px] bg-[var(--am-surface)] h-full flex flex-col shadow-2xl"
        aria-label={t.bagTitle}
      >
        <div className="px-5 py-4 border-b border-[var(--am-border)] flex items-center justify-between bg-[var(--am-bg)]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[var(--am-plum)]" />
            <h2 className="font-display text-xl font-semibold text-[var(--am-ink)]">
              {t.bagTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg border border-[var(--am-border)] bg-white text-[var(--am-ink)] hover:bg-[#F5EFE6] flex items-center justify-center cursor-pointer"
            aria-label="Close bag"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {items.length === 0 ? (
            <div className="py-16 text-center text-sm text-[var(--am-muted)]">
              {t.bagEmpty}
            </div>
          ) : (
            items.map((item) => {
              const unitText = item.priceRwf > 0 ? formatRwf(item.priceRwf) : t.priceTbaShort;
              const lineText = item.priceRwf > 0 ? formatRwf(item.priceRwf * item.qty) : t.priceTbaShort;
              return (
                <div
                  key={item.key}
                  className="border border-[var(--am-border)] rounded-xl p-3 flex flex-col gap-2.5 bg-white"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[var(--am-ink)]">{item.name}</div>
                      <div className="text-xs text-[var(--am-muted)] mt-0.5">
                        {unitText}
                        {item.size ? ` · ${t.optionPrefix}: ${item.size}` : ''}
                        {item.freeDelivery ? ` · ${t.freeDeliveryTag}` : ''}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-[var(--am-ink)] tabular-nums whitespace-nowrap">
                      {lineText}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center border border-[var(--am-border)] rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.key, -1)}
                        className="w-10 h-10 bg-[var(--am-bg)] hover:bg-[#EFE6DA] flex items-center justify-center cursor-pointer"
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
                        className="w-10 h-10 bg-[var(--am-bg)] hover:bg-[#EFE6DA] flex items-center justify-center cursor-pointer"
                        aria-label={`Increase quantity of ${item.name}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.key)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--am-danger)] hover:underline cursor-pointer py-1.5 px-2 min-h-[36px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t.removeItem}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[var(--am-border)] bg-[var(--am-bg)] px-5 py-4 space-y-3">
            <div
              className={`px-3 py-2.5 rounded-[10px] text-xs font-semibold border ${
                deliveryMethod === 'Store Pickup' || hasFreeDelivery
                  ? 'bg-[var(--am-free-soft)] text-[var(--am-free)] border-[var(--am-free-border)]'
                  : 'bg-[var(--am-gold-soft)] text-[var(--am-gold-ink)] border-[var(--am-gold-border)]'
              }`}
            >
              {deliveryBannerText}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMethod('Delivery')}
                className={`min-h-[40px] px-3 py-2 rounded-[10px] text-xs font-bold border transition-colors cursor-pointer ${
                  deliveryMethod === 'Delivery'
                    ? 'bg-[var(--am-plum)] border-[var(--am-plum)] text-white'
                    : 'bg-white border-[var(--am-border)] text-[var(--am-ink)] hover:border-[var(--am-plum)]'
                }`}
              >
                {t.deliveryOption}
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMethod('Store Pickup')}
                className={`min-h-[40px] px-3 py-2 rounded-[10px] text-xs font-bold border transition-colors cursor-pointer ${
                  deliveryMethod === 'Store Pickup'
                    ? 'bg-[var(--am-plum)] border-[var(--am-plum)] text-white'
                    : 'bg-white border-[var(--am-border)] text-[var(--am-ink)] hover:border-[var(--am-plum)]'
                }`}
              >
                {t.pickupOption}
              </button>
            </div>

            {deliveryMethod === 'Delivery' && (
              <div>
                <div className="text-xs font-semibold text-[var(--am-muted)] mb-1.5">
                  {t.whereInKigali}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {KIGALI_AREAS.map((area) => {
                    const selected = activeNeighborhood === area;
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => handleAreaSelect(area)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--am-plum)] border-[var(--am-plum)] text-white'
                            : 'bg-white border-[var(--am-border)] text-[var(--am-muted)] hover:text-[var(--am-plum)] hover:border-[var(--am-plum)]'
                        }`}
                      >
                        {area}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1 text-base font-bold text-[var(--am-ink)] tabular-nums">
              <span>{t.totalLabel}</span>
              <span className="text-right text-[var(--am-plum)]">{cartTotalLabel}</span>
            </div>

            {hasTba && (
              <p className="text-xs font-medium text-[var(--am-gold-ink)] bg-[var(--am-gold-soft)] border border-[var(--am-gold-border)] rounded-[10px] px-3 py-2">
                {t.tbaConfirmNote}
              </p>
            )}

            <div className="space-y-2">
              {canPayNow && HOSTED_PAYMENT_LINK && (
                <a
                  href={HOSTED_PAYMENT_LINK}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => recordClick('Hosted Link', 'Awaiting Verification')}
                  className="w-full min-h-[46px] px-4 py-3 rounded-[10px] bg-[var(--am-gold)] hover:bg-[var(--am-gold-hover)] text-[var(--am-ink)] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {t.payHostedNow(cartTotalLabel)}
                </a>
              )}

              {canPayNow && !HOSTED_PAYMENT_LINK && (
                <>
                  {momoTelUri && (
                    <a
                      href={momoTelUri}
                      onClick={() => recordClick('MTN MoMo', 'Awaiting Verification')}
                      className="w-full min-h-[46px] px-4 py-3 rounded-[10px] bg-[var(--am-gold)] hover:bg-[var(--am-gold-hover)] text-[var(--am-ink)] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      {t.payMomoNow(cartTotalLabel)}
                    </a>
                  )}
                  {airtelTelUri && (
                    <a
                      href={airtelTelUri}
                      onClick={() => recordClick('Airtel Money', 'Awaiting Verification')}
                      className="w-full min-h-[46px] px-4 py-3 rounded-[10px] bg-[#D92B3A] hover:bg-[#B81F2D] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      {t.payAirtelNow}
                    </a>
                  )}
                </>
              )}

              <a
                href={quickOrder.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordClick('WhatsApp', 'Unpaid')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--am-whatsapp)] hover:bg-[var(--am-whatsapp-hover)] text-[#072B15] hover:text-white font-bold text-sm flex items-center justify-center transition-colors"
              >
                {t.orderOnWhatsapp}
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[38px] px-3 py-1.5 rounded-[10px] border border-[var(--am-border)] bg-white text-xs font-semibold text-[var(--am-ink)] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[var(--am-free)]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? t.copied : t.copyOrder}
                </button>
                <button
                  type="button"
                  onClick={onClearCart}
                  className="min-h-[38px] px-3 py-1.5 rounded-[10px] border border-[var(--am-border)] bg-white text-xs font-semibold text-[var(--am-muted)] hover:text-[var(--am-danger)] cursor-pointer"
                >
                  {t.clearBag}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-center text-[var(--am-muted)] leading-snug">
              {t.paymentHint(MOMO_PHONE)}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
