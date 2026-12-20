import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CartItem,
  DeliveryMethod,
  OrderItemSnapshot,
  OrderStatus,
  PaymentChannel,
  PaymentStatus,
  Product,
  ProductCategory,
  StoreOrder,
} from '../types';
import type { Lang } from '../utils/i18n';

export interface UserPreferences {
  lang: Lang;
  savedArea: string;
}

export interface ProductOverrideRecord {
  productId: number;
  name: string;
  category: ProductCategory;
  priceRwf: number;
  description: string;
  sizes: string[];
  imageUrl: string;
  freeDelivery: boolean;
  inStock: boolean;
  deleted: boolean;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function generateOrderCode(): string {
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `AM-${ts}-${random}`;
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function loadUserPreferences(uid: string): Promise<UserPreferences | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const lang: Lang = data.lang === 'rw' ? 'rw' : 'en';
    const savedArea = typeof data.savedArea === 'string' ? data.savedArea.slice(0, 60) : '';
    return { lang, savedArea };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserPreferences(params: {
  uid: string;
  displayName: string;
  lang: Lang;
  savedArea: string;
}): Promise<void> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);
  const safeName = params.displayName.trim().slice(0, 100);
  const safeArea = params.savedArea.trim().slice(0, 60);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        displayName: safeName,
        lang: params.lang,
        savedArea: safeArea,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeName,
        lang: params.lang,
        savedArea: safeArea,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkAdminDoc(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function loadCartFromFirestore(
  uid: string,
  catalog: Product[]
): Promise<CartItem[]> {
  const path = `users/${uid}/cart`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'cart'));
    const byId = new Map<number, Product>(catalog.map((p) => [p.id, p]));
    const loaded: CartItem[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const productId = Number(data.productId);
      const product = byId.get(productId);
      if (!product) return;
      const qty = Math.min(50, Math.max(1, Math.round(Number(data.qty) || 1)));
      const size = typeof data.size === 'string' ? data.size.slice(0, 60) : '';
      loaded.push({
        key: `${product.id}::${size}`,
        productId: product.id,
        name: product.name,
        category: product.category,
        priceRwf: product.priceRwf,
        qty,
        size,
        freeDelivery: product.freeDelivery,
        imageUrl: product.imageUrl,
      });
    });
    return loaded;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCartItemToFirestore(
  uid: string,
  item: CartItem
): Promise<void> {
  const itemId = `${item.productId}_${encodeURIComponent(item.size || 'default')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80)}`;
  const path = `users/${uid}/cart/${itemId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'cart', itemId), {
      ownerId: uid,
      productId: Math.round(item.productId),
      qty: Math.min(50, Math.max(1, Math.round(item.qty))),
      size: item.size.slice(0, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCartItemFromFirestore(
  uid: string,
  productId: number,
  size: string
): Promise<void> {
  const itemId = `${productId}_${encodeURIComponent(size || 'default')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80)}`;
  const path = `users/${uid}/cart/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cart', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCartInFirestore(uid: string): Promise<void> {
  const path = `users/${uid}/cart`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'cart'));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrderInFirestore(params: {
  ownerId: string;
  items: CartItem[];
  subtotalRwf: number;
  subtotalLabel: string;
  hasTbaItems: boolean;
  hasFreeDelivery: boolean;
  deliveryMethod: DeliveryMethod;
  neighborhood: string;
  lang: Lang;
  paymentChannel: PaymentChannel;
  paymentStatus: 'Unpaid' | 'Awaiting Verification';
}): Promise<{ id: string; orderCode: string }> {
  const orderCode = generateOrderCode();
  const orderRef = doc(collection(db, 'orders'));
  const path = `orders/${orderRef.id}`;

  const snapshotItems: OrderItemSnapshot[] = params.items.slice(0, 30).map((item) => ({
    productId: Math.round(item.productId),
    name: item.name.slice(0, 120),
    priceRwf: Math.max(0, Math.round(item.priceRwf)),
    qty: Math.min(50, Math.max(1, Math.round(item.qty))),
    size: item.size.slice(0, 60),
    freeDelivery: Boolean(item.freeDelivery),
  }));

  try {
    await setDoc(orderRef, {
      orderCode,
      ownerId: params.ownerId,
      items: snapshotItems,
      subtotalRwf: Math.max(0, Math.round(params.subtotalRwf)),
      subtotalLabel: params.subtotalLabel.slice(0, 80),
      hasTbaItems: Boolean(params.hasTbaItems),
      hasFreeDelivery: Boolean(params.hasFreeDelivery),
      deliveryMethod: params.deliveryMethod,
      neighborhood: params.neighborhood.trim().slice(0, 60),
      lang: params.lang,
      status: 'Pending',
      paymentStatus: params.paymentStatus,
      paymentChannel: params.paymentChannel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: orderRef.id, orderCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function mapOrderSnapshot(id: string, data: Record<string, unknown>): StoreOrder {
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items: OrderItemSnapshot[] = rawItems.map((entry) => {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    return {
      productId: Number(row.productId) || 0,
      name: String(row.name ?? 'Item'),
      priceRwf: Number(row.priceRwf) || 0,
      qty: Number(row.qty) || 1,
      size: String(row.size ?? ''),
      freeDelivery: Boolean(row.freeDelivery),
    };
  });

  return {
    id,
    orderCode: String(data.orderCode ?? ''),
    ownerId: String(data.ownerId ?? ''),
    items,
    subtotalRwf: Number(data.subtotalRwf) || 0,
    subtotalLabel: String(data.subtotalLabel ?? 'Price TBA'),
    hasTbaItems: Boolean(data.hasTbaItems),
    hasFreeDelivery: Boolean(data.hasFreeDelivery),
    deliveryMethod: data.deliveryMethod === 'Store Pickup' ? 'Store Pickup' : 'Delivery',
    neighborhood: String(data.neighborhood ?? ''),
    lang: data.lang === 'rw' ? 'rw' : 'en',
    status: (String(data.status ?? 'Pending') as OrderStatus),
    paymentStatus: (String(data.paymentStatus ?? 'Unpaid') as PaymentStatus),
    paymentChannel: (String(data.paymentChannel ?? 'WhatsApp') as PaymentChannel),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function subscribeMyOrders(
  uid: string,
  onData: (orders: StoreOrder[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapOrderSnapshot(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      console.error('Failed to subscribe to my orders:', error);
      onError?.(error);
    }
  );
}

export function subscribeAllOrders(
  onData: (orders: StoreOrder[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'orders'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapOrderSnapshot(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      console.error('Failed to subscribe to all orders:', error);
      onError?.(error);
    }
  );
}

export async function cancelMyOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markOrderAwaitingVerification(
  orderId: string,
  paymentChannel: PaymentChannel
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentStatus: 'Awaiting Verification',
      paymentChannel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateOrder(
  orderId: string,
  patch: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    paymentChannel?: PaymentChannel;
  }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeProductOverrides(
  onData: (overrides: ProductOverrideRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'productOverrides'),
    (snapshot) => {
      const list: ProductOverrideRecord[] = [];
      snapshot.forEach((docSnap) => {
        if (docSnap.id === '_connection') return;
        const d = docSnap.data();
        list.push({
          productId: Number(d.productId) || Number(docSnap.id) || 0,
          name: String(d.name ?? ''),
          category: String(d.category ?? 'Essentials') as ProductCategory,
          priceRwf: Math.max(0, Math.round(Number(d.priceRwf) || 0)),
          description: String(d.description ?? ''),
          sizes: Array.isArray(d.sizes) ? d.sizes.map(String).slice(0, 20) : [],
          imageUrl: String(d.imageUrl ?? ''),
          freeDelivery: Boolean(d.freeDelivery),
          inStock: Boolean(d.inStock),
          deleted: Boolean(d.deleted),
        });
      });
      onData(list.filter((r) => r.productId > 0));
    },
    (error) => {
      console.error('Failed to subscribe to product overrides:', error);
      onError?.(error);
    }
  );
}

export async function adminSaveProductOverride(params: {
  uid: string;
  product: Product;
  deleted?: boolean;
}): Promise<void> {
  const docId = String(Math.round(params.product.id));
  const path = `productOverrides/${docId}`;
  const safeImageUrl = isSafeHttpUrl(params.product.imageUrl)
    ? params.product.imageUrl.trim().slice(0, 1000)
    : '';

  try {
    await setDoc(doc(db, 'productOverrides', docId), {
      productId: Math.round(params.product.id),
      name: params.product.name.trim().slice(0, 120) || 'AuraMart Item',
      category: params.product.category,
      priceRwf: Math.max(0, Math.round(params.product.priceRwf)),
      description: params.product.description.trim().slice(0, 600),
      sizes: params.product.sizes.map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 20),
      imageUrl: safeImageUrl,
      freeDelivery: Boolean(params.product.freeDelivery),
      inStock: Boolean(params.product.inStock),
      deleted: Boolean(params.deleted),
      updatedAt: serverTimestamp(),
      updatedBy: params.uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function mergeProductsWithOverrides(
  baseProducts: Product[],
  overrides: ProductOverrideRecord[]
): Product[] {
  if (overrides.length === 0) return baseProducts;
  const overrideMap = new Map<number, ProductOverrideRecord>(
    overrides.map((o) => [o.productId, o])
  );
  const merged: Product[] = [];

  for (const base of baseProducts) {
    const ov = overrideMap.get(base.id);
    if (!ov) {
      merged.push(base);
    } else if (!ov.deleted) {
      merged.push({
        id: ov.productId,
        name: ov.name,
        category: ov.category,
        priceRwf: ov.priceRwf,
        description: ov.description,
        sizes: ov.sizes,
        imageUrl: ov.imageUrl || base.imageUrl,
        freeDelivery: ov.freeDelivery,
        inStock: ov.inStock,
      });
    }
    overrideMap.delete(base.id);
  }

  for (const ov of overrideMap.values()) {
    if (!ov.deleted) {
      merged.unshift({
        id: ov.productId,
        name: ov.name,
        category: ov.category,
        priceRwf: ov.priceRwf,
        description: ov.description,
        sizes: ov.sizes,
        imageUrl: ov.imageUrl,
        freeDelivery: ov.freeDelivery,
        inStock: ov.inStock,
      });
    }
  }

  return merged;
}
