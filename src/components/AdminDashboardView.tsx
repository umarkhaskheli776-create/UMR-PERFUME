import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bot,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  Film,
  Images,
  Loader2,
  MessageCircle,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BRAND_ASSETS,
  BUDGET_COURIER_PARTNERS,
  DEFAULT_AD_VIDEOS,
  DEFAULT_PRODUCTS,
  PAKISTAN_CITIES,
} from '../data/defaults';
import { TRANSLATIONS } from '../data/translations';
import {
  fetchAppViewStats,
  isOwnerDeviceExcluded,
  setOwnerDeviceExcluded,
  type AppViewStats,
} from '../lib/analytics';
import { uploadCloudVideo } from '../lib/cloudVideo';
import { db, FOUNDER_EMAIL, handleFirestoreError, OperationType } from '../lib/firebase';
import { buildWhatsAppShareHref, getPublicStoreUrl, shareOrCopyStoreLink } from '../lib/share';
import {
  isLegacyEphemeralUploadUrl,
  isSafeMediaUrl,
  resolveMediaUrl,
  resolveProductImage,
} from '../lib/media';
import {
  VALIDATION_LIMITS,
  type AdVideo,
  type AiOpsLog,
  type Language,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type StoreSettings,
} from '../types';
import { SmartVideoPlayer } from './SmartVideoPlayer';

interface AdminDashboardViewProps {
  user: User | null;
  isFounder: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  products: Product[];
  hasCloudProducts: boolean;
  adVideos: AdVideo[];
  hasCloudAdVideos: boolean;
  settings: StoreSettings;
  resolvedLogoUrl?: string;
  mediaMap: Record<string, string>;
  onRefreshData: () => Promise<void>;
  language: Language;
  analyticsTick?: number;
}

