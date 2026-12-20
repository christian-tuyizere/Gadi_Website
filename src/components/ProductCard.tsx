import { useState } from 'react';
import { Package } from 'lucide-react';
import { Product } from '../types';
import { formatRwf, validateProductSelection } from '../utils/commerce';
import { TRANSLATIONS, type Lang } from '../utils/i18n';

interface ProductCardProps {
  product: Product;
  lang: Lang;
  onAddToCart: (product: Product, size: string) => void;
}

export function ProductCard({ product, lang, onAddToCart }: ProductCardProps) {
  const t = TRANSLATIONS[lang];
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [sizeError, setSizeError] = useState<string>('');
  const [imageFailed, setImageFailed] = useState<boolean>(false);

  const isPricePending = product.priceRwf <= 0;

  const handleAdd = () => {
    const check = validateProductSelection(product, selectedSize);
    if (!check.valid) {
      setSizeError(check.error);
      return;
    }
    setSizeError('');
    onAddToCart(product, selectedSize);
  };

  return (
    <article className="bg-[var(--am-surface)] border border-[var(--am-border)] rounded-2xl overflow-hidden flex flex-col transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:shadow-md hover:border-[var(--am-gold)]/60">
      <div className="relative w-full aspect-[4/3] bg-gradient-to-br from-[#F8F1E5] to-[#F3E5EA] overflow-hidden flex items-center justify-center">
        {product.imageUrl && !imageFailed ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover block"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-[var(--am-gold-ink)]">
            <Package className="w-8 h-8 stroke-[1.5]" />
            <span className="text-xs font-semibold tracking-wide">{t.categoryLabels[product.category]}</span>
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1 gap-2">
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--am-muted)]">
          <span className="font-semibold text-[var(--am-plum)] truncate">
            {t.categoryLabels[product.category]}
          </span>
          <span
            className={`whitespace-nowrap shrink-0 font-semibold ${
              product.inStock ? 'text-[var(--am-free)]' : 'text-[var(--am-danger)]'
            }`}
          >
            {product.inStock ? t.inStock : t.outOfStock}
          </span>
        </div>

        <h3 className="font-display text-[17px] font-semibold leading-snug text-[var(--am-ink)]">
          {product.name}
        </h3>

        {product.description && (
          <p className="text-xs leading-relaxed text-[var(--am-muted)] line-clamp-2">
            {product.description}
          </p>
        )}

        <div className="pt-1 flex flex-col gap-0.5">
          {isPricePending ? (
            <div className="text-sm font-bold text-[var(--am-gold-ink)]">
              {t.priceTbaBadge}
            </div>
          ) : (
            <div className="text-[17px] font-bold text-[var(--am-ink)] tabular-nums">
              {formatRwf(product.priceRwf)}
            </div>
          )}

          <div
            className={`text-xs font-medium ${
              product.freeDelivery ? 'text-[var(--am-free)]' : 'text-[var(--am-muted)]'
            }`}
          >
            {product.freeDelivery ? t.freeDeliveryCard : t.paidDeliveryCard}
          </div>
        </div>

        {product.sizes.length > 0 && (
          <div className="pt-1.5">
            <div className="text-xs font-semibold text-[var(--am-ink)] mb-1.5">
              {t.selectOption}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {product.sizes.map((sz) => {
                const isSelected = selectedSize === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setSelectedSize(sz);
                      setSizeError('');
                    }}
                    className={`min-w-[44px] min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[var(--am-plum)] text-white border-[var(--am-plum)]'
                        : 'bg-white text-[var(--am-ink)] border-[var(--am-border-strong)] hover:border-[var(--am-gold)]'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-auto pt-2.5">
          <button
            type="button"
            disabled={!product.inStock}
            onClick={handleAdd}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-[10px] text-sm font-semibold bg-[var(--am-plum)] text-white hover:bg-[var(--am-plum-hover)] disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {product.inStock ? t.addToBag : t.outOfStock}
          </button>
          {sizeError && (
            <p className="mt-1.5 text-xs text-[var(--am-danger)] font-medium" role="alert">
              {sizeError}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
