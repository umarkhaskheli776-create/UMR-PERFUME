import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Film,
  Images,
  Play,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BRAND_ASSETS, type PromoSlide } from '../data/defaults';
import { isRTL, LANGUAGE_LABELS, TRANSLATIONS } from '../data/translations';
import { isSafeMediaUrl, resolveProductImage } from '../lib/media';
import { getPublicStoreUrl, shareOrCopyStoreLink } from '../lib/share';
import type { AdVideo, Language, Product } from '../types';
import { PWAInstallButton } from './PWAControls';
import { SmartVideoPlayer } from './SmartVideoPlayer';

export type PolicyTab = 'privacy' | 'terms' | 'shipping' | 'returns';

interface StorefrontViewProps {
  products: Product[];
  adVideos: AdVideo[];
  promoSlides: PromoSlide[];
  logoUrl?: string;
  mediaMap: Record<string, string>;
  loading: boolean;
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  user: User | null;
  isFounder: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onSelectProduct: (product: Product, initialTab?: 'photo' | 'video') => void;
  onAddToCart: (product: Product, openDrawer?: boolean) => void;
  onGoToTrack: () => void;
  onGoToConcierge: () => void;
  onOpenPromoGallery: () => void;
  onOpenPolicy: (tab: PolicyTab) => void;
  launchDate: string;
  announcementText?: string;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  products,
  adVideos,
  promoSlides,
  logoUrl,
  mediaMap,
  loading,
  language,
  onChangeLanguage,
  user,
  isFounder,
  onSignIn,
  onSignOut,
  onSelectProduct,
  onAddToCart,
  onGoToTrack,
  onGoToConcierge,
  onOpenPromoGallery,
  onOpenPolicy,
  launchDate,
  announcementText,
}) => {
  const t = TRANSLATIONS[language];
  const rtl = isRTL(language);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [storeShared, setStoreShared] = useState(false);

  const handleShareStore = async () => {
    const storeUrl = getPublicStoreUrl();
    const res = await shareOrCopyStoreLink({
      title: 'UMR PERFUME — Luxury Pakistani Fragrances',
      text: 'UMR PERFUME ki luxury 30ML fragrances dekhein — Eau de Parfum & Cool Water, poore Pakistan mein Cash on Delivery!',
      url: storeUrl,
    });
    if (res === 'copied' || res === 'shared') {
      setStoreShared(true);
      setTimeout(() => setStoreShared(false), 2500);
    }
  };

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products]
  );

  const activeVideoAds = useMemo(
    () =>
      adVideos
        .filter((a) => a.isActive !== false && !a.videoUrl.startsWith('image:') && isSafeMediaUrl(a.videoUrl))
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [adVideos]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['all', ...Array.from(set)];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const catMatch = selectedCategory === 'all' || p.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.notesTop || '').toLowerCase().includes(q) ||
        (p.notesHeart || '').toLowerCase().includes(q) ||
        (p.notesBase || '').toLowerCase().includes(q)
      );
    });
  }, [activeProducts, selectedCategory, searchQuery]);

  return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="pb-24 md:pb-12">
      {/* Section 1: Featured Fragrance Catalog (Starts immediately at top) */}
      <section id="collection" className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#FAF6EE] sm:text-4xl">
              {t.featuredHeading}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-[#FAF6EE]/70">
              {t.featuredSubheading}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#D4AF37]/70" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="min-h-[40px] w-full rounded-lg border border-[#D4AF37]/25 bg-[#121011] py-2 pr-3 pl-9 text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/45 focus:border-[#D4AF37] focus:outline-none sm:w-64"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#D4AF37]/20 bg-[#121011] p-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#D4AF37] text-[#080708]'
                      : 'text-[#FAF6EE]/70 hover:text-[#E6C453]'
                  }`}
                >
                  {cat === 'all' ? t.allCategories : cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3 lg:gap-8">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-[340px] animate-pulse rounded-xl border border-[#D4AF37]/15 bg-[#121011] sm:h-[460px]"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#D4AF37]/20 bg-[#121011] p-10 text-center">
            <p className="text-sm text-[#FAF6EE]/70">
              No fragrances match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSearchQuery('');
              }}
              className="mt-4 rounded-lg border border-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#E6C453] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3 lg:gap-8">
            {filteredProducts.map((product) => {
              const hasSale = product.salePrice > 0 && product.salePrice < product.price;
              const effectivePrice = hasSale ? product.salePrice : product.price;
              const savings = product.price - effectivePrice;
              const inStock = product.stock > 0;
              const photoCount = Array.from(
                new Set([product.imageUrl, ...(product.imageUrls || [])].filter(Boolean))
              ).length;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#121011] transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37]/50"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#080708]">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product, 'photo')}
                      className="h-full w-full text-left cursor-pointer"
                    >
                      <img
                        src={resolveProductImage(product.imageUrl, mediaMap)}
                        alt={product.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (!e.currentTarget.src.endsWith(BRAND_ASSETS.edpBottle)) {
                            e.currentTarget.src = BRAND_ASSETS.edpBottle;
                          }
                        }}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>
                    {photoCount > 1 && (
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product, 'photo')}
                        className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#080708]/80 px-2 py-1 text-[10px] font-semibold text-[#FAF6EE] backdrop-blur-xs hover:border-[#D4AF37] hover:text-[#E6C453] sm:top-3 sm:left-3 sm:px-2.5 sm:text-[11px] cursor-pointer"
                        aria-label={`View ${photoCount} photos of ${product.title}`}
                      >
                        <Images className="h-2.5 w-2.5 text-[#E6C453] sm:h-3 sm:w-3" />
                        <span>{photoCount} Pics</span>
                      </button>
                    )}
                    {product.videoUrl && isSafeMediaUrl(product.videoUrl) && (
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product, 'video')}
                        className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/50 bg-[#080708]/85 px-2 py-1 text-[10px] font-semibold text-[#E6C453] backdrop-blur-xs hover:bg-[#D4AF37] hover:text-[#080708] sm:top-3 sm:right-3 sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-[11px] cursor-pointer"
                        aria-label={`Watch video for ${product.title}`}
                      >
                        <Play className="h-2.5 w-2.5 fill-current sm:h-3 sm:w-3" />
                        <span>Video</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-3 sm:p-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#FAF6EE]/60 sm:gap-2 sm:text-xs">
                        <span className="truncate">{product.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{product.size}</span>
                        <span aria-hidden="true" className="hidden sm:inline">·</span>
                        <span className={`hidden sm:inline ${inStock ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
                          {inStock ? `${t.inStock} (${product.stock})` : t.outOfStock}
                        </span>
                      </div>

                      <h3 className="mt-1.5 font-display text-base font-semibold leading-snug text-[#FAF6EE] sm:mt-2 sm:text-2xl">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="line-clamp-2 text-left hover:text-[#E6C453] cursor-pointer"
                        >
                          {product.title}
                        </button>
                      </h3>

                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#FAF6EE]/70 sm:mt-2 sm:text-sm">
                        {product.description}
                      </p>

                      {product.notesTop && (
                        <p className="mt-2 hidden text-xs text-[#FAF6EE]/60 sm:mt-3 sm:block">
                          <span className="font-medium text-[#E6C453]">{t.topNotes}:</span>{' '}
                          {product.notesTop}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 border-t border-[#D4AF37]/15 pt-2.5 sm:mt-6 sm:pt-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-1.5 sm:gap-3">
                        <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums sm:gap-2.5">
                          <span className="font-mono text-sm font-semibold text-[#E6C453] sm:text-lg">
                            Rs. {effectivePrice.toLocaleString()}
                          </span>
                          {hasSale && (
                            <span className="font-mono text-[10px] text-[#FAF6EE]/45 line-through sm:text-xs">
                              Rs. {product.price.toLocaleString()}
                            </span>
                          )}
                        </div>
                        {hasSale && (
                          <span className="hidden text-xs font-medium text-[#D4AF37] tabular-nums sm:inline">
                            {t.saveAmount} Rs. {savings.toLocaleString()}
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:mt-4 sm:grid-cols-2 sm:gap-2.5">
                        <button
                          type="button"
                          disabled={!inStock}
                          onClick={() => onAddToCart(product, false)}
                          className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#191617] px-2.5 py-1.5 text-[11px] font-semibold text-[#FAF6EE] transition-colors hover:border-[#D4AF37] hover:text-[#E6C453] disabled:opacity-45 sm:min-h-[42px] sm:px-3 sm:py-2 sm:text-xs cursor-pointer"
                        >
                          <ShoppingBag className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                          <span className="truncate">{t.addToBag}</span>
                        </button>

                        <button
                          type="button"
                          disabled={!inStock}
                          onClick={() => onAddToCart(product, true)}
                          className="order-first inline-flex min-h-[36px] items-center justify-center rounded-lg bg-[#D4AF37] px-2.5 py-1.5 text-[11px] font-bold text-[#080708] transition-colors hover:bg-[#E6C453] disabled:opacity-45 sm:order-last sm:min-h-[42px] sm:px-3 sm:py-2 sm:text-xs cursor-pointer"
                        >
                          <span className="truncate">{t.orderNow}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Official Brand Campaign Lookbook & Promotional Films */}
      <section id="campaigns" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#E6C453]">
              Official Campaign Showcase
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-[#FAF6EE] sm:text-4xl">
              UMR PERFUME Lookbook & Brand Films
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenPromoGallery}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E6C453] underline-offset-4 hover:underline cursor-pointer"
          >
            <Film className="h-4 w-4 text-[#D4AF37]" />
            <span>View Fullscreen Ad Slides</span>
          </button>
        </div>

        {/* Campaign Photo Lookbook Grid */}
        {promoSlides.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-5">
            {promoSlides.map((slide) => (
              <button
                key={slide.id}
                type="button"
                onClick={onOpenPromoGallery}
                className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-[#D4AF37]/25 bg-[#121011] text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37] cursor-pointer"
              >
                <img
                  src={slide.imageUrl}
                  alt={slide.title}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full transition-transform duration-300 group-hover:scale-105 ${
                    slide.cropClass || 'object-cover object-center'
                  }`}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080708]/90 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3">
                  <p className="line-clamp-2 font-display text-lg font-semibold leading-snug text-[#FAF6EE]">
                    {slide.title}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#E6C453]">Tap to enlarge</p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Promotional Videos Grid */}
        {activeVideoAds.length > 0 && (
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {activeVideoAds.map((ad) => {
              const linkedProduct = ad.productId
                ? activeProducts.find((p) => p.id === ad.productId)
                : undefined;

              return (
                <div
                  key={ad.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#121011]"
                >
                  <div className="relative aspect-video w-full bg-[#080708]">
                    <SmartVideoPlayer
                      src={ad.videoUrl}
                      poster={ad.posterUrl || BRAND_ASSETS.hero}
                      title={ad.title}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                        {ad.title}
                      </h3>
                      {ad.caption && (
                        <p className="mt-1.5 text-sm leading-relaxed text-[#FAF6EE]/70">
                          {ad.caption}
                        </p>
                      )}
                    </div>

                    {linkedProduct && (
                      <div className="mt-4 flex items-center justify-between border-t border-[#D4AF37]/15 pt-3">
                        <span className="font-mono text-xs font-semibold text-[#E6C453] tabular-nums">
                          Rs.{' '}
                          {(linkedProduct.salePrice > 0 &&
                          linkedProduct.salePrice < linkedProduct.price
                            ? linkedProduct.salePrice
                            : linkedProduct.price
                          ).toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectProduct(linkedProduct)}
                          className="text-xs font-semibold text-[#E6C453] underline-offset-4 hover:underline cursor-pointer"
                        >
                          Shop Featured Scent →
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Compact Brand Strip (swapped up above footer) */}
      <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
        <div className="flex flex-col gap-2.5 rounded-xl border border-[#D4AF37]/25 bg-[#121011] px-3.5 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={logoUrl || BRAND_ASSETS.logo}
              alt="UMR PERFUME Brand Logo"
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (!e.currentTarget.src.endsWith(BRAND_ASSETS.logo)) {
                  e.currentTarget.src = BRAND_ASSETS.logo;
                }
              }}
              className="h-8 w-8 shrink-0 rounded-md border border-[#D4AF37]/40 object-cover"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h1 className="font-display text-sm font-semibold text-[#FAF6EE]">
                  {t.heroTitle}
                </h1>
                <span className="truncate text-[10px] font-medium text-[#E6C453]">
                  · {t.heroEyebrow}
                </span>
              </div>
              <p className="line-clamp-1 text-[11px] text-[#FAF6EE]/65">
                {t.heroSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0 shrink-0">
            <a
              href="#collection"
              className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-[#080708] transition-colors hover:bg-[#E6C453] whitespace-nowrap shrink-0"
            >
              <span>{t.heroCta}</span>
              <ArrowRight className="h-3 w-3" />
            </a>

            <button
              type="button"
              onClick={onOpenPromoGallery}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/35 bg-[#191617] px-2.5 py-1.5 text-[11px] font-medium text-[#E6C453] transition-colors hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Images className="h-3 w-3" />
              <span>Campaign Ads</span>
            </button>

            <button
              type="button"
              onClick={onGoToTrack}
              className="inline-flex items-center rounded-lg border border-[#FAF6EE]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#FAF6EE]/80 transition-colors hover:border-[#D4AF37]/50 hover:text-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.heroSecondaryCta}
            </button>

            <button
              type="button"
              onClick={onGoToConcierge}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/25 px-2.5 py-1.5 text-[11px] font-medium text-[#E6C453] transition-colors hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              <span>{t.navConcierge}</span>
            </button>

            <button
              type="button"
              onClick={handleShareStore}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/30 bg-[#191617] px-2.5 py-1.5 text-[11px] font-semibold text-[#FAF6EE]/90 transition-colors hover:border-[#D4AF37] hover:text-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {storeShared ? <Check className="h-3 w-3 text-[#34D399]" /> : <Share2 className="h-3 w-3 text-[#E6C453]" />}
              <span>{storeShared ? 'Copied!' : 'Share Store'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer with Value Strip, Language Bar, Launch & Policies */}
      <footer className="mx-auto mt-8 max-w-7xl border-t border-[#D4AF37]/20 px-4 py-6 text-xs text-[#FAF6EE]/60 sm:px-6">
        {/* Compact 4-Column Value Strip (swapped down into footer) */}
        <div className="grid grid-cols-2 gap-4 border-b border-[#D4AF37]/20 pb-5 lg:grid-cols-4">
          <div>
            <p className="text-xs font-semibold text-[#E6C453]">Nationwide Low-Cost COD</p>
            <p className="mt-1 text-sm font-medium text-[#FAF6EE]">
              PostEx, Call Courier &amp; Trax
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#E6C453]">Flexible Payments</p>
            <p className="mt-1 text-sm font-medium text-[#FAF6EE]">
              Cash on Delivery, Easypaisa &amp; Bank
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#E6C453]">AI-Managed Fulfillment</p>
            <p className="mt-1 text-sm font-medium text-[#FAF6EE]">
              Instant Verification &amp; Dispatch
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#E6C453]">Signature Concentration</p>
            <p className="mt-1 text-sm font-medium text-[#FAF6EE]">
              High-Longevity 30ML Bottles
            </p>
          </div>
        </div>

        {/* Bottom Language, Install App, Policies & Account Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/20 bg-[#121011] px-4 py-3">
          <div
            className="flex flex-wrap items-center gap-1 rounded-md border border-[#D4AF37]/25 bg-[#080708] p-0.5"
            role="group"
            aria-label="Language selector"
          >
            {(Object.keys(LANGUAGE_LABELS) as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => onChangeLanguage(lang)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === lang
                    ? 'bg-[#D4AF37] text-[#080708] font-semibold'
                    : 'text-[#FAF6EE]/70 hover:text-[#FAF6EE]'
                }`}
              >
                {LANGUAGE_LABELS[lang]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => onOpenPolicy('privacy')}
              className="text-[11px] font-medium text-[#FAF6EE]/80 hover:text-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Policies
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="max-w-[140px] truncate text-[11px] text-[#E6C453]">
                  {isFounder ? 'Founder · Umar' : user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-[11px] text-[#FAF6EE]/75 underline-offset-4 hover:text-[#E6C453] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.signOut}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#FAF6EE]/85 hover:text-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserIcon className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>{t.signInGoogle}</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#D4AF37]/20 bg-[#050405] px-4 py-3 text-center text-xs text-[#E6C453]/90">
          {announcementText || `Grand Launch ${launchDate} · Nationwide Delivery Across Pakistan`}
        </div>

        <div className="mt-6 flex flex-col justify-between gap-4 border-t border-[#D4AF37]/15 pt-5 md:flex-row md:items-center">
          <p>
            © {new Date().getFullYear()} UMR PERFUME · Founded by Umar Khaskheli · Pakistan
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => onOpenPolicy('privacy')}
              className="hover:text-[#E6C453] cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy('terms')}
              className="hover:text-[#E6C453] cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy('shipping')}
              className="hover:text-[#E6C453] cursor-pointer"
            >
              Shipping &amp; COD Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy('returns')}
              className="hover:text-[#E6C453] cursor-pointer"
            >
              Returns &amp; Authenticity
            </button>
            <button
              type="button"
              onClick={onOpenPromoGallery}
              className="hover:text-[#E6C453] cursor-pointer"
            >
              Campaign Ads
            </button>
            <button
              type="button"
              onClick={onGoToTrack}
              className="hover:text-[#E6C453] cursor-pointer"
            >
              {t.navTrack}
            </button>
            <button
              type="button"
              onClick={onGoToConcierge}
              className="hover:text-[#E6C453] cursor-pointer"
            >
              {t.navConcierge}
            </button>
            <button
              type="button"
              onClick={handleShareStore}
              className="font-semibold text-[#E6C453] hover:underline cursor-pointer"
            >
              {storeShared ? 'Store Link Copied!' : 'Share UMR PERFUME'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