async function compressImageToCloudPayload(
  blob: Blob,
  maxDim = 512
): Promise<{
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
  dataUrl: string;
}> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
    const width = Math.max(1, Math.round((img.width || maxDim) * scale));
    const height = Math.max(1, Math.round((img.height || maxDim) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable for image optimization.');
    ctx.drawImage(img, 0, 0, width, height);

    const attempts: Array<{ mimeType: 'image/webp' | 'image/png' | 'image/jpeg'; q?: number }> = [
      { mimeType: 'image/webp', q: 0.9 },
      { mimeType: 'image/webp', q: 0.78 },
      { mimeType: 'image/png' },
      { mimeType: 'image/jpeg', q: 0.85 },
      { mimeType: 'image/webp', q: 0.6 },
    ];

    for (const attempt of attempts) {
      const dataUrl = canvas.toDataURL(attempt.mimeType, attempt.q);
      if (dataUrl.startsWith(`data:${attempt.mimeType};base64,`) && dataUrl.length <= 420000) {
        return { mimeType: attempt.mimeType, dataUrl };
      }
    }

    throw new Error('Logo image is too large even after compression. Please pick a simpler image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type AdminTab = 'analytics' | 'orders' | 'inventory' | 'media' | 'settings';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  user,
  isFounder,
  onSignIn,
  onSignOut,
  products,
  hasCloudProducts,
  adVideos,
  hasCloudAdVideos,
  settings,
  resolvedLogoUrl,
  mediaMap,
  onRefreshData,
  language,
  analyticsTick = 0,
}) => {
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [orders, setOrders] = useState<Order[]>([]);
  const [aiLogs, setAiLogs] = useState<AiOpsLog[]>([]);
  const [viewStats, setViewStats] = useState<AppViewStats | null>(null);
  const [viewStatsError, setViewStatsError] = useState<string>('');
  const [ownerExcluded, setOwnerExcluded] = useState<boolean>(() => isOwnerDeviceExcluded());
  const [copiedOwnerLink, setCopiedOwnerLink] = useState(false);
  const [copiedPromoTag, setCopiedPromoTag] = useState<string>('');
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string>('');

  // Product Editor State
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState<
    Array<{
      key: string;
      url: string;
      pending?: {
        mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
        dataUrl: string;
      };
      isAutoDefault?: boolean;
    }>
  >([]);
  const [galleryUrlInput, setGalleryUrlInput] = useState('');
  const [productMediaNotice, setProductMediaNotice] = useState<string>('');

  // Order Manual Override Editor State
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editOrderStatus, setEditOrderStatus] = useState<OrderStatus>('ai_confirmed');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('unpaid_cod');
  const [editCourier, setEditCourier] = useState('');
  const [editTrackingNo, setEditTrackingNo] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');

  // Settings Form State
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);

  // Ad Video & Logo Media State
  const [editingAd, setEditingAd] = useState<Partial<AdVideo> | null>(null);
  const [isNewAd, setIsNewAd] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<'logo' | 'video' | null>(null);
  const [videoUploadStatus, setVideoUploadStatus] = useState<string>('');
  const [bookingCourier, setBookingCourier] = useState(false);
  const [courierNotice, setCourierNotice] = useState<{ text: string; portalUrl?: string } | null>(
    null
  );
  const [labelOrder, setLabelOrder] = useState<Order | null>(null);

  // AI Copilot State
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [copilotReply, setCopilotReply] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  // Auto-pin any legacy /uploads/ logo permanently into Google Cloud Firestore
  useEffect(() => {
    if (!isFounder || !settings.logoUrl || !settings.logoUrl.startsWith('/uploads/')) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(settings.logoUrl!);
        if (!res.ok) return;
        const ct = res.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) return;
        const blob = await res.blob();
        const { mimeType, dataUrl } = await compressImageToCloudPayload(blob);
        if (cancelled) return;
        await setDoc(doc(db, 'brand_media', 'custom_logo'), {
          mimeType,
          dataUrl,
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'store_settings', 'main'), {
          brandName: settings.brandName || 'UMR PERFUME',
          founderName: settings.founderName || 'Umar Khaskheli',
          announcementText: settings.announcementText || '',
          freeDeliveryThreshold: Number(settings.freeDeliveryThreshold || 4000),
          standardDeliveryFee: Number(settings.standardDeliveryFee || 160),
          codEnabled: settings.codEnabled !== false,
          onlinePaymentEnabled: settings.onlinePaymentEnabled !== false,
          jazzcashNumber: settings.jazzcashNumber || '',
          easypaisaNumber: settings.easypaisaNumber || '',
          bankIban: settings.bankIban || '',
          aiAutopilotEnabled: settings.aiAutopilotEnabled !== false,
          aiAutoApproveMaxCod: Number(settings.aiAutoApproveMaxCod || 15000),
          launchDate: settings.launchDate || 'January 1, 2027',
          logoUrl: 'cloud:custom_logo',
          preferredCourier: settings.preferredCourier || 'PostEx COD',
          pickupCity: settings.pickupCity || 'Karachi',
          pickupAddress: settings.pickupAddress || '',
          pickupPhone: settings.pickupPhone || '',
          pickupAddressCode: settings.pickupAddressCode || '',
          updatedAt: serverTimestamp(),
        });
        try {
          localStorage.setItem('umr_cached_logo', dataUrl);
        } catch {
          // ignore
        }
        if (!cancelled) {
          await onRefreshData();
        }
      } catch {
        // leave current logo untouched if migration could not fetch
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isFounder, settings, onRefreshData]);

  const loadAdminRecords = async () => {
    if (!isFounder) return;
    setLoadingOrders(true);
    try {
      const ordSnap = await getDocs(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50))
      );
      setOrders(ordSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));

      const logSnap = await getDocs(
        query(collection(db, 'ai_logs'), orderBy('createdAt', 'desc'), limit(20))
      );
      setAiLogs(logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiOpsLog, 'id'>) })));

      try {
        const stats = await fetchAppViewStats();
        setViewStats(stats);
        setViewStatsError('');
      } catch (viewErr) {
        setViewStatsError(
          viewErr instanceof Error ? viewErr.message : 'Could not load cloud view statistics.'
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'orders');
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (isFounder) {
      setOwnerDeviceExcluded(true);
      setOwnerExcluded(true);
      loadAdminRecords();
    }
  }, [isFounder, analyticsTick]);

  // Analytics Computations
  const analytics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const grossRevenue = validOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
    const codOrders = validOrders.filter((o) => o.paymentMethod === 'COD').length;
    const onlineOrders = validOrders.length - codOrders;
    const pendingReview = orders.filter(
      (o) => o.status === 'pending_verification' || o.paymentStatus === 'flagged'
    ).length;
    const totalStock = products.reduce((s, p) => s + (p.stock || 0), 0);
    const lowStockCount = products.filter((p) => p.stock <= 10).length;

    const cityMap = new Map<string, { orders: number; revenue: number }>();
    validOrders.forEach((o) => {
      const curr = cityMap.get(o.city) || { orders: 0, revenue: 0 };
      cityMap.set(o.city, {
        orders: curr.orders + 1,
        revenue: curr.revenue + (o.totalAmount || 0),
      });
    });
    const cityBreakdown = Array.from(cityMap.entries())
      .map(([city, stats]) => ({ city, ...stats }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    return {
      grossRevenue,
      totalOrders: orders.length,
      codOrders,
      onlineOrders,
      pendingReview,
      totalStock,
      lowStockCount,
      cityBreakdown,
    };
  }, [orders, products]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, orderSearch]);

  if (!user || !isFounder) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 pb-28 sm:px-6">
        <div className="rounded-2xl border border-[#D4AF37]/20 bg-[#121011] p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#E6C453]" />
          <h1 className="mt-4 font-display text-3xl font-semibold text-[#FAF6EE]">
            {t.adminTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#FAF6EE]/70">
            Sign in with the founder Google account (<span className="font-mono text-xs">{FOUNDER_EMAIL}</span>) to manage inventory, prices, live orders, AI Autopilot settings, and sales analytics.
          </p>

          {!user ? (
            <button
              type="button"
              onClick={onSignIn}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#D4AF37] px-6 py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
            >
              {t.signInGoogle}
            </button>
          ) : (
            <div className="mt-6 space-y-3">
              <p className="text-xs text-[#F87171]">
                Currently signed in as {user.email}. Please switch to {FOUNDER_EMAIL}.
              </p>
              <button
                type="button"
                onClick={onSignOut}
                className="rounded-lg border border-[#D4AF37]/20 px-4 py-2 text-xs font-semibold text-[#FAF6EE] hover:bg-[#191617] cursor-pointer"
              >
                {t.signOut}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Action: Sync default catalog to Firestore (1-click)
  const handleSyncDefaultCatalog = async () => {
    setSavingId('sync-catalog');
    try {
      const batch = writeBatch(db);
      DEFAULT_PRODUCTS.forEach((p) => {
        batch.set(doc(db, 'products', p.id), {
          title: p.title,
          subtitle: p.subtitle || '',
          description: p.description,
          category: p.category,
          size: p.size,
          price: p.price,
          salePrice: p.salePrice,
          stock: p.stock,
          soldCount: p.soldCount,
          imageUrl: p.imageUrl,
          notesTop: p.notesTop || '',
          notesHeart: p.notesHeart || '',
          notesBase: p.notesBase || '',
          longevity: p.longevity || '',
          isActive: true,
          featured: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await onRefreshData();
      setFeedbackBanner('Official UMR PERFUME catalog published to cloud database.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSavingId(null);
    }
  };

  // Action: Save Product (Create or Edit)
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    const id = isNewProduct
      ? `umr_${Date.now().toString(36)}`
      : String(editingProduct.id || `umr_${Date.now().toString(36)}`);

    setSavingId(id);
    try {
      const activeGallery = galleryPhotos.slice(0, VALIDATION_LIMITS.productGalleryMax);
      const batchStamp = Date.now().toString(36);
      const resolvedGalleryUrls: string[] = [];

      for (let idx = 0; idx < activeGallery.length; idx++) {
        const item = activeGallery[idx];
        if (item.pending) {
          const mediaId = `prodimg_${id}_${batchStamp}_${idx}`;
          await setDoc(doc(db, 'brand_media', mediaId), {
            mimeType: item.pending.mimeType,
            dataUrl: item.pending.dataUrl,
            updatedAt: serverTimestamp(),
          });
          resolvedGalleryUrls.push(`cloud:${mediaId}`);
        } else if (item.url?.trim()) {
          resolvedGalleryUrls.push(item.url.trim().slice(0, VALIDATION_LIMITS.imageUrlMax));
        }
      }

      const dedupedUrls = Array.from(new Set(resolvedGalleryUrls)).slice(
        0,
        VALIDATION_LIMITS.productGalleryMax
      );
      const finalImageUrl = (
        dedupedUrls[0] ||
        String(editingProduct.imageUrl || BRAND_ASSETS.edpBottle).trim() ||
        BRAND_ASSETS.edpBottle
      ).slice(0, VALIDATION_LIMITS.imageUrlMax);
      const finalImageUrls = dedupedUrls.length > 0 ? dedupedUrls : [finalImageUrl];

      const cleanVideoUrl = String(editingProduct.videoUrl || '')
        .trim()
        .slice(0, VALIDATION_LIMITS.adVideoUrlMax);

      const payload: Record<string, unknown> = {
        title: String(editingProduct.title || '').trim().slice(0, VALIDATION_LIMITS.productTitleMax),
        subtitle: String(editingProduct.subtitle || '').trim().slice(0, VALIDATION_LIMITS.productSubtitleMax),
        description: String(editingProduct.description || '').trim().slice(0, VALIDATION_LIMITS.productDescriptionMax),
        category: String(editingProduct.category || 'Oud & Amber').trim().slice(0, VALIDATION_LIMITS.categoryMax),
        size: String(editingProduct.size || '30ML').trim().slice(0, VALIDATION_LIMITS.sizeMax),
        price: Math.max(0, Number(editingProduct.price || 0)),
        salePrice: Math.max(0, Number(editingProduct.salePrice || 0)),
        stock: Math.max(0, Math.round(Number(editingProduct.stock || 0))),
        soldCount: Math.max(0, Math.round(Number(editingProduct.soldCount || 0))),
        imageUrl: finalImageUrl,
        imageUrls: finalImageUrls,
        notesTop: String(editingProduct.notesTop || '').trim().slice(0, VALIDATION_LIMITS.noteMax),
        notesHeart: String(editingProduct.notesHeart || '').trim().slice(0, VALIDATION_LIMITS.noteMax),
        notesBase: String(editingProduct.notesBase || '').trim().slice(0, VALIDATION_LIMITS.noteMax),
        longevity: String(editingProduct.longevity || '').trim().slice(0, VALIDATION_LIMITS.longevityMax),
        isActive: editingProduct.isActive !== false,
        featured: Boolean(editingProduct.featured ?? true),
        updatedAt: serverTimestamp(),
      };
      if (cleanVideoUrl) {
        payload.videoUrl = cleanVideoUrl;
      }

      if (!hasCloudProducts) {
        const batch = writeBatch(db);
        DEFAULT_PRODUCTS.forEach((p) => {
          if (p.id !== id) {
            batch.set(doc(db, 'products', p.id), {
              title: p.title,
              subtitle: p.subtitle || '',
              description: p.description,
              category: p.category,
              size: p.size,
              price: p.price,
              salePrice: p.salePrice,
              stock: p.stock,
              soldCount: p.soldCount,
              imageUrl: p.imageUrl,
              imageUrls: p.imageUrls?.slice(0, VALIDATION_LIMITS.productGalleryMax) || [p.imageUrl],
              notesTop: p.notesTop || '',
              notesHeart: p.notesHeart || '',
              notesBase: p.notesBase || '',
              longevity: p.longevity || '',
              isActive: true,
              featured: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });
        payload.createdAt = serverTimestamp();
        batch.set(doc(db, 'products', id), payload);
        await batch.commit();
      } else if (isNewProduct) {
        payload.createdAt = serverTimestamp();
        await setDoc(doc(db, 'products', id), payload);
      } else {
        payload.createdAt = editingProduct.createdAt || serverTimestamp();
        await setDoc(doc(db, 'products', id), payload, { merge: false });
      }

      await onRefreshData();
      setEditingProduct(null);
      setGalleryPhotos([]);
      setGalleryUrlInput('');
      setProductMediaNotice('');
      setFeedbackBanner(
        `Saved "${payload.title}" with ${finalImageUrls.length} photo${finalImageUrls.length > 1 ? 's' : ''} cleanly.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    } finally {
      setSavingId(null);
    }
  };

  // Action: Quick stock step
  const handleQuickStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    setSavingId(product.id);
    try {
      await updateDoc(doc(db, 'products', product.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
      await onRefreshData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    } finally {
      setSavingId(null);
    }
  };

  // Action: Delete Product
  const handleDeleteProduct = async (productId: string) => {
    setSavingId(productId);
    try {
      await deleteDoc(doc(db, 'products', productId));
      await onRefreshData();
      setFeedbackBanner('Product removed from catalog.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    } finally {
      setSavingId(null);
    }
  };

  const formatPkWhatsAppDigits = (rawPhone: string): string => {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.startsWith('03') && digits.length >= 11) {
      return `92${digits.slice(1)}`;
    }
    if (digits.startsWith('92')) {
      return digits;
    }
    return digits;
  };

  const buildCustomerWhatsAppHref = (order: Order): string => {
    const digits = formatPkWhatsAppDigits(order.phone);
    const trackText = order.trackingNumber ? ` (Tracking CN: ${order.trackingNumber})` : '';
    const msg = `Assalam-o-Alaikum ${order.customerName}! Aapka UMR PERFUME order (${order.orderCode}) ${t.statusLabels[order.status] || order.status} ho gaya hai via ${order.courier}${trackText}. Total: Rs. ${order.totalAmount.toLocaleString()}. Shukriya!`;
    return digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const buildRiderWhatsAppHref = (order: Order): string => {
    const codAmt = order.paymentMethod === 'COD' ? order.totalAmount : 0;
    const itemsText = order.items.map((i) => `${i.title} x${i.qty}`).join(', ');
    const msg = [
      `*UMR PERFUME - PARCEL PICKUP*`,
      `Order: ${order.orderCode}`,
      `Pickup From: ${settings.pickupAddress || 'Home / Atelier'}, ${settings.pickupCity || 'Karachi'} (${settings.pickupPhone || 'Founder'})`,
      `Deliver To: ${order.customerName} (${order.phone})`,
      `Address: ${order.address}, ${order.city}`,
      `Items: ${itemsText} (~0.3kg Fragile)`,
      `COD Amount: Rs. ${codAmt.toLocaleString()}`,
    ].join('\n');
    const riderDigits = formatPkWhatsAppDigits(settings.riderWhatsapp || '');
    return riderDigits
      ? `https://wa.me/${riderDigits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const handleQuickOrderStep = async (order: Order, nextStatus: OrderStatus) => {
    setSavingId(order.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'order_tracking', order.orderCode), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      batch.set(doc(db, 'ai_logs', logId), {
        orderCode: order.orderCode,
        action: `1-Tap Status -> ${nextStatus}`.slice(0, 80),
        actor: 'ADMIN_MANUAL',
        details: `Quick 1-tap dispatch update for ${order.customerName} (${order.city})`.slice(0, 500),
        createdAt: serverTimestamp(),
      });
      if (
        (nextStatus === 'packed' || nextStatus === 'dispatched') &&
        (order.status === 'pending_verification' || order.status === 'ai_confirmed') &&
        hasCloudProducts
      ) {
        order.items.forEach((item) => {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            batch.update(doc(db, 'products', prod.id), {
              stock: Math.max(0, prod.stock - item.qty),
              soldCount: (prod.soldCount || 0) + item.qty,
              updatedAt: serverTimestamp(),
            });
          }
        });
      }
      await batch.commit();
      await Promise.all([loadAdminRecords(), onRefreshData()]);
      setFeedbackBanner(`Order ${order.orderCode} updated to ${t.statusLabels[nextStatus] || nextStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setSavingId(null);
    }
  };

  // Action: Open Order Manual Override
  const openOrderOverride = (order: Order) => {
    setEditingOrder(order);
    setEditOrderStatus(order.status);
    setEditPaymentStatus(order.paymentStatus);
    setEditCourier(order.courier || settings.preferredCourier || 'PostEx COD');
    setEditTrackingNo(order.trackingNumber || '');
    setEditAdminNotes(order.adminNotes || '');
    setCourierNotice(null);
  };

  // Action: Request Doorstep Rider Pickup via Server Courier Route
  const handleBookCourierPickup = async () => {
    if (!editingOrder || !user) return;
    setBookingCourier(true);
    setCourierNotice(null);
    try {
      const idToken = await user.getIdToken();
      const totalQty = editingOrder.items.reduce((sum, i) => sum + (i.qty || 1), 0);
      const codAmount =
        editingOrder.paymentMethod === 'COD' ? editingOrder.totalAmount : 0;

      const res = await fetch('/api/admin/book-courier', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orderCode: editingOrder.orderCode,
          courier: editCourier || 'PostEx COD',
          customerName: editingOrder.customerName,
          customerPhone: editingOrder.phone,
          cityName: editingOrder.city,
          customerAddress: editingOrder.address,
          invoicePayment: codAmount,
          itemsCount: totalQty,
          pickupAddressCode: settings.pickupAddressCode || '',
          remarks: `UMR PERFUME 30ML (${totalQty}x) - Fragile`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not request courier pickup.');
      }

      if (data.bookedViaApi && data.trackingNumber) {
        setEditTrackingNo(data.trackingNumber);
        setEditOrderStatus('packed');
        setCourierNotice({
          text: `Rider pickup booked! Tracking CN: ${data.trackingNumber}. Click "Save Override & Notify Tracker" below to sync.`,
        });
      } else {
        setCourierNotice({
          text: data.message || 'Use Pickup CSV or Slip below to dispatch via portal.',
          portalUrl: data.portalUrl,
        });
      }
    } catch (err) {
      setCourierNotice({
        text: err instanceof Error ? err.message : 'Courier booking request failed.',
      });
    } finally {
      setBookingCourier(false);
    }
  };

  // Action: Copy Formatted Doorstep Pickup Slip
  const handleCopyPickupSlip = async () => {
    if (!editingOrder) return;
    const codAmount = editingOrder.paymentMethod === 'COD' ? editingOrder.totalAmount : 0;
    const itemsText = editingOrder.items.map((i) => `${i.title} x${i.qty}`).join(', ');
    const slip = [
      `UMR PERFUME - RIDER PICKUP DISPATCH`,
      `Courier: ${editCourier}`,
      `Order Code: ${editingOrder.orderCode}`,
      `Pickup From: ${settings.pickupAddress || 'Configure pickup address in Settings'}, ${settings.pickupCity || 'Karachi'} (${settings.pickupPhone || 'Founder'})`,
      `Deliver To: ${editingOrder.customerName} | ${editingOrder.phone}`,
      `Address: ${editingOrder.address}, ${editingOrder.city}`,
      `Parcel: ${itemsText} (~0.3 kg, Fragile Glass)`,
      `COD Collect: Rs. ${codAmount.toLocaleString()}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(slip);
      setCourierNotice({ text: 'Pickup slip copied to clipboard for WhatsApp or courier portal.' });
    } catch {
      setCourierNotice({ text: 'Unable to copy automatically — select order details manually.' });
    }
  };

  // Action: Export Bulk Pickup CSV for Call Courier / PostEx / Trax Portals
  const handleExportPickupCsv = () => {
    const readyOrders = orders.filter(
      (o) => o.status === 'ai_confirmed' || o.status === 'packed' || o.status === 'pending_verification'
    );
    if (readyOrders.length === 0) {
      setFeedbackBanner('No pending or confirmed orders ready for pickup export.');
      return;
    }
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const header = [
      'Order_Ref',
      'Courier',
      'Customer_Name',
      'Phone',
      'Destination_City',
      'Delivery_Address',
      'COD_Amount_PKR',
      'Weight_KG',
      'Items',
      'Pickup_Address',
    ].join(',');
    const rows = readyOrders.map((o) => {
      const qty = o.items.reduce((s, i) => s + (i.qty || 1), 0);
      const codAmt = o.paymentMethod === 'COD' ? o.totalAmount : 0;
      const itemsSummary = o.items.map((i) => `${i.title} x${i.qty}`).join(' | ');
      return [
        escapeCsv(o.orderCode),
        escapeCsv(o.courier || settings.preferredCourier || 'PostEx COD'),
        escapeCsv(o.customerName),
        escapeCsv(o.phone),
        escapeCsv(o.city),
        escapeCsv(o.address),
        escapeCsv(codAmt),
        escapeCsv((qty * 0.3).toFixed(2)),
        escapeCsv(itemsSummary),
        escapeCsv(`${settings.pickupAddress || ''} ${settings.pickupCity || ''}`.trim()),
      ].join(',');
    });
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `umr-perfume-pickup-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedbackBanner(`Exported ${readyOrders.length} order(s) for courier doorstep pickup.`);
  };

  // Action: Save Order Manual Override (updates orders + order_tracking + ai_logs atomically)
  const handleSaveOrderOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setSavingId(editingOrder.id);

    try {
      const batch = writeBatch(db);

      const cleanCourier = editCourier.trim().slice(0, VALIDATION_LIMITS.courierMax) || 'TCS Express';
      const cleanTrackNo = editTrackingNo.trim().slice(0, VALIDATION_LIMITS.trackingNumberMax);
      const cleanNotes = editAdminNotes.trim().slice(0, VALIDATION_LIMITS.adminNotesMax);

      const orderUpdate: Record<string, unknown> = {
        status: editOrderStatus,
        paymentStatus: editPaymentStatus,
        courier: cleanCourier,
        updatedAt: serverTimestamp(),
      };
      if (cleanTrackNo) orderUpdate.trackingNumber = cleanTrackNo;
      if (cleanNotes) orderUpdate.adminNotes = cleanNotes;

      batch.update(doc(db, 'orders', editingOrder.id), orderUpdate);

      const trackingUpdate: Record<string, unknown> = {
        status: editOrderStatus,
        paymentStatus: editPaymentStatus,
        courier: cleanCourier,
        updatedAt: serverTimestamp(),
      };
      if (cleanTrackNo) trackingUpdate.trackingNumber = cleanTrackNo;
      batch.update(doc(db, 'order_tracking', editingOrder.orderCode), trackingUpdate);

      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      batch.set(doc(db, 'ai_logs', logId), {
        orderCode: editingOrder.orderCode,
        action: `Status -> ${editOrderStatus} | Payment -> ${editPaymentStatus}`.slice(0, 80),
        actor: 'ADMIN_MANUAL',
        details: (cleanNotes || `Manual override by Umar Khaskheli via ${cleanCourier}`).slice(0, 500),
        createdAt: serverTimestamp(),
      });

      // If transitioning to packed/dispatched for the first time, decrement stock in cloud
      if (
        (editOrderStatus === 'packed' || editOrderStatus === 'dispatched') &&
        (editingOrder.status === 'pending_verification' || editingOrder.status === 'ai_confirmed') &&
        hasCloudProducts
      ) {
        editingOrder.items.forEach((item) => {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            batch.update(doc(db, 'products', prod.id), {
              stock: Math.max(0, prod.stock - item.qty),
              soldCount: (prod.soldCount || 0) + item.qty,
              updatedAt: serverTimestamp(),
            });
          }
        });
      }

      await batch.commit();
      setEditingOrder(null);
      await Promise.all([loadAdminRecords(), onRefreshData()]);
      setFeedbackBanner(`Order ${editingOrder.orderCode} updated and synced to customer tracking.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${editingOrder.id}`);
    } finally {
      setSavingId(null);
    }
  };

  // Action: Save Store Settings (also persists logoUrl)
  const persistStoreSettings = async (nextSettings: StoreSettings, msg: string) => {
    setSavingId('settings');
    try {
      await setDoc(doc(db, 'store_settings', 'main'), {
        brandName: nextSettings.brandName.trim().slice(0, 80) || 'UMR PERFUME',
        founderName: nextSettings.founderName.trim().slice(0, 80) || 'Umar Khaskheli',
        announcementText: (nextSettings.announcementText || '')
          .trim()
          .slice(0, VALIDATION_LIMITS.announcementMax),
        freeDeliveryThreshold: Math.max(0, Number(nextSettings.freeDeliveryThreshold || 0)),
        standardDeliveryFee: Math.max(0, Number(nextSettings.standardDeliveryFee || 0)),
        codEnabled: Boolean(nextSettings.codEnabled),
        onlinePaymentEnabled: Boolean(nextSettings.onlinePaymentEnabled),
        jazzcashNumber: (nextSettings.jazzcashNumber || '').trim().slice(0, 40),
        easypaisaNumber: (nextSettings.easypaisaNumber || '').trim().slice(0, 40),
        bankIban: (nextSettings.bankIban || '').trim().slice(0, 60),
        aiAutopilotEnabled: Boolean(nextSettings.aiAutopilotEnabled),
        aiAutoApproveMaxCod: Math.max(0, Number(nextSettings.aiAutoApproveMaxCod || 0)),
        launchDate: nextSettings.launchDate.trim().slice(0, 40) || 'January 1, 2027',
        logoUrl: (nextSettings.logoUrl || BRAND_ASSETS.logo).trim().slice(0, 500),
        preferredCourier: (nextSettings.preferredCourier || 'PostEx COD').trim().slice(0, 60),
        pickupCity: (nextSettings.pickupCity || 'Karachi').trim().slice(0, 60),
        pickupAddress: (nextSettings.pickupAddress || '').trim().slice(0, 300),
        pickupPhone: (nextSettings.pickupPhone || '').trim().slice(0, 30),
        pickupAddressCode: (nextSettings.pickupAddressCode || '').trim().slice(0, 60),
        riderWhatsapp: (nextSettings.riderWhatsapp || '').trim().slice(0, 30),
        updatedAt: serverTimestamp(),
      });
      await onRefreshData();
      setFeedbackBanner(msg);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'store_settings/main');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistStoreSettings(settingsForm, 'Store & AI Autopilot settings saved.');
  };

  // Helper: Upload Video permanently into Firestore Cloud (never ephemeral disk)
  const uploadPermanentCloudVideo = async (
    file: File,
    prefix: 'prodvid' | 'advid'
  ): Promise<string> => {
    if (!user) throw new Error('Founder sign-in required.');
    setUploadingMedia('video');
    setVideoUploadStatus('Preparing video for permanent cloud...');
    try {
      const videoId = `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const cloudRef = await uploadCloudVideo(file, videoId, (_pct, message) => {
        setVideoUploadStatus(message);
      });
      setVideoUploadStatus('Saved permanently to cloud!');
      return cloudRef;
    } finally {
      setUploadingMedia(null);
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMedia('logo');
    try {
      const { mimeType, dataUrl } = await compressImageToCloudPayload(file);
      await setDoc(doc(db, 'brand_media', 'custom_logo'), {
        mimeType,
        dataUrl,
        updatedAt: serverTimestamp(),
      });
      try {
        localStorage.setItem('umr_cached_logo', dataUrl);
      } catch {
        // ignore storage restrictions
      }
      const next = { ...settingsForm, logoUrl: 'cloud:custom_logo' };
      setSettingsForm(next);
      await persistStoreSettings(
        next,
        'Custom brand logo saved permanently to cloud! It will stay live across all devices.'
      );
    } catch (err) {
      setFeedbackBanner(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploadingMedia(null);
      e.target.value = '';
    }
  };

  const handleSyncDefaultAds = async () => {
    setSavingId('sync-ads');
    try {
      const batch = writeBatch(db);
      DEFAULT_AD_VIDEOS.forEach((ad) => {
        batch.set(doc(db, 'ad_videos', ad.id), {
          title: ad.title,
          caption: ad.caption || '',
          videoUrl: ad.videoUrl,
          posterUrl: ad.posterUrl || BRAND_ASSETS.hero,
          productId: ad.productId || '',
          isActive: ad.isActive,
          sortOrder: ad.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await onRefreshData();
      setFeedbackBanner('Default UMR PERFUME campaign ad videos published to cloud.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'ad_videos');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveAdVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAd) return;
    const id = isNewAd
      ? `ad_${Date.now().toString(36)}`
      : String(editingAd.id || `ad_${Date.now().toString(36)}`);
    setSavingId(id);
    try {
      const payload: Record<string, unknown> = {
        title: String(editingAd.title || '').trim().slice(0, VALIDATION_LIMITS.adTitleMax),
        caption: String(editingAd.caption || '').trim().slice(0, VALIDATION_LIMITS.adCaptionMax),
        videoUrl: String(editingAd.videoUrl || '').trim().slice(0, VALIDATION_LIMITS.adVideoUrlMax),
        posterUrl: String(editingAd.posterUrl || BRAND_ASSETS.hero).trim().slice(0, 500),
        productId: String(editingAd.productId || '').trim().slice(0, 128),
        isActive: editingAd.isActive !== false,
        sortOrder: Math.max(0, Math.min(1000, Number(editingAd.sortOrder ?? 1))),
        updatedAt: serverTimestamp(),
      };
      if (isNewAd || !hasCloudAdVideos) {
        payload.createdAt = serverTimestamp();
        await setDoc(doc(db, 'ad_videos', id), payload);
      } else {
        payload.createdAt = editingAd.createdAt || serverTimestamp();
        await setDoc(doc(db, 'ad_videos', id), payload, { merge: false });
      }
      await onRefreshData();
      setEditingAd(null);
      setFeedbackBanner(`Ad campaign "${payload.title}" saved and live on storefront.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ad_videos/${id}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteAdVideo = async (adId: string) => {
    setSavingId(adId);
    try {
      await deleteDoc(doc(db, 'ad_videos', adId));
      await onRefreshData();
      setFeedbackBanner('Ad video removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ad_videos/${adId}`);
    } finally {
      setSavingId(null);
    }
  };

  // Action: Ask Admin AI Copilot
  const handleAskCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!copilotPrompt.trim() || copilotLoading) return;
    setCopilotLoading(true);
    try {
      const res = await fetch('/api/ai/admin-copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: copilotPrompt.trim(),
          context: {
            analytics,
            products: products.map((p) => ({
              title: p.title,
              price: p.price,
              salePrice: p.salePrice,
              stock: p.stock,
              soldCount: p.soldCount,
            })),
            recentOrders: orders.slice(0, 10).map((o) => ({
              code: o.orderCode,
              city: o.city,
              paymentMethod: o.paymentMethod,
              status: o.status,
              totalAmount: o.totalAmount,
            })),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Copilot failed.');
      setCopilotReply(data.reply);
    } catch (err) {
      setCopilotReply(err instanceof Error ? err.message : 'Unable to reach AI Copilot.');
    } finally {
      setCopilotLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6 md:pb-14">
      {/* Admin Top Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#D4AF37]/20 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-[#E6C453]">
            UMR PERFUME · Founder Control ({user.email})
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#FAF6EE]">
            {t.adminTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasCloudProducts && (
            <button
              type="button"
              onClick={handleSyncDefaultCatalog}
              disabled={savingId === 'sync-catalog'}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3.5 py-2 text-xs font-semibold text-[#FAF6EE] hover:bg-[#D4AF37]/20 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>Publish Initial Catalog to Cloud</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('media')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3.5 py-2 text-xs font-semibold text-[#E6C453] hover:border-[#D4AF37] hover:bg-[#191617] cursor-pointer"
          >
            <Film className="h-3.5 w-3.5" />
            <span>Change Logo & Ads</span>
          </button>
          <button
            type="button"
            onClick={() => {
              loadAdminRecords();
              onRefreshData();
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3.5 py-2 text-xs font-medium text-[#FAF6EE] hover:bg-[#191617] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {feedbackBanner && (
        <div className="mt-4 flex items-center justify-between rounded-lg border border-[#34D399]/30 bg-[#121011] px-4 py-3 text-xs font-medium text-[#34D399]">
          <span>{feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner('')}
            className="text-[#FAF6EE]/50 hover:text-[#FAF6EE] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Admin Tabs */}
      <div className="mt-6 flex flex-wrap gap-1 rounded-xl border border-[#D4AF37]/20 bg-[#191617] p-1">
        {(
          [
            { id: 'analytics', label: 'Analytics & AI Copilot', icon: BarChart3 },
            { id: 'orders', label: `Orders (${orders.length})`, icon: Truck },
            { id: 'inventory', label: `Inventory (${products.length})`, icon: Package },
            { id: 'media', label: `Logo & Ad Videos (${adVideos.length})`, icon: Film },
            { id: 'settings', label: 'Store & AI Autopilot', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[#D4AF37] text-[#080708]'
                  : 'text-[#FAF6EE]/75 hover:text-[#FAF6EE]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANALYTICS & AI COPILOT */}
      {tab === 'analytics' && (
        <div className="mt-6 space-y-6">
          {/* App Views & Visitors Spotlight */}
          <div className="rounded-xl border border-[#D4AF37]/30 bg-[#121011] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#E6C453]">
                  <Eye className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#FAF6EE]">
                    App Views &amp; Visitors
                  </h2>
                  <p className="text-xs text-[#FAF6EE]/60">
                    Kitne logon ne aapki app open karke dekhi (Live Cloud Counter)
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !ownerExcluded;
                    setOwnerDeviceExcluded(next);
                    setOwnerExcluded(next);
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    ownerExcluded
                      ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                      : 'border-[#D4AF37]/25 bg-[#191617] text-[#FAF6EE]/70'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{ownerExcluded ? 'My Device Excluded: ON' : 'Exclude My Device'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/?owner=1`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    setCopiedOwnerLink(true);
                    setTimeout(() => setCopiedOwnerLink(false), 2500);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-1.5 text-xs font-medium text-[#FAF6EE]/85 hover:border-[#D4AF37] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5 text-[#E6C453]" />
                  <span>{copiedOwnerLink ? 'Owner Link Copied!' : 'Copy No-Count Owner Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={loadAdminRecords}
                  disabled={loadingOrders}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#191617] px-3 py-1.5 text-xs font-semibold text-[#E6C453] hover:border-[#D4AF37] cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
                  <span>Refresh Views</span>
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-[11px] text-[#34D399]/90">
              {ownerExcluded
                ? 'Active: Aap khud is mobile/browser par jitni dafa bhi app kholenge, aapke apne views count nahi honge — sirf customers ke views record honge. Agar doosre phone se check karna ho to "Copy No-Count Owner Link" ek baar us phone mein khol lein.'
                : 'Owner device filter off hai. Isay ON karein taake aapke apne opens count na hon.'}
            </p>

            {viewStatsError && (
              <div className="mt-3 rounded-lg border border-[#F87171]/30 bg-[#191617] px-3 py-2 text-xs text-[#F87171]">
                {viewStatsError}
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#191617] p-4">
                <p className="text-xs text-[#FAF6EE]/65">Total App Views (All Time)</p>
                <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#E6C453]">
                  {(viewStats?.totalViews ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-[#FAF6EE]/55">
                  Total times customers opened the app
                </p>
              </div>

              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#191617] p-4">
                <p className="text-xs text-[#FAF6EE]/65">Unique Visitors (Alag Log)</p>
                <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#34D399]">
                  {(viewStats?.uniqueVisitors ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-[#FAF6EE]/55">
                  Distinct devices/browsers reached
                </p>
              </div>

              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#191617] p-4">
                <p className="text-xs text-[#FAF6EE]/65">Today&apos;s Views (Aaj)</p>
                <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#FAF6EE]">
                  {(viewStats?.todayViews ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-[#FAF6EE]/55 tabular-nums">
                  {viewStats?.todayVisitors ?? 0} unique people today
                </p>
              </div>
            </div>

            {viewStats && viewStats.recentDays.length > 0 && (
              <div className="mt-5 border-t border-[#D4AF37]/15 pt-4">
                <p className="text-xs font-semibold text-[#FAF6EE]/80">Last 7 Days Views</p>
                <div className="mt-3 space-y-2.5">
                  {viewStats.recentDays.map((day) => {
                    const maxViews = Math.max(
                      1,
                      ...viewStats.recentDays.map((d) => d.views || 0)
                    );
                    const pct = Math.max(6, Math.round((day.views / maxViews) * 100));
                    return (
                      <div key={day.date} className="text-xs">
                        <div className="flex items-center justify-between text-[#FAF6EE]/85">
                          <span className="font-mono">{day.date}</span>
                          <span className="font-mono tabular-nums text-[#E6C453]">
                            {day.views.toLocaleString()} views · {day.uniqueVisitors.toLocaleString()} people
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#191617]">
                          <div
                            className="h-full rounded-full bg-[#D4AF37]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Viral Growth & Social Promotion Kit */}
          {(() => {
            const publicUrl = getPublicStoreUrl();
            const waPromoText =
              `✨ *UMR PERFUME — Luxury 30ML Fragrances* ✨\n\n` +
              `Umar Khaskheli ki signature khushboo ab poore Pakistan mein **Cash on Delivery** ke saath dastiyab hai!\n` +
              `🌿 Long-lasting Extrait & EDP (30ML)\n` +
              `🚚 Karachi, Lahore, Islamabad aur poore Pakistan mein delivery\n\n` +
              `Abhi apni pasand ki fragrance check aur order karein:\n${publicUrl}`;
            const tiktokPromoText =
              `Luxury 30ML Perfume ab Pakistan mein sirf Rs. 950 se shuru! 🔥 Long-lasting khushboo + Cash on Delivery poore Pakistan mein. Link bio mein hai ya open karein: ${publicUrl}\n\n#UMRPerfume #PakistaniPerfume #PerfumePakistan #LongLastingPerfume #OudPerfume #30MLPerfume #CashOnDeliveryPakistan #UmarKhaskheli`;

            const copyPromo = (key: string, text: string) => {
              navigator.clipboard?.writeText(text).catch(() => {});
              setCopiedPromoTag(key);
              setTimeout(() => setCopiedPromoTag(''), 2500);
            };

            return (
              <div className="rounded-xl border border-[#D4AF37]/25 bg-[#121011] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#FAF6EE]">
                      Promote &amp; Share UMR PERFUME (Viral Kit)
                    </h2>
                    <p className="mt-0.5 text-xs text-[#FAF6EE]/65">
                      Logon tak app pahunchane ke liye yeh ready-made WhatsApp, TikTok &amp; Instagram posts ek click mein share karein
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildWhatsAppShareHref(waPromoText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-bold text-[#080708] hover:bg-[#E6C453]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Share on WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await shareOrCopyStoreLink({
                          title: 'UMR PERFUME — Luxury Pakistani Fragrances',
                          text: 'UMR PERFUME ki luxury 30ML fragrances dekhein — Cash on Delivery across Pakistan:',
                          url: publicUrl,
                        });
                        if (res === 'copied' || res === 'shared') {
                          setCopiedPromoTag('link');
                          setTimeout(() => setCopiedPromoTag(''), 2500);
                        }
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#191617] px-3 py-1.5 text-xs font-semibold text-[#E6C453] hover:border-[#D4AF37] cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>{copiedPromoTag === 'link' ? 'Link Copied!' : 'Share Public Link'}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-[#D4AF37]/15 bg-[#191617] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#E6C453]">
                        1. WhatsApp Status / Groups Message
                      </p>
                      <button
                        type="button"
                        onClick={() => copyPromo('wa', waPromoText)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/25 px-2.5 py-1 text-[11px] font-semibold text-[#FAF6EE] hover:border-[#D4AF37] cursor-pointer"
                      >
                        <Copy className="h-3 w-3 text-[#E6C453]" />
                        <span>{copiedPromoTag === 'wa' ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#FAF6EE]/75">
                      {waPromoText}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#D4AF37]/15 bg-[#191617] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#E6C453]">
                        2. TikTok / Instagram Reels / Facebook Caption
                      </p>
                      <button
                        type="button"
                        onClick={() => copyPromo('tt', tiktokPromoText)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/25 px-2.5 py-1 text-[11px] font-semibold text-[#FAF6EE] hover:border-[#D4AF37] cursor-pointer"
                      >
                        <Copy className="h-3 w-3 text-[#E6C453]" />
                        <span>{copiedPromoTag === 'tt' ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#FAF6EE]/75">
                      {tiktokPromoText}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-5">
              <p className="text-xs text-[#FAF6EE]/60">Gross Revenue</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#E6C453]">
                Rs. {analytics.grossRevenue.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-[#FAF6EE]/55">Across active orders</p>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-5">
              <p className="text-xs text-[#FAF6EE]/60">Total Orders</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#FAF6EE]">
                {analytics.totalOrders}
              </p>
              <p className="mt-1 text-xs text-[#FAF6EE]/55 tabular-nums">
                {analytics.codOrders} COD · {analytics.onlineOrders} Online
              </p>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-5">
              <p className="text-xs text-[#FAF6EE]/60">Needs Manual Review</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#FBBF24]">
                {analytics.pendingReview}
              </p>
              <p className="mt-1 text-xs text-[#FAF6EE]/55">
                AI Autopilot: {settings.aiAutopilotEnabled ? 'Active' : 'Paused'}
              </p>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-5">
              <p className="text-xs text-[#FAF6EE]/60">Total Bottles In Stock</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#34D399]">
                {analytics.totalStock}
              </p>
              <p className="mt-1 text-xs text-[#FAF6EE]/55 tabular-nums">
                {analytics.lowStockCount} low-stock alerts
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* City & Product Performance */}
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-6 lg:col-span-6">
              <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                Regional Demand & Stock Health
              </h2>

              {analytics.cityBreakdown.length === 0 ? (
                <p className="mt-4 text-sm text-[#FAF6EE]/65">
                  City demand breakdown will populate automatically as orders arrive.
                </p>
              ) : (
                <div className="mt-5 space-y-3">
                  {analytics.cityBreakdown.map((c) => {
                    const maxRev = analytics.cityBreakdown[0]?.revenue || 1;
                    const pct = Math.max(8, Math.round((c.revenue / maxRev) * 100));
                    return (
                      <div key={c.city} className="text-xs">
                        <div className="flex justify-between font-medium text-[#FAF6EE]">
                          <span>
                            {c.city} ({c.orders} orders)
                          </span>
                          <span className="font-mono tabular-nums">
                            Rs. {c.revenue.toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#191617]">
                          <div
                            className="h-full rounded-full bg-[#D4AF37]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-6 border-t border-[#D4AF37]/20 pt-5">
                <h3 className="text-xs font-semibold text-[#FAF6EE]">Catalog Stock Snapshot</h3>
                <div className="mt-3 divide-y divide-[#D4AF37]/15 text-xs">
                  {products.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2.5">
                      <span className="truncate pr-3 font-medium text-[#FAF6EE]">{p.title}</span>
                      <span className="font-mono tabular-nums text-[#FAF6EE]/75 shrink-0">
                        {p.stock} left · {p.soldCount} sold
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Founder AI Operations Copilot */}
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-6 lg:col-span-6">
              <div className="flex items-center gap-2 text-[#E6C453]">
                <Bot className="h-5 w-5" />
                <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                  AI Store Manager Copilot
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#FAF6EE]/65">
                Ask for restock forecasts, courier suggestions, or write new luxury product descriptions.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  'Analyze current stock & suggest restock priority',
                  'Draft an announcement for Grand Launch Jan 1, 2027',
                  'Which cities need faster courier dispatch?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setCopilotPrompt(q)}
                    className="rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-2.5 py-1 text-[11px] font-medium text-[#FAF6EE]/80 hover:border-[#D4AF37] cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form onSubmit={handleAskCopilot} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={copilotPrompt}
                  onChange={(e) => setCopilotPrompt(e.target.value)}
                  placeholder="Ask your AI manager anything..."
                  className="min-h-[40px] flex-1 rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-xs focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={copilotLoading || !copilotPrompt.trim()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] disabled:opacity-50 cursor-pointer"
                >
                  {copilotLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Ask AI'}
                </button>
              </form>

              {copilotReply && (
                <div className="mt-4 max-h-60 overflow-y-auto rounded-lg border border-[#D4AF37]/20 bg-[#191617] p-4 text-xs leading-relaxed whitespace-pre-wrap text-[#FAF6EE]">
                  {copilotReply}
                </div>
              )}

              {aiLogs.length > 0 && (
                <div className="mt-6 border-t border-[#D4AF37]/20 pt-4">
                  <h3 className="text-xs font-semibold text-[#FAF6EE]">Recent Override Audit Log</h3>
                  <div className="mt-2 max-h-36 space-y-2 overflow-y-auto text-[11px] text-[#FAF6EE]/70">
                    {aiLogs.map((l) => (
                      <div key={l.id} className="flex justify-between gap-2">
                        <span className="font-mono text-[#E6C453]">{l.orderCode}</span>
                        <span className="flex-1 truncate">{l.action}</span>
                        <span className="shrink-0 text-[#FAF6EE]/50">{l.actor}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORDERS & MANUAL OVERRIDE */}
      {tab === 'orders' && (
        <div className="mt-6 rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <input
              type="search"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Search order code, customer, city, phone..."
              className="min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-xs sm:w-72"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportPickupCsv}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#191617] px-3 py-2 text-xs font-semibold text-[#E6C453] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Pickup CSV</span>
              </button>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-[40px] rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-xs"
              >
                <option value="all">All Order Statuses</option>
                <option value="pending_verification">Pending Verification</option>
                <option value="ai_confirmed">AI Confirmed</option>
                <option value="packed">Packed</option>
                <option value="dispatched">Dispatched</option>
                <option value="out_for_delivery">Out for Delivery</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {/* Simple 3-Step Mobile Dispatch Guide */}
          <div className="mt-4 rounded-xl border border-[#D4AF37]/30 bg-[#191617] px-4 py-3 text-xs text-[#FAF6EE]/80">
            <span className="font-semibold text-[#E6C453]">Easy 3-Step Dispatch:</span>{' '}
            1. Perfume pack karke <strong>1-Tap Pack</strong> dabayein → 2. <strong>Parcel Label</strong> khol kar screenshot lein ya <strong>WhatsApp</strong> se rider/branch ko bhej dein (ya <strong>Export Pickup CSV</strong> karein) → 3. <strong>Dispatched</strong> dabakar customer ko WhatsApp par update bhej dein.
          </div>

          {filteredOrders.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#FAF6EE]/65">
              No orders found matching this filter.
            </p>
          ) : (
            <div className="mt-5 grid gap-4">
              {filteredOrders.map((ord) => {
                const nextAction: { label: string; status: OrderStatus } | null =
                  ord.status === 'pending_verification' || ord.status === 'ai_confirmed'
                    ? { label: '1-Tap Pack Parcel', status: 'packed' }
                    : ord.status === 'packed'
                    ? { label: '1-Tap Mark Dispatched', status: 'dispatched' }
                    : ord.status === 'dispatched' || ord.status === 'out_for_delivery'
                    ? { label: '1-Tap Mark Delivered', status: 'delivered' }
                    : null;

                return (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-[#D4AF37]/20 bg-[#191617] p-4 transition-colors hover:border-[#D4AF37]/30"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#E6C453]">
                            {ord.orderCode}
                          </span>
                          <span className="rounded bg-[#121011] px-2 py-0.5 text-[11px] font-semibold text-[#FAF6EE] border border-[#D4AF37]/20">
                            {t.statusLabels[ord.status] || ord.status}
                          </span>
                          <span className="text-[11px] text-[#FAF6EE]/60">
                            {ord.paymentMethod} · {ord.courier}
                          </span>
                        </div>

                        <p className="mt-1.5 text-sm font-semibold text-[#FAF6EE]">
                          {ord.customerName} ·{' '}
                          <span className="font-mono text-xs font-normal text-[#FAF6EE]/75">
                            {ord.phone}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-[#FAF6EE]/70">
                          {ord.address}, <strong>{ord.city}</strong>
                        </p>
                        <p className="mt-1 text-xs text-[#FAF6EE]/65">
                          {ord.items.map((i) => `${i.title} ×${i.qty}`).join(', ')}
                          {ord.trackingNumber ? ` · CN: ${ord.trackingNumber}` : ''}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-mono text-base font-bold tabular-nums text-[#E6C453]">
                          Rs. {ord.totalAmount.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-[#FAF6EE]/55">{ord.paymentStatus}</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#D4AF37]/20 pt-3">
                      {nextAction && (
                        <button
                          type="button"
                          disabled={savingId === ord.id}
                          onClick={() => handleQuickOrderStep(ord, nextAction.status)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#080708] hover:bg-[#E6C453] disabled:opacity-50 cursor-pointer"
                        >
                          {savingId === ord.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>{nextAction.label}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setLabelOrder(ord)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Parcel Label</span>
                      </button>

                      <a
                        href={buildCustomerWhatsAppHref(ord)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#34D399]/35 bg-[#121011] px-3 py-1.5 text-xs font-semibold text-[#34D399] hover:bg-[#16A34A] hover:text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp Customer</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => openOrderOverride(ord)}
                        className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Manage / CN</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INVENTORY & DYNAMIC PRODUCTS */}
      {tab === 'inventory' && (
        <div className="mt-6 space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#FAF6EE]/65">
              Edit titles, prices, sale offers, images, fragrance notes, and live stock counts.
            </p>
            <button
              type="button"
              onClick={() => {
                setIsNewProduct(true);
                setGalleryPhotos([
                  {
                    key: 'auto_default',
                    url: BRAND_ASSETS.edpBottle,
                    isAutoDefault: true,
                  },
                ]);
                setGalleryUrlInput('');
                setProductMediaNotice('');
                setEditingProduct({
                  title: '',
                  subtitle: '',
                  description: '',
                  category: 'Oud & Amber',
                  size: '30ML',
                  price: 2500,
                  salePrice: 2200,
                  stock: 30,
                  soldCount: 0,
                  imageUrl: BRAND_ASSETS.edpBottle,
                  imageUrls: [BRAND_ASSETS.edpBottle],
                  videoUrl: '',
                  notesTop: '',
                  notesHeart: '',
                  notesBase: '',
                  longevity: '10–12 Hours',
                  isActive: true,
                  featured: true,
                });
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Perfume</span>
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {products.map((p) => {
              const photoCount = Array.from(
                new Set([p.imageUrl, ...(p.imageUrls || [])].filter(Boolean))
              ).length;
              return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-5"
              >
                <div className="flex gap-4">
                  <img
                    src={resolveProductImage(p.imageUrl, mediaMap)}
                    alt={p.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (!e.currentTarget.src.endsWith(BRAND_ASSETS.edpBottle)) {
                        e.currentTarget.src = BRAND_ASSETS.edpBottle;
                      }
                    }}
                    className="h-24 w-24 rounded-lg border border-[#D4AF37]/20 object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#FAF6EE]/60">
                      {p.category} · {p.size} · {p.isActive ? 'Visible' : 'Hidden'}
                      {photoCount > 1 ? ` · ${photoCount} Pics` : ''}
                      {p.videoUrl ? ' · Video' : ''}
                    </p>
                    <h3 className="mt-1 truncate font-display text-xl font-semibold text-[#FAF6EE]">
                      {p.title}
                    </h3>
                    <div className="mt-2 flex items-baseline gap-2 font-mono text-xs tabular-nums">
                      <span className="font-semibold text-[#E6C453]">
                        Sale: Rs. {p.salePrice.toLocaleString()}
                      </span>
                      <span className="text-[#FAF6EE]/50">
                        Regular: Rs. {p.price.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#D4AF37]/20 pt-4 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[#FAF6EE]/65">Stock:</span>
                    <span className="font-mono font-semibold tabular-nums text-[#FAF6EE]">
                      {p.stock}
                    </span>
                    {hasCloudProducts && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={savingId === p.id}
                          onClick={() => handleQuickStock(p, -1)}
                          className="rounded border border-[#D4AF37]/20 px-2 py-0.5 font-mono hover:bg-[#191617] cursor-pointer"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          disabled={savingId === p.id}
                          onClick={() => handleQuickStock(p, 10)}
                          className="rounded border border-[#D4AF37]/20 px-2 py-0.5 font-mono hover:bg-[#191617] cursor-pointer"
                        >
                          +10
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewProduct(false);
                        const initialUrls = Array.from(
                          new Set([p.imageUrl, ...(p.imageUrls || [])].filter(Boolean))
                        ).slice(0, VALIDATION_LIMITS.productGalleryMax);
                        setGalleryPhotos(
                          initialUrls.map((url, idx) => ({
                            key: `existing_${idx}_${Date.now()}`,
                            url,
                          }))
                        );
                        setGalleryUrlInput('');
                        setProductMediaNotice('');
                        setEditingProduct({ ...p });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/20 px-3 py-1.5 font-semibold text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    {hasCloudProducts && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="rounded-md p-1.5 text-[#FAF6EE]/45 hover:text-[#F87171] cursor-pointer"
                        aria-label="Delete product"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: BRAND LOGO & PUBLIC AD VIDEOS */}
      {tab === 'media' && (
        <div className="mt-6 space-y-8">
          {/* Custom Logo Studio */}
          <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                  Brand Logo Manager
                </h2>
                <p className="mt-1 text-xs text-[#FAF6EE]/65">
                  Upload your custom UMR PERFUME logo (PNG, JPG, WebP, or SVG) or paste an image URL. Updates header & storefront immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = { ...settingsForm, logoUrl: BRAND_ASSETS.logo };
                  setSettingsForm(next);
                  persistStoreSettings(next, 'Restored default Gold Crown logo.');
                }}
                className="rounded-lg border border-[#D4AF37]/20 px-3.5 py-2 text-xs font-medium text-[#FAF6EE] hover:bg-[#191617] cursor-pointer whitespace-nowrap shrink-0"
              >
                Reset to Crown Default
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-[#191617] shrink-0">
                <img
                  src={
                    settingsForm.logoUrl === 'cloud:custom_logo'
                      ? resolvedLogoUrl || BRAND_ASSETS.logo
                      : settingsForm.logoUrl || resolvedLogoUrl || BRAND_ASSETS.logo
                  }
                  alt="Current Brand Logo"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith(BRAND_ASSETS.logo)) {
                      e.currentTarget.src = BRAND_ASSETS.logo;
                    }
                  }}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer">
                    {uploadingMedia === 'logo' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>
                      {uploadingMedia === 'logo' ? 'Saving to Cloud...' : 'Upload Logo from Device'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoFileChange}
                      className="hidden"
                    />
                  </label>
                  {settingsForm.logoUrl === 'cloud:custom_logo' && (
                    <span className="text-xs font-medium text-[#34D399]">
                      Saved permanently in Cloud
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={
                      settingsForm.logoUrl === 'cloud:custom_logo'
                        ? ''
                        : settingsForm.logoUrl || ''
                    }
                    onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })}
                    placeholder="Or paste permanent HTTPS image URL..."
                    className="min-h-[38px] flex-1 rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      persistStoreSettings(settingsForm, 'Custom brand logo URL saved.')
                    }
                    className="rounded-lg border border-[#D4AF37] px-4 py-1.5 text-xs font-semibold text-[#E6C453] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer"
                  >
                    Save URL
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Opening Screen Promo Ad Pics (First-Tap Showcase) */}
          <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                  Opening Promo Ad Pics (First-Screen Ads)
                </h2>
                <p className="mt-1 text-xs text-[#FAF6EE]/65">
                  Pictures uploaded here appear automatically as luxury Black & Gold ad slides when anyone opens the app or website.
                </p>
              </div>
              <label className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer">
                {savingId === 'upload-promo-pic' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Images className="h-4 w-4" />
                )}
                <span>
                  {savingId === 'upload-promo-pic'
                    ? 'Saving Ad Pic...'
                    : 'Upload Promo Ad Pic from Phone'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setSavingId('upload-promo-pic');
                    try {
                      const compressed = await compressImageToCloudPayload(file, 960);
                      const promoId = `promo_${Date.now().toString(36)}`;
                      await setDoc(doc(db, 'brand_media', promoId), {
                        mimeType: compressed.mimeType,
                        dataUrl: compressed.dataUrl,
                        updatedAt: serverTimestamp(),
                      });
                      await setDoc(doc(db, 'ad_videos', promoId), {
                        title: 'UMR PERFUME Luxury Campaign',
                        caption: 'Official Promotional Showcase · Available Across Pakistan',
                        videoUrl: 'image:promo',
                        posterUrl: `cloud:${promoId}`,
                        productId: products[0]?.id || '',
                        isActive: true,
                        sortOrder: 0,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });
                      await onRefreshData();
                      setFeedbackBanner(
                        'New Opening Promo Ad pic added! Anyone opening the app will see it right away.'
                      );
                    } catch (err) {
                      setFeedbackBanner(
                        err instanceof Error ? err.message : 'Promo image upload failed.'
                      );
                    } finally {
                      setSavingId(null);
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {adVideos.filter((a) => a.videoUrl.startsWith('image:')).length === 0 ? (
              <p className="mt-4 text-xs text-[#FAF6EE]/60">
                Your 5 official Black & Gold campaign pictures are currently active on the opening screen. Tap &quot;Upload Promo Ad Pic from Phone&quot; anytime to add more.
              </p>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {adVideos
                  .filter((a) => a.videoUrl.startsWith('image:'))
                  .map((slideAd) => (
                    <div
                      key={slideAd.id}
                      className="overflow-hidden rounded-xl border border-[#D4AF37]/25 bg-[#191617]"
                    >
                      <div className="aspect-[3/4] w-full bg-[#080708]">
                        <img
                          src={resolveMediaUrl(slideAd.posterUrl, mediaMap, BRAND_ASSETS.hero)}
                          alt={slideAd.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 p-3">
                        <span className="truncate text-xs font-semibold text-[#FAF6EE]">
                          {slideAd.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteAdVideo(slideAd.id)}
                          className="rounded-md p-1.5 text-[#FAF6EE]/50 hover:text-[#F87171] cursor-pointer"
                          aria-label="Remove promo ad pic"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Public Ad Campaign Videos */}
          <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                  Public Ad & Campaign Videos
                </h2>
                <p className="mt-1 text-xs text-[#FAF6EE]/65">
                  Upload MP4/WebM reels or paste YouTube links to showcase publicly on the storefront.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!hasCloudAdVideos && (
                  <button
                    type="button"
                    disabled={savingId === 'sync-ads'}
                    onClick={handleSyncDefaultAds}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3.5 py-2 text-xs font-semibold text-[#FAF6EE] hover:bg-[#D4AF37]/20 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                    <span>Publish Default Ads to Cloud</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsNewAd(true);
                    setEditingAd({
                      title: '',
                      caption: '',
                      videoUrl: '',
                      posterUrl: BRAND_ASSETS.hero,
                      productId: products[0]?.id || '',
                      isActive: true,
                      sortOrder: adVideos.length + 1,
                    });
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Ad Video</span>
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {adVideos
                .filter((ad) => !ad.videoUrl.startsWith('image:'))
                .map((ad) => (
                <div
                  key={ad.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#191617]"
                >
                  <div className="aspect-video w-full bg-[#080708]">
                    <SmartVideoPlayer
                      src={ad.videoUrl}
                      poster={ad.posterUrl || BRAND_ASSETS.hero}
                      title={ad.title}
                      className="h-full w-full object-cover"
                      isAdminPreview
                    />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#FAF6EE]/60">
                      <span>Order #{ad.sortOrder}</span>
                      <span>{ad.isActive ? 'Publicly Visible' : 'Hidden'}</span>
                    </div>
                    <h3 className="mt-1 font-display text-xl font-semibold text-[#FAF6EE]">
                      {ad.title}
                    </h3>
                    {ad.caption && (
                      <p className="mt-1 line-clamp-2 text-xs text-[#FAF6EE]/70">{ad.caption}</p>
                    )}

                    <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#D4AF37]/20 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewAd(false);
                          setEditingAd({ ...ad });
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/20 bg-[#121011] px-3 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      {hasCloudAdVideos && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAdVideo(ad.id)}
                          className="rounded-md p-1.5 text-[#FAF6EE]/45 hover:text-[#F87171] cursor-pointer"
                          aria-label="Delete ad video"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STORE SETTINGS & AI AUTOPILOT */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="mt-6 space-y-6 rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-6"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">Brand Name</label>
              <input
                type="text"
                value={settingsForm.brandName}
                onChange={(e) => setSettingsForm({ ...settingsForm, brandName: e.target.value })}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">Founder Name</label>
              <input
                type="text"
                value={settingsForm.founderName}
                onChange={(e) => setSettingsForm({ ...settingsForm, founderName: e.target.value })}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#FAF6EE]">
                Top Announcement Bar Text
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.announcementMax}
                value={settingsForm.announcementText || ''}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, announcementText: e.target.value })
                }
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">
                Free Delivery Threshold (PKR)
              </label>
              <input
                type="number"
                min={0}
                value={settingsForm.freeDeliveryThreshold}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    freeDeliveryThreshold: Number(e.target.value),
                  })
                }
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">
                Standard Delivery Fee (PKR)
              </label>
              <input
                type="number"
                min={0}
                value={settingsForm.standardDeliveryFee}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    standardDeliveryFee: Number(e.target.value),
                  })
                }
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">JazzCash Number</label>
              <input
                type="text"
                value={settingsForm.jazzcashNumber || ''}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, jazzcashNumber: e.target.value })
                }
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">Easypaisa Number</label>
              <input
                type="text"
                value={settingsForm.easypaisaNumber || ''}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, easypaisaNumber: e.target.value })
                }
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">
                Bank Raast IBAN
              </label>
              <input
                type="text"
                value={settingsForm.bankIban || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, bankIban: e.target.value })}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#FAF6EE]">
                AI Auto-Approve Max COD (PKR)
              </label>
              <input
                type="number"
                min={0}
                value={settingsForm.aiAutoApproveMaxCod}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    aiAutoApproveMaxCod: Number(e.target.value),
                  })
                }
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 border-t border-[#D4AF37]/20 pt-5 sm:grid-cols-3">
            <label className="flex items-center gap-3 rounded-lg border border-[#D4AF37]/20 bg-[#191617] p-3.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.aiAutopilotEnabled}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, aiAutopilotEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#D4AF37]"
              />
              <span>AI Autopilot Order Approval</span>
            </label>

            <label className="flex items-center gap-3 rounded-lg border border-[#D4AF37]/20 bg-[#191617] p-3.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.codEnabled}
                onChange={(e) => setSettingsForm({ ...settingsForm, codEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#D4AF37]"
              />
              <span>Cash on Delivery (COD)</span>
            </label>

            <label className="flex items-center gap-3 rounded-lg border border-[#D4AF37]/20 bg-[#191617] p-3.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.onlinePaymentEnabled}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, onlinePaymentEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#D4AF37]"
              />
              <span>Online Payments Enabled</span>
            </label>
          </div>

          {/* Low-Cost Doorstep Pickup Courier Setup */}
          <div className="border-t border-[#D4AF37]/20 pt-6">
            <div className="flex items-center gap-2 text-[#E6C453]">
              <Truck className="h-5 w-5" />
              <h3 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                Low-Cost Doorstep Pickup Couriers (Pakistan)
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#FAF6EE]/65">
              Choose your budget COD courier partner that collects parcels directly from your home or store and delivers nationwide.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {BUDGET_COURIER_PARTNERS.map((partner) => {
                const selected = (settingsForm.preferredCourier || 'PostEx COD') === partner.id;
                return (
                  <button
                    key={partner.id}
                    type="button"
                    onClick={() =>
                      setSettingsForm({ ...settingsForm, preferredCourier: partner.id })
                    }
                    className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                        : 'border-[#D4AF37]/20 bg-[#191617] hover:border-[#D4AF37]/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#FAF6EE]">{partner.name}</span>
                      <span className="font-mono text-xs font-semibold text-[#E6C453]">
                        {partner.rateRange}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[#34D399]">{partner.pickupInfo}</p>
                    <p className="mt-1 text-[11px] text-[#FAF6EE]/65">{partner.bestFor}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Home / Store Pickup City
                </label>
                <select
                  value={settingsForm.pickupCity || 'Karachi'}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, pickupCity: e.target.value })
                  }
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-sm"
                >
                  {PAKISTAN_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Pickup Contact Number (For Rider)
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={settingsForm.pickupPhone || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, pickupPhone: e.target.value })
                  }
                  placeholder="03XX-XXXXXXX"
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Home / Warehouse Pickup Address (Where Rider Collects Parcels)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={settingsForm.pickupAddress || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, pickupAddress: e.target.value })
                  }
                  placeholder="House / Shop #, Street, Sector / Area..."
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Rider / Courier Agent WhatsApp Number (Optional)
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={settingsForm.riderWhatsapp || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, riderWhatsapp: e.target.value })
                  }
                  placeholder="03XX-XXXXXXX (auto-opens this rider chat)"
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  PostEx Pickup Address Code (Optional — from PostEx Merchant Dashboard)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={settingsForm.pickupAddressCode || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, pickupAddressCode: e.target.value })
                  }
                  placeholder="e.g. P-KHI-104 (used for 1-click API rider pickup)"
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingId === 'settings'}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4AF37] px-6 py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>{savingId === 'settings' ? 'Saving...' : 'Save Store & Courier Settings'}</span>
          </button>
        </form>
      )}

      {/* MODAL: PRODUCT CREATE / EDIT */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveProduct}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D4AF37]/20 bg-[#191617] p-6 shadow-2xl"
          >
            <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
              {isNewProduct ? 'Add Fragrance to Catalog' : 'Edit Fragrance'}
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#FAF6EE]">Title</label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.productTitleMax}
                  value={editingProduct.title || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, title: e.target.value })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Category</label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.categoryMax}
                  value={editingProduct.category || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, category: e.target.value })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Bottle Size</label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.sizeMax}
                  value={editingProduct.size || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, size: e.target.value })}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Regular Price (PKR)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editingProduct.price ?? 2500}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Sale Price (PKR)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editingProduct.salePrice ?? 2200}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, salePrice: Number(e.target.value) })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Stock Units</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editingProduct.stock ?? 0}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Longevity</label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.longevityMax}
                  value={editingProduct.longevity || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, longevity: e.target.value })
                  }
                  placeholder="e.g. 10–12 Hours"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-sm"
                />
              </div>

              {/* Perfume Multi-Photo Gallery (Up to 6 Pics) */}
              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-4 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#FAF6EE]">
                      Perfume Photos (Up to 6 Pics)
                    </p>
                    <p className="text-[11px] text-[#FAF6EE]/60">
                      Ek saath 5–6 pics select karein ya ek-ek kar ke add karein ({galleryPhotos.filter((g) => !g.isAutoDefault).length || galleryPhotos.length}/{VALIDATION_LIMITS.productGalleryMax})
                    </p>
                  </div>
                  <label
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer ${
                      galleryPhotos.filter((g) => !g.isAutoDefault).length >=
                      VALIDATION_LIMITS.productGalleryMax
                        ? 'opacity-50 pointer-events-none'
                        : ''
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Photos (Max 6)</span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,image/*"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        if (files.length === 0) return;
                        try {
                          const currentNonDefault = galleryPhotos.filter((g) => !g.isAutoDefault);
                          const remainingSlots =
                            VALIDATION_LIMITS.productGalleryMax - currentNonDefault.length;
                          if (remainingSlots <= 0) {
                            setProductMediaNotice(
                              'Maximum 6 photos allowed per perfume. Remove a photo first to add another.'
                            );
                            return;
                          }
                          const chosenFiles = files.slice(0, remainingSlots);
                          const compressedList = await Promise.all(
                            chosenFiles.map((f, idx) =>
                              compressImageToCloudPayload(f, 800).then((compressed) => ({
                                key: `pending_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                                url: compressed.dataUrl,
                                pending: compressed,
                              }))
                            )
                          );
                          const nextGallery = [...currentNonDefault, ...compressedList].slice(
                            0,
                            VALIDATION_LIMITS.productGalleryMax
                          );
                          setGalleryPhotos(nextGallery);
                          const skippedCount = files.length - chosenFiles.length;
                          setProductMediaNotice(
                            skippedCount > 0
                              ? `${compressedList.length} photo(s) added (${skippedCount} extra skipped, max 6). Click "Save Product" to publish!`
                              : `${compressedList.length} photo(s) added (${nextGallery.length}/6)! Click "Save Product" to publish.`
                          );
                        } catch (err) {
                          setProductMediaNotice(
                            err instanceof Error
                              ? err.message
                              : 'Could not read selected image file. Please try JPG or PNG.'
                          );
                        } finally {
                          e.target.value = '';
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Gallery Grid */}
                <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {galleryPhotos.map((item, idx) => {
                    const previewSrc = item.pending?.dataUrl || resolveProductImage(item.url, mediaMap);
                    return (
                      <div
                        key={item.key}
                        className={`relative overflow-hidden rounded-lg border bg-[#191617] ${
                          idx === 0 ? 'border-[#D4AF37]' : 'border-[#D4AF37]/20'
                        }`}
                      >
                        <div className="aspect-square w-full overflow-hidden">
                          <img
                            src={previewSrc}
                            alt={`Perfume photo ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              if (!e.currentTarget.src.endsWith(BRAND_ASSETS.edpBottle)) {
                                e.currentTarget.src = BRAND_ASSETS.edpBottle;
                              }
                            }}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <span className="absolute top-1 left-1 rounded bg-[#080708]/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#E6C453]">
                          {idx === 0 ? 'Main' : `#${idx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = galleryPhotos.filter((g) => g.key !== item.key);
                            setGalleryPhotos(next);
                          }}
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/80 text-[11px] font-bold text-[#F87171] hover:bg-[#F87171] hover:text-black cursor-pointer"
                          aria-label={`Remove photo ${idx + 1}`}
                        >
                          ×
                        </button>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const reordered = [
                                item,
                                ...galleryPhotos.filter((g) => g.key !== item.key),
                              ];
                              setGalleryPhotos(reordered);
                            }}
                            className="w-full border-t border-[#D4AF37]/15 bg-[#121011] py-1 text-[10px] font-semibold text-[#FAF6EE]/80 hover:text-[#E6C453] cursor-pointer"
                          >
                            Set Main
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Optional Preset or HTTPS Image URL */}
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select
                    value=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const currentNonDefault = galleryPhotos.filter((g) => !g.isAutoDefault);
                      if (currentNonDefault.length >= VALIDATION_LIMITS.productGalleryMax) {
                        setProductMediaNotice('Max 6 photos reached. Remove one first.');
                        return;
                      }
                      setGalleryPhotos([
                        ...currentNonDefault,
                        { key: `preset_${Date.now()}`, url: val },
                      ]);
                    }}
                    className="min-h-[36px] rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-2.5 py-1.5 text-xs"
                  >
                    <option value="">+ Add Brand Preset Pic...</option>
                    <option value={BRAND_ASSETS.edpBottle}>Amber Gold Crown 30ML</option>
                    <option value={BRAND_ASSETS.coolWaterBottle}>Cool Water 30ML</option>
                    <option value={BRAND_ASSETS.hero}>Royal Atelier Bottle</option>
                    <option value={BRAND_ASSETS.craft}>Oud & Botanicals</option>
                  </select>

                  <div className="flex flex-1 gap-2">
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.imageUrlMax}
                      value={galleryUrlInput}
                      onChange={(e) => setGalleryUrlInput(e.target.value)}
                      placeholder="Or paste HTTPS image URL & click Add..."
                      className="min-h-[36px] flex-1 rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-1.5 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = galleryUrlInput.trim().slice(0, VALIDATION_LIMITS.imageUrlMax);
                        if (!clean) return;
                        const currentNonDefault = galleryPhotos.filter((g) => !g.isAutoDefault);
                        if (currentNonDefault.length >= VALIDATION_LIMITS.productGalleryMax) {
                          setProductMediaNotice('Max 6 photos reached. Remove one first.');
                          return;
                        }
                        setGalleryPhotos([
                          ...currentNonDefault,
                          { key: `url_${Date.now()}`, url: clean },
                        ]);
                        setGalleryUrlInput('');
                      }}
                      className="rounded-lg border border-[#D4AF37]/30 bg-[#191617] px-3 py-1.5 text-xs font-semibold text-[#E6C453] hover:border-[#D4AF37] cursor-pointer"
                    >
                      Add URL
                    </button>
                  </div>
                </div>
              </div>

              {/* Perfume Video Upload / YouTube URL */}
              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-4 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#FAF6EE]">
                    Perfume Video (Optional — Shows on Product Card & Details)
                  </p>
                  {editingProduct.videoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditingProduct({ ...editingProduct, videoUrl: '' })}
                      className="text-[11px] font-semibold text-[#F87171] hover:underline cursor-pointer"
                    >
                      Remove Video
                    </button>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#191617] px-3.5 py-1.5 text-xs font-semibold text-[#E6C453] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer">
                    {uploadingMedia === 'video' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Film className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {uploadingMedia === 'video'
                        ? videoUploadStatus || 'Uploading to Cloud...'
                        : 'Upload Video from Phone / PC'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const url = await uploadPermanentCloudVideo(file, 'prodvid');
                          setEditingProduct((prev) => (prev ? { ...prev, videoUrl: url } : prev));
                          setProductMediaNotice(
                            'Video permanently saved in cloud! Click "Save Product" to publish.'
                          );
                        } catch (err) {
                          setProductMediaNotice(
                            err instanceof Error ? err.message : 'Video upload failed.'
                          );
                        } finally {
                          e.target.value = '';
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] text-[#FAF6EE]/55">
                    MP4/WebM/MOV (max 9.5 MB cloud, auto-compressed) or paste YouTube link
                  </span>
                </div>

                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.adVideoUrlMax}
                  value={editingProduct.videoUrl || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, videoUrl: e.target.value })
                  }
                  placeholder="Or paste YouTube / Shorts / MP4 video link..."
                  className="mt-2 min-h-[38px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#191617] px-3 py-1.5 font-mono text-xs"
                />

                {isLegacyEphemeralUploadUrl(editingProduct.videoUrl) && (
                  <p className="mt-2 rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3 py-2 text-[11px] text-[#FBBF24]">
                    This product uses an older temporary link that resets on server updates. Re-upload your video above once to store it permanently in cloud.
                  </p>
                )}

                {editingProduct.videoUrl && isSafeMediaUrl(editingProduct.videoUrl) && (
                  <div className="mt-3 aspect-video max-h-48 w-full overflow-hidden rounded-lg bg-[#080708]">
                    <SmartVideoPlayer
                      src={editingProduct.videoUrl}
                      title="Product video preview"
                      className="h-full w-full object-contain"
                      isAdminPreview
                    />
                  </div>
                )}

                {productMediaNotice && (
                  <p className="mt-2 text-xs font-medium text-[#E6C453]">{productMediaNotice}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#FAF6EE]">Description</label>
                <textarea
                  rows={3}
                  required
                  maxLength={VALIDATION_LIMITS.productDescriptionMax}
                  value={editingProduct.description || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Top Notes</label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.noteMax}
                  value={editingProduct.notesTop || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, notesTop: e.target.value })
                  }
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Heart Notes</label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.noteMax}
                  value={editingProduct.notesHeart || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, notesHeart: e.target.value })
                  }
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Base Notes</label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.noteMax}
                  value={editingProduct.notesBase || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, notesBase: e.target.value })
                  }
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-center gap-4 pt-4">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.isActive !== false}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isActive: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#D4AF37]"
                  />
                  <span>Visible on Storefront</span>
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setGalleryPhotos([]);
                  setGalleryUrlInput('');
                  setProductMediaNotice('');
                }}
                className="rounded-lg border border-[#D4AF37]/20 px-4 py-2 text-xs font-semibold text-[#FAF6EE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingId !== null || uploadingMedia !== null}
                className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
              >
                {savingId ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ORDER MANUAL OVERRIDE */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveOrderOverride}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D4AF37]/20 bg-[#191617] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                Manage Order {editingOrder.orderCode}
              </h2>
              <span className="font-mono text-xs font-semibold text-[#E6C453]">
                Rs. {editingOrder.totalAmount.toLocaleString()}
              </span>
            </div>

            <div className="mt-4 rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-4 text-xs">
              <p className="font-semibold text-[#FAF6EE]">
                {editingOrder.customerName} · {editingOrder.phone}
              </p>
              <p className="mt-1 text-[#FAF6EE]/70">
                {editingOrder.address}, {editingOrder.city}
              </p>
              {editingOrder.paymentReference && (
                <p className="mt-1 font-mono text-[#E6C453]">
                  Payment Ref: {editingOrder.paymentReference}
                </p>
              )}
              {editingOrder.aiDecision?.adminSummary && (
                <p className="mt-2 border-t border-[#D4AF37]/20 pt-2 text-[#FAF6EE]/80">
                  <strong>AI Assessment ({editingOrder.aiDecision.riskLevel}):</strong>{' '}
                  {editingOrder.aiDecision.adminSummary}
                </p>
              )}
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Order Status (Manual Override)
                </label>
                <select
                  value={editOrderStatus}
                  onChange={(e) => setEditOrderStatus(e.target.value as OrderStatus)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-xs"
                >
                  <option value="pending_verification">Pending Verification</option>
                  <option value="ai_confirmed">AI Confirmed</option>
                  <option value="packed">Packed at Atelier</option>
                  <option value="dispatched">Dispatched via Courier</option>
                  <option value="out_for_delivery">Out for Delivery</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Payment Status
                </label>
                <select
                  value={editPaymentStatus}
                  onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-xs"
                >
                  <option value="unpaid_cod">Unpaid (COD)</option>
                  <option value="pending_verification">Pending Receipt Verification</option>
                  <option value="verified_paid">Verified Paid</option>
                  <option value="flagged">Flagged for Review</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Budget Doorstep Courier
                </label>
                <select
                  value={editCourier}
                  onChange={(e) => setEditCourier(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-xs"
                >
                  <option value="PostEx COD">PostEx COD (~Rs. 160–190 · Home Pickup)</option>
                  <option value="Call Courier">Call Courier (~Rs. 150–175 · Home Pickup)</option>
                  <option value="Trax Logistics">Trax Logistics (~Rs. 170–195 · Home Pickup)</option>
                  <option value="Leopards Courier">Leopards Courier (~Rs. 180–210 · Home Pickup)</option>
                  <option value="TCS Express">TCS Express</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Courier Tracking / CN Number
                </label>
                <input
                  type="text"
                  value={editTrackingNo}
                  onChange={(e) => setEditTrackingNo(e.target.value)}
                  placeholder="e.g. PEX-7729104"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 font-mono text-xs"
                />
              </div>

              <div className="sm:col-span-2 rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={bookingCourier}
                    onClick={handleBookCourierPickup}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#191617] px-3.5 py-1.5 text-xs font-semibold text-[#E6C453] hover:bg-[#D4AF37] hover:text-[#080708] disabled:opacity-50 cursor-pointer"
                  >
                    {bookingCourier ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {bookingCourier ? 'Requesting Pickup...' : 'Request Home Pickup'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyPickupSlip}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/20 px-3 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#D4AF37] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Pickup Slip</span>
                  </button>
                </div>

                {courierNotice && (
                  <p className="mt-2.5 text-[11px] leading-relaxed text-[#FAF6EE]/80">
                    {courierNotice.text}{' '}
                    {courierNotice.portalUrl && (
                      <a
                        href={courierNotice.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#E6C453] underline"
                      >
                        Open Courier Portal
                      </a>
                    )}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#FAF6EE]">Admin Notes</label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.adminNotesMax}
                  value={editAdminNotes}
                  onChange={(e) => setEditAdminNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="rounded-lg border border-[#D4AF37]/20 px-4 py-2 text-xs font-semibold text-[#FAF6EE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingId !== null}
                className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
              >
                {savingId ? 'Updating...' : 'Save Override & Notify Tracker'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: AD VIDEO CREATE / EDIT */}
      {editingAd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveAdVideo}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D4AF37]/20 bg-[#191617] p-6 shadow-2xl"
          >
            <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
              {isNewAd ? 'Add Public Ad Video' : 'Edit Ad Video'}
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">Campaign Title</label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.adTitleMax}
                  value={editingAd.title || ''}
                  onChange={(e) => setEditingAd({ ...editingAd, title: e.target.value })}
                  placeholder="e.g. UMR PERFUME Eid Campaign Film"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Caption (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.adCaptionMax}
                  value={editingAd.caption || ''}
                  onChange={(e) => setEditingAd({ ...editingAd, caption: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">
                  Upload MP4/WebM Video OR Paste URL
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#121011] px-3 py-1.5 text-xs font-semibold text-[#E6C453] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer">
                    {uploadingMedia === 'video' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {uploadingMedia === 'video'
                        ? videoUploadStatus || 'Uploading to Cloud...'
                        : 'Upload Video File'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const url = await uploadPermanentCloudVideo(file, 'advid');
                          setEditingAd((prev) => (prev ? { ...prev, videoUrl: url } : prev));
                          setFeedbackBanner(
                            'Campaign video permanently saved to cloud! Click "Save Ad Video" to publish.'
                          );
                        } catch (err) {
                          setFeedbackBanner(
                            err instanceof Error ? err.message : 'Video upload failed.'
                          );
                        } finally {
                          e.target.value = '';
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] text-[#FAF6EE]/55">
                    Max 9.5 MB cloud (auto-compressed) or YouTube link
                  </span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.adVideoUrlMax}
                  value={editingAd.videoUrl || ''}
                  onChange={(e) => setEditingAd({ ...editingAd, videoUrl: e.target.value })}
                  placeholder="/ads/umr-edp-campaign.mp4 or https://youtube.com/watch?v=..."
                  className="mt-2 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 font-mono text-xs"
                />
                {isLegacyEphemeralUploadUrl(editingAd.videoUrl) && (
                  <p className="mt-2 rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3 py-2 text-[11px] text-[#FBBF24]">
                    Old temporary video link expired on server restart — please re-upload above once to save permanently in cloud.
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#FAF6EE]">
                    Poster Thumbnail
                  </label>
                  <select
                    value={editingAd.posterUrl || BRAND_ASSETS.hero}
                    onChange={(e) => setEditingAd({ ...editingAd, posterUrl: e.target.value })}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-xs"
                  >
                    <option value={BRAND_ASSETS.hero}>Royal Atelier Hero</option>
                    <option value={BRAND_ASSETS.edpBottle}>Amber Gold Crown 30ML</option>
                    <option value={BRAND_ASSETS.coolWaterBottle}>Cool Water 30ML</option>
                    <option value={BRAND_ASSETS.craft}>Oud & Botanicals</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#FAF6EE]">
                    Link to Product
                  </label>
                  <select
                    value={editingAd.productId || ''}
                    onChange={(e) => setEditingAd({ ...editingAd, productId: e.target.value })}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-2 text-xs"
                  >
                    <option value="">None</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingAd.isActive !== false}
                    onChange={(e) => setEditingAd({ ...editingAd, isActive: e.target.checked })}
                    className="h-4 w-4 accent-[#D4AF37]"
                  />
                  <span>Show Publicly on Storefront</span>
                </label>

                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[#FAF6EE]">Order:</span>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={editingAd.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditingAd({ ...editingAd, sortOrder: Number(e.target.value) })
                    }
                    className="w-16 rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-2 py-1 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingAd(null)}
                className="rounded-lg border border-[#D4AF37]/20 px-4 py-2 text-xs font-semibold text-[#FAF6EE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingId !== null || uploadingMedia !== null}
                className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
              >
                {savingId ? 'Saving...' : 'Save Ad Video'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: SCREENSHOT-READY PARCEL SHIPPING LABEL & 1-TAP WHATSAPP RIDER */}
      {labelOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#D4AF37]/20 bg-[#191617] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
              <div>
                <p className="text-[11px] font-semibold text-[#E6C453]">UMR PERFUME PARCEL SLIP</p>
                <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                  {labelOrder.orderCode}
                </h2>
              </div>
              <span className="rounded-md bg-[#D4AF37] px-2.5 py-1 font-mono text-xs font-bold text-[#080708]">
                {labelOrder.paymentMethod === 'COD'
                  ? `COD: Rs. ${labelOrder.totalAmount.toLocaleString()}`
                  : 'PAID ONLINE'}
              </span>
            </div>

            <div className="mt-4 space-y-3 rounded-xl border border-dashed border-[#D4AF37]/20 bg-[#121011] p-4 text-xs">
              <div>
                <p className="text-[10px] font-semibold uppercase text-[#FAF6EE]/50">
                  Deliver To (Customer)
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#FAF6EE]">{labelOrder.customerName}</p>
                <p className="font-mono font-semibold text-[#E6C453]">{labelOrder.phone}</p>
                <p className="mt-1 text-[#FAF6EE]/85">
                  {labelOrder.address}, <strong>{labelOrder.city}</strong>
                </p>
              </div>

              <div className="border-t border-[#D4AF37]/20 pt-2.5">
                <p className="text-[10px] font-semibold uppercase text-[#FAF6EE]/50">
                  Parcel Contents (~0.3 kg Fragile Glass)
                </p>
                <p className="mt-0.5 font-medium text-[#FAF6EE]">
                  {labelOrder.items.map((i) => `${i.title} ×${i.qty}`).join(', ')}
                </p>
                <p className="mt-1 text-[11px] text-[#FAF6EE]/65">
                  Courier: {labelOrder.courier}
                  {labelOrder.trackingNumber ? ` · CN: ${labelOrder.trackingNumber}` : ''}
                </p>
              </div>

              <div className="border-t border-[#D4AF37]/20 pt-2.5">
                <p className="text-[10px] font-semibold uppercase text-[#FAF6EE]/50">
                  Pickup From (Sender)
                </p>
                <p className="mt-0.5 font-semibold text-[#FAF6EE]">
                  UMR PERFUME · {settings.founderName || 'Umar Khaskheli'}
                </p>
                <p className="text-[#FAF6EE]/75">
                  {settings.pickupAddress || 'Save your pickup address in Settings'},{' '}
                  {settings.pickupCity || 'Karachi'}
                </p>
                {settings.pickupPhone && (
                  <p className="font-mono text-[#FAF6EE]/75">{settings.pickupPhone}</p>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-2.5">
              <a
                href={buildRiderWhatsAppHref(labelOrder)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Send Pickup Details to Rider on WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={async () => {
                  const codAmt =
                    labelOrder.paymentMethod === 'COD' ? labelOrder.totalAmount : 0;
                  const txt = `UMR PERFUME (${labelOrder.orderCode})\nTO: ${labelOrder.customerName} | ${labelOrder.phone}\nADDRESS: ${labelOrder.address}, ${labelOrder.city}\nITEMS: ${labelOrder.items.map((i) => `${i.title} x${i.qty}`).join(', ')}\nCOD: Rs. ${codAmt.toLocaleString()}\nFROM: ${settings.pickupAddress || 'Atelier'}, ${settings.pickupCity || 'Karachi'} (${settings.pickupPhone || ''})`;
                  try {
                    await navigator.clipboard.writeText(txt);
                    setFeedbackBanner('Parcel label text copied!');
                  } catch {
                    setFeedbackBanner('Screenshot this label or use WhatsApp button.');
                  }
                }}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-4 py-2 text-xs font-semibold text-[#FAF6EE] hover:border-[#D4AF37] cursor-pointer"
              >
                <Copy className="h-4 w-4" />
                <span>Copy Label Text</span>
              </button>

              <button
                type="button"
                onClick={() => setLabelOrder(null)}
                className="mt-1 w-full rounded-lg py-2 text-xs font-semibold text-[#FAF6EE]/65 hover:text-[#FAF6EE] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
