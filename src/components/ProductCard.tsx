import { useState } from 'react';
import { Package } from 'lucide-react';
import { formatRwf } from '../data/seedProducts';
import { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onAddToCart: (product: Product, size: string) => void;
}

export function ProductCard({ product, onAddToCart }: ProductCardProps) {
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [sizeError, setSizeError] = useState<string>('');
  const [imageFailed, setImageFailed] = useState<boolean>(false);

  const handleAdd = () => {
    if (!product.inStock) return;
    if (product.sizes.length > 0 && !selectedSize) {
      setSizeError(`Please select a size (${product.sizes.join(', ')}) first.`);
      return;
    }
    setSizeError('');
    onAddToCart(product, selectedSize);
  };

  return (
    <article className="bg-white border border-[#EAE0D2] rounded-2xl overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:border-[#D49B1A]/60">
      <div className="relative w-full aspect-[4/3] bg-gradient-to-br from-[#F8F1E5] to-[#F3E5EA] overflow-hidden flex items-center justify-center">
        {product.imageUrl && !imageFailed ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover block"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-[#8B6212]">
            <Package className="w-8 h-8 stroke-[1.5]" />
            <span className="text-xs font-semibold tracking-wider">{product.category}</span>
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1 gap-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-[#6B5A68]">
          <span className="font-medium text-[#5A234E]">{product.category}</span>
          <span aria-hidden="true">·</span>
          <span className={product.inStock ? 'text-[#15803D] font-semibold' : 'text-[#B91C1C] font-semibold'}>
            {product.inStock ? 'In Stock' : 'Out of Stock'}
          </span>
        </div>

        <h3 className="font-display text-lg font-semibold leading-snug text-[#1E1420]">
          {product.name}
        </h3>

        {product.description && (
          <p className="text-xs leading-relaxed text-[#5E525C] line-clamp-2">
            {product.description}
          </p>
        )}

        <div className="text-lg font-bold text-[#1E1420] tabular-nums pt-0.5">
          {formatRwf(product.priceRwf)}
        </div>

        <div>
          {product.freeDelivery ? (
            <span className="inline-block px-2.5 py-1 rounded-md text-xs font-semibold bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0]">
              Free Delivery
            </span>
          ) : (
            <span className="inline-block px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F6F2EC] text-[#554B52] border border-[#E5DDD0]">
              Delivery Available (Buyer Pays Transport)
            </span>
          )}
        </div>

        {product.sizes.length > 0 && (
          <div className="pt-1">
            <div className="text-xs font-semibold text-[#1E1420] mb-1.5">
              Select Size (Required)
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
                    className={`min-w-[44px] min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#4A1942] text-white border-[#4A1942]'
                        : 'bg-white text-[#1E1420] border-[#E5DDD0] hover:border-[#D49B1A]'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-auto pt-2">
          <button
            type="button"
            disabled={!product.inStock}
            onClick={handleAdd}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#4A1942] text-white hover:bg-[#381132] disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            {product.inStock ? 'Add to Bag' : 'Out of Stock'}
          </button>
          {sizeError && (
            <p className="mt-1.5 text-xs text-[#B91C1C] font-medium" role="alert">
              {sizeError}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
