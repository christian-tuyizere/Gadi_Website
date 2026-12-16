import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { formatRwf } from '../data/seedProducts';
import { Product, ProductCategory } from '../types';

interface AdminPanelProps {
  products: Product[];
  isAuthenticated: boolean;
  onAuthenticate: (password: string) => boolean;
  onLogout: () => void;
  onAddProduct: (product: Omit<Product, 'id'>) => void;
  onToggleStock: (id: number) => void;
  onToggleDelivery: (id: number) => void;
  onDeleteProduct: (id: number) => void;
}

export function AdminPanel({
  products,
  isAuthenticated,
  onAuthenticate,
  onLogout,
  onAddProduct,
  onToggleStock,
  onToggleDelivery,
  onDeleteProduct,
}: AdminPanelProps) {
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Perfumes');
  const [priceRwf, setPriceRwf] = useState('');
  const [description, setDescription] = useState('');
  const [sizesInput, setSizesInput] = useState('');
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [formMsg, setFormMsg] = useState('');

  const handleLogin = (e: FormEvent) => {
    e.preventDefault();
    if (!onAuthenticate(password)) {
      setAuthError('Incorrect password. Default preview password is admin123.');
    } else {
      setAuthError('');
      setPassword('');
    }
  };

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateProduct = (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(priceRwf.replace(/,/g, '').trim());
    if (!name.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFormMsg('Please enter a valid product name and positive RWF price.');
      return;
    }

    const parsedSizes = sizesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onAddProduct({
      name: name.trim(),
      category,
      priceRwf: Math.round(numericPrice),
      description: description.trim(),
      sizes: parsedSizes,
      imageUrl: imagePreviewUrl,
      freeDelivery,
      inStock: true,
    });

    setName('');
    setPriceRwf('');
    setDescription('');
    setSizesInput('');
    setFreeDelivery(false);
    setImagePreviewUrl('');
    setFormMsg('Product published to AuraMart.');
  };

  if (!isAuthenticated) {
    return (
      <section className="max-w-md mx-auto my-12 bg-white border border-[#EAE0D2] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-2">
          <Lock className="w-5 h-5 text-[#D49B1A]" />
          <h1 className="font-display text-2xl font-semibold text-[#1E1420]">
            AuraMart Owner Sign In
          </h1>
        </div>
        <p className="text-sm text-[#5E525C] mb-5">
          Sign in with your boutique owner password to manage products, stock, and free delivery flags.
        </p>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold mb-1">
              Admin Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter owner password (default: admin123)"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
            />
          </div>

          {authError && (
            <p className="text-xs font-medium text-[#B91C1C]" role="alert">
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#4A1942] hover:bg-[#381132] text-white text-sm font-semibold cursor-pointer"
          >
            Sign In to Dashboard
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="my-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1E1420]">
            AuraMart Owner Dashboard
          </h1>
          <p className="text-sm text-[#5E525C]">
            Add new products, toggle stock, or update delivery eligibility in one tap.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="min-h-[40px] px-4 py-2 rounded-lg border border-[#EAE0D2] bg-white text-xs font-semibold text-[#1E1420] hover:bg-[#FAF6F0] cursor-pointer"
        >
          Sign Out
        </button>
      </div>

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
                <option value="Perfumes">Perfumes</option>
                <option value="Body Mists">Body Mists</option>
                <option value="Undergarments">Undergarments</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Price (RWF)</label>
              <input
                type="number"
                required
                min={100}
                step={100}
                value={priceRwf}
                onChange={(e) => setPriceRwf(e.target.value)}
                placeholder="e.g., 15000"
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Description / Scent Notes</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scent profile or cotton blend notes..."
                className="w-full px-3 py-2 rounded-lg border border-[#EAE0D2] bg-[#FAF6F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Available Sizes (Optional, comma-separated)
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
              <label className="block text-xs font-semibold mb-1">Product Image Upload</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFile}
                className="w-full text-xs text-[#5E525C] file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#F5E9D6] file:text-[#4A1942] cursor-pointer"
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
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D49B1A] hover:bg-[#BA8611] text-[#1E1420] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Publish Product
            </button>
          </form>
        </div>

        <div className="bg-white border border-[#EAE0D2] rounded-2xl p-5">
          <h2 className="font-display text-xl font-semibold mb-3 text-[#1E1420]">
            Catalog Inventory ({products.length})
          </h2>
          <div className="space-y-3">
            {products.map((p) => (
              <div
                key={p.id}
                className="border border-[#EAE0D2] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-[210px] flex-1">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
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
                      {p.sizes.length > 0 ? ` · Sizes: ${p.sizes.join(', ')}` : ''}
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
                  <button
                    type="button"
                    onClick={() => onToggleStock(p.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#FAF6F0] text-xs font-semibold cursor-pointer"
                  >
                    {p.inStock ? 'Mark Out of Stock' : 'Mark In Stock'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDelivery(p.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#EAE0D2] bg-white hover:bg-[#FAF6F0] text-xs font-semibold cursor-pointer"
                  >
                    {p.freeDelivery ? 'Disable Free Delivery' : 'Enable Free Delivery'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProduct(p.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
