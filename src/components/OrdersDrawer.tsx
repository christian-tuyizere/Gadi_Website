import { CheckCircle2, Package, X } from 'lucide-react';
import type { StoreOrder } from '../types';
import { TRANSLATIONS, type Lang } from '../utils/i18n';

interface OrdersDrawerProps {
  isOpen: boolean;
  lang: Lang;
  isSignedIn: boolean;
  orders: StoreOrder[];
  onClose: () => void;
  onSignIn: () => void;
  onCancelOrder: (orderId: string) => void;
  onMarkPaid: (orderId: string, channel: StoreOrder['paymentChannel']) => void;
}

export function OrdersDrawer({
  isOpen,
  lang,
  isSignedIn,
  orders,
  onClose,
  onSignIn,
  onCancelOrder,
  onMarkPaid,
}: OrdersDrawerProps) {
  if (!isOpen) return null;
  const t = TRANSLATIONS[lang];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#1E1420]/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className="relative z-10 w-full max-w-[440px] bg-[var(--am-surface)] h-full flex flex-col shadow-2xl"
        aria-label={t.myOrders}
      >
        <div className="px-5 py-4 border-b border-[var(--am-border)] flex items-center justify-between bg-[var(--am-bg)]">
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-[var(--am-plum)]" />
            <h2 className="font-display text-xl font-semibold text-[var(--am-ink)]">
              {t.myOrders}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg border border-[var(--am-border)] bg-white text-[var(--am-ink)] hover:bg-[#F5EFE6] flex items-center justify-center cursor-pointer"
            aria-label={t.closeLabel}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {!isSignedIn ? (
            <div className="py-12 text-center space-y-4">
              <p className="text-sm text-[var(--am-muted)] leading-relaxed">
                {t.ordersSignInPrompt}
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[44px] px-6 py-2.5 rounded-[10px] bg-[var(--am-plum)] hover:bg-[var(--am-plum-hover)] text-white text-sm font-semibold cursor-pointer"
              >
                {t.signIn}
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--am-muted)] leading-relaxed">
              {t.ordersEmpty}
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="border border-[var(--am-border)] rounded-xl p-4 bg-white space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[var(--am-ink)]">
                      {order.orderCode}
                    </div>
                    <div className="text-xs text-[var(--am-muted)]">
                      {new Date(order.createdAtMs).toLocaleDateString()} · {order.deliveryMethod}
                      {order.neighborhood ? ` (${order.neighborhood})` : ''}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-[var(--am-plum)] tabular-nums">
                    {order.subtotalLabel}
                  </div>
                </div>

                <ul className="text-xs text-[#4A3B45] space-y-1 border-t border-[var(--am-border)] pt-2">
                  {order.items.map((item, idx) => (
                    <li key={`${order.id}-${idx}`} className="flex justify-between gap-2">
                      <span className="truncate">
                        {item.qty}x {item.name}
                        {item.size ? ` (${item.size})` : ''}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-semibold">
                  <span className="text-[var(--am-plum)]">
                    {t.orderStatuses[order.status] ?? order.status}
                  </span>
                  <span
                    className={
                      order.paymentStatus === 'Paid'
                        ? 'text-[var(--am-free)]'
                        : order.paymentStatus === 'Awaiting Verification'
                        ? 'text-[var(--am-gold-ink)]'
                        : 'text-[var(--am-muted)]'
                    }
                  >
                    {t.paymentStatuses[order.paymentStatus] ?? order.paymentStatus} ·{' '}
                    {order.paymentChannel}
                  </span>
                </div>

                {order.status === 'Pending' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {order.paymentStatus === 'Unpaid' && (
                      <button
                        type="button"
                        onClick={() => onMarkPaid(order.id, order.paymentChannel)}
                        className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--am-gold-soft)] border border-[var(--am-gold-border)] text-[var(--am-gold-ink)] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.iHavePaid}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onCancelOrder(order.id)}
                      className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
                    >
                      {t.cancelOrder}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
