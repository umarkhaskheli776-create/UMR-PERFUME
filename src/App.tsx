import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import { AdminDashboardView } from './components/AdminDashboardView';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { ConciergeView } from './components/ConciergeView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type ActiveView } from './components/Navbar';
import { PoliciesView } from './components/PoliciesView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { PromoSplashModal } from './components/PromoSplashModal';
import { OfflineIndicator } from './components/PWAControls';
import { StorefrontView, type PolicyTab } from './components/StorefrontView';
import { TrackOrderView } from './components/TrackOrderView';
import {
  BRAND_ASSETS,
  DEFAULT_AD_VIDEOS,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
  PROMO_CAMPAIGN_SLIDES,
  type PromoSlide,
} from './data/defaults';
import {
  auth,
  db,
  handleFirestoreError,
  isFounderUser,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import { isOwnerAccountEmail, setOwnerDeviceExcluded, trackAppView } from './lib/analytics';
import { resolveMediaUrl } from './lib/media';
import type { AdVideo, CartItem, Language, Product, StoreSettings } from './types';

function getInitialPolicyState(): { view: ActiveView; tab: PolicyTab } {
  if (typeof window === 'undefined') return { view: 'shop', tab: 'privacy' };
  const path = window.location.pathname.toLowerCase();
  const q = new URLSearchParams(window.location.search).get('policy')?.toLowerCase();
  if (path.includes('privacy') || q === 'privacy') return { view: 'policies', tab: 'privacy' };
  if (path.includes('terms') || q === 'terms') return { view: 'policies', tab: 'terms' };
  if (path.includes('shipping') || q === 'shipping') return { view: 'policies', tab: 'shipping' };
  if (path.includes('return') || q === 'returns') return { view: 'policies', tab: 'returns' };
  if (path.includes('policies') || path.includes('policy')) return { view: 'policies', tab: 'privacy' };
  return { view: 'shop', tab: 'privacy' };
}

function MainApp() {
  const initialRoute = getInitialPolicyState();
  const [activeView, setActiveView] = useState<ActiveView>(initialRoute.view);
  const [policyTab, setPolicyTab] = useState<PolicyTab>(initialRoute.tab);
  const [showPromoSplash, setShowPromoSplash] = useState(initialRoute.view === 'shop');
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('umr_lang') as Language | null;
      if (saved && ['en', 'ur', 'sd', 'roman'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [hasCloudProducts, setHasCloudProducts] = useState(false);
  const [adVideos, setAdVideos] = useState<AdVideo[]>(DEFAULT_AD_VIDEOS);
  const [hasCloudAdVideos, setHasCloudAdVideos] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [resolvedLogoUrl, setResolvedLogoUrl] = useState<string>(() => {
    try {
      const ver = localStorage.getItem('umr_logo_version');
      if (ver === '2026-12-09-crown') {
        return localStorage.getItem('umr_cached_logo') || BRAND_ASSETS.logo;
      }
    } catch {
      // ignore
    }
    return BRAND_ASSETS.logo;
  });

  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedProductTab, setSelectedProductTab] = useState<'photo' | 'video'>('photo');
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('umr_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [trackCodeParam, setTrackCodeParam] = useState('');
  const [analyticsTick, setAnalyticsTick] = useState(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('umr_lang', language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem('umr_cart', JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  const loadStoreData = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const prodSnap = await getDocs(query(collection(db, 'products'), limit(50)));
      const nextMediaMap: Record<string, string> = {};
      const cloudMediaIds = new Set<string>();

      if (!prodSnap.empty) {
        const prodList = prodSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        setProducts(prodList);
        setHasCloudProducts(true);

        prodList.forEach((p) => {
          if (p.imageUrl?.startsWith('cloud:')) {
            cloudMediaIds.add(p.imageUrl.slice(6));
          }
          if (Array.isArray(p.imageUrls)) {
            p.imageUrls.forEach((u) => {
              if (typeof u === 'string' && u.startsWith('cloud:')) {
                cloudMediaIds.add(u.slice(6));
              }
            });
          }
        });
      } else {
        setProducts(DEFAULT_PRODUCTS);
        setHasCloudProducts(false);
      }

      const adSnap = await getDocs(query(collection(db, 'ad_videos'), limit(30)));
      if (!adSnap.empty) {
        const loadedAds = adSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdVideo, 'id'>),
        }));
        setAdVideos(loadedAds);
        setHasCloudAdVideos(true);
        loadedAds.forEach((ad) => {
          if (ad.posterUrl?.startsWith('cloud:')) {
            cloudMediaIds.add(ad.posterUrl.slice(6));
          }
        });
      } else {
        setAdVideos(DEFAULT_AD_VIDEOS);
        setHasCloudAdVideos(false);
      }

      if (cloudMediaIds.size > 0) {
        await Promise.all(
          Array.from(cloudMediaIds).map(async (mediaId) => {
            try {
              const mSnap = await getDoc(doc(db, 'brand_media', mediaId));
              if (mSnap.exists()) {
                const data = mSnap.data() as { dataUrl?: string };
                if (data.dataUrl) {
                  nextMediaMap[mediaId] = data.dataUrl;
                }
              }
            } catch {
              // ignore individual media read errors
            }
          })
        );
      }
      setMediaMap(nextMediaMap);

      const settingsSnap = await getDoc(doc(db, 'store_settings', 'main'));
      if (settingsSnap.exists()) {
        const raw = settingsSnap.data() as StoreSettings;
        const cleanPlaceholder = (val?: string) =>
          val && !val.includes('Configure in Admin') ? val.trim() : '';

        const loadedSettings: StoreSettings = {
          ...DEFAULT_STORE_SETTINGS,
          ...raw,
          easypaisaNumber:
            cleanPlaceholder(raw.easypaisaNumber) || DEFAULT_STORE_SETTINGS.easypaisaNumber,
          jazzcashNumber: cleanPlaceholder(raw.jazzcashNumber),
          bankIban: cleanPlaceholder(raw.bankIban),
          pickupCity: raw.pickupCity?.trim() || DEFAULT_STORE_SETTINGS.pickupCity,
          pickupAddress: raw.pickupAddress?.trim() || DEFAULT_STORE_SETTINGS.pickupAddress,
          pickupPhone: raw.pickupPhone?.trim() || DEFAULT_STORE_SETTINGS.pickupPhone,
        };
        setSettings(loadedSettings);

        const LEGACY_DEFAULT_LOGO = '/src/assets/images/umr_brand_crown_logo_1796727176515.jpg';
        const LOGO_CUTOFF_MS = Date.UTC(2026, 11, 9, 9, 14, 0);
        let nextLogo = loadedSettings.logoUrl || BRAND_ASSETS.logo;
        if (nextLogo === LEGACY_DEFAULT_LOGO || nextLogo.startsWith('/uploads/')) {
          nextLogo = BRAND_ASSETS.logo;
        } else if (nextLogo === 'cloud:custom_logo') {
          try {
            const mediaSnap = await getDoc(doc(db, 'brand_media', 'custom_logo'));
            if (mediaSnap.exists()) {
              const mediaData = mediaSnap.data() as {
                dataUrl?: string;
                updatedAt?: { toMillis?: () => number };
              };
              const updatedMs = mediaData.updatedAt?.toMillis?.() ?? 0;
              if (mediaData.dataUrl && updatedMs > LOGO_CUTOFF_MS) {
                nextLogo = mediaData.dataUrl;
              } else {
                nextLogo = BRAND_ASSETS.logo;
              }
            } else {
              nextLogo = BRAND_ASSETS.logo;
            }
          } catch {
            nextLogo = BRAND_ASSETS.logo;
          }
        }
        setResolvedLogoUrl(nextLogo);
        try {
          localStorage.setItem('umr_logo_version', '2026-12-09-crown');
          localStorage.setItem('umr_cached_logo', nextLogo);
        } catch {
          // ignore storage quota
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'products');
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    if (isFounderUser(user) || isOwnerAccountEmail(user?.email)) {
      setOwnerDeviceExcluded(true);
    }
  }, [user]);

  useEffect(() => {
    if (authReady) {
      loadStoreData();
      trackAppView({
        userEmail: user?.email,
        isFounder: isFounderUser(user),
      })
        .then((recorded) => {
          if (recorded) {
            setAnalyticsTick((n) => n + 1);
          }
        })
        .catch(() => {
          // never block storefront on analytics failure
        });
    }
  }, [authReady, loadStoreData, user]);

  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const ensureMeta = (attr: 'property' | 'name', key: string, content: string) => {
      let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.content = content;
    };

    ensureMeta('property', 'og:url', canonicalUrl);
    ensureMeta('property', 'og:image', `${window.location.origin}/pwa-512x512.png`);
    ensureMeta('name', 'twitter:image', `${window.location.origin}/pwa-512x512.png`);
  }, [activeView, policyTab]);

  useEffect(() => {
    if (!resolvedLogoUrl || resolvedLogoUrl === BRAND_ASSETS.logo) return;
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconLink) {
      iconLink.href = resolvedLogoUrl;
    }
  }, [resolvedLogoUrl]);

  // Combine founder-uploaded cloud promo pic slides (videoUrl === 'image:promo') with official defaults
  const promoSlides: PromoSlide[] = useMemo(() => {
    const customSlides: PromoSlide[] = adVideos
      .filter((a) => a.isActive !== false && a.videoUrl.startsWith('image:') && a.posterUrl)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: a.caption || 'UMR PERFUME Exclusive Campaign',
        imageUrl: resolveMediaUrl(a.posterUrl, mediaMap, BRAND_ASSETS.hero),
        cropClass: 'object-cover object-center',
        productId: a.productId,
      }));
    return [...customSlides, ...PROMO_CAMPAIGN_SLIDES];
  }, [adVideos, mediaMap]);

  const handleNavigate = (view: ActiveView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'shop' && sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (product: Product, qty = 1, openDrawer = false) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, product, qty: Math.min(product.stock || 99, item.qty + qty) }
            : item
        );
      }
      return [...prev, { product, qty }];
    });
    if (openDrawer) setCartOpen(true);
  };

  const handleUpdateQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, qty } : i))
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const isFounder = isFounderUser(user);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign in cancelled or failed:', err);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  return (
    <div className="min-h-screen bg-[#080708] text-[#FAF6EE]">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        language={language}
        logoUrl={resolvedLogoUrl}
      />

      <main>
        {activeView === 'shop' && (
          <StorefrontView
            products={products}
            adVideos={adVideos}
            promoSlides={promoSlides}
            logoUrl={resolvedLogoUrl}
            mediaMap={mediaMap}
            loading={loadingProducts}
            language={language}
            onChangeLanguage={setLanguage}
            user={user}
            isFounder={isFounder}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSelectProduct={(p, initialTab = 'photo') => {
              setSelectedProductTab(initialTab);
              setSelectedProduct(p);
            }}
            onAddToCart={(p, open) => handleAddToCart(p, 1, open)}
            onGoToTrack={() => handleNavigate('track')}
            onGoToConcierge={() => handleNavigate('concierge')}
            onOpenPromoGallery={() => setShowPromoSplash(true)}
            onOpenPolicy={(tab) => {
              setPolicyTab(tab);
              handleNavigate('policies');
            }}
            launchDate={settings.launchDate}
            announcementText={settings.announcementText}
          />
        )}

        {activeView === 'track' && (
          <TrackOrderView
            initialCode={trackCodeParam}
            language={language}
            user={user}
            onSignIn={handleSignIn}
          />
        )}

        {activeView === 'concierge' && (
          <ConciergeView language={language} products={products} settings={settings} />
        )}

        {activeView === 'policies' && (
          <PoliciesView
            activeTab={policyTab}
            onSelectTab={setPolicyTab}
            onBackToStore={() => handleNavigate('shop')}
            settings={settings}
            language={language}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboardView
            user={user}
            isFounder={isFounder}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            products={products}
            hasCloudProducts={hasCloudProducts}
            adVideos={adVideos}
            hasCloudAdVideos={hasCloudAdVideos}
            settings={settings}
            resolvedLogoUrl={resolvedLogoUrl}
            mediaMap={mediaMap}
            onRefreshData={loadStoreData}
            language={language}
            analyticsTick={analyticsTick}
          />
        )}
      </main>

      <PromoSplashModal
        open={showPromoSplash && activeView === 'shop'}
        slides={promoSlides}
        logoUrl={resolvedLogoUrl}
        onClose={() => setShowPromoSplash(false)}
        onShopProduct={(productId) => {
          setShowPromoSplash(false);
          const match = productId ? products.find((p) => p.id === productId) : products[0];
          if (match) {
            setSelectedProductTab('photo');
            setSelectedProduct(match);
          } else {
            handleNavigate('shop', 'collection');
          }
        }}
      />

      <ProductDetailModal
        product={selectedProduct}
        initialMediaTab={selectedProductTab}
        mediaMap={mediaMap}
        language={language}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(p, qty, open) => handleAddToCart(p, qty, open)}
      />

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        mediaMap={mediaMap}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        settings={settings}
        language={language}
        onOrderComplete={(code) => {
          setTrackCodeParam(code);
          setActiveView('track');
        }}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
