import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  X,
} from 'lucide-react';
import { BRAND_ASSETS } from '../data/defaults';
import { isRTL, TRANSLATIONS } from '../data/translations';
import { isSafeMediaUrl, resolveProductImage } from '../lib/media';
import { buildWhatsAppShareHref, getPublicStoreUrl, shareOrCopyStoreLink } from '../lib/share';
import type { Language, Product } from '../types';
import { SmartVideoPlayer } from './SmartVideoPlayer';

interface ProductDetailModalProps {
  product: Product | null;
  initialMediaTab?: 'photo' | 'video';
  mediaMap: Record<string, string>;
  language: Language;
  onClose: () => void;
  onAddToCart: (product: Product, qty: number, openDrawer: boolean) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  initialMediaTab = 'photo',
  mediaMap,
  language,
  onClose,
  onAddToCart,
}) => {
  const [qty, setQty] = useState(1);
  const [mediaTab, setMediaTab] = useState<'photo' | 'video'>(initialMediaTab);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [copiedProductShare, setCopiedProductShare] = useState(false);

  useEffect(() => {
    setQty(1);
    setActivePhotoIndex(0);
    setMediaTab(
      initialMediaTab === 'video' && product?.videoUrl && isSafeMediaUrl(product.videoUrl)
        ? 'video'
        : 'photo'
    );
  }, [product?.id, product?.videoUrl, initialMediaTab]);

  if (!product) return null;

  const t = TRANSLATIONS[language];
  const rtl = isRTL(language);
  const hasSale = product.salePrice > 0 && product.salePrice < product.price;
  const effectivePrice = hasSale ? product.salePrice : product.price;
  const inStock = product.stock > 0;
  const rawGallery = Array.from(
    new Set([product.imageUrl, ...(product.imageUrls || [])].filter(Boolean))
  ).slice(0, 6);
  const galleryImages = (rawGallery.length > 0 ? rawGallery : [BRAND_ASSETS.edpBottle]).map(
    (u) => resolveProductImage(u, mediaMap)
  );
  const safePhotoIndex = Math.min(activePhotoIndex, Math.max(0, galleryImages.length - 1));
  const resolvedPhoto = galleryImages[safePhotoIndex] || resolveProductImage(product.imageUrl, mediaMap);
  const hasVideo = Boolean(product.videoUrl && isSafeMediaUrl(product.videoUrl));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
    >
      <div
        dir={rtl ? 'rtl' : 'ltr'}
        className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-2xl border border-[#D4AF37]/30 bg-[#121011] text-[#FAF6EE] shadow-2xl sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#D4AF37]/30 bg-[#080708]/85 text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
          aria-label="Close product details"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid items-stretch md:grid-cols-12">
          <div className="relative flex flex-col bg-[#080708] md:col-span-6">
            {hasVideo && (
              <div className="absolute top-3 left-3 z-10 flex gap-1 rounded-lg border border-[#D4AF37]/30 bg-[#080708]/85 p-1 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => setMediaTab('photo')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    mediaTab === 'photo'
                      ? 'bg-[#D4AF37] text-[#080708]'
                      : 'text-[#FAF6EE]/85 hover:text-white'
                  }`}
                >
                  <ImageIcon className="h-3 w-3" />
                  <span>{galleryImages.length > 1 ? `Photos (${galleryImages.length})` : 'Photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMediaTab('video')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    mediaTab === 'video'
                      ? 'bg-[#D4AF37] text-[#080708]'
                      : 'text-[#FAF6EE]/85 hover:text-white'
                  }`}
                >
                  <Film className="h-3 w-3" />
                  <span>Video</span>
                </button>
              </div>
            )}

            {mediaTab === 'video' && hasVideo && product.videoUrl ? (
              <div className="h-72 w-full bg-black md:h-full md:min-h-[380px]">
                <SmartVideoPlayer
                  src={product.videoUrl}
                  poster={resolvedPhoto}
                  title={`${product.title} Video`}
                  className="h-full w-full bg-black object-contain"
                />
              </div>
            ) : (
              <div className="flex h-full flex-col">
                <div className="relative h-72 w-full flex-1 bg-[#080708] md:min-h-[340px]">
                  <img
                    src={resolvedPhoto}
                    alt={`${product.title} photo ${safePhotoIndex + 1}`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (!e.currentTarget.src.endsWith(BRAND_ASSETS.edpBottle)) {
                        e.currentTarget.src = BRAND_ASSETS.edpBottle;
                      }
                    }}
                    className="h-full w-full object-cover"
                  />

                  {galleryImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length)
                        }
                        className="absolute top-1/2 left-2.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#080708]/80 text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
                        aria-label="Previous photo"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex((i) => (i + 1) % galleryImages.length)
                        }
                        className="absolute top-1/2 right-2.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#080708]/80 text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
                        aria-label="Next photo"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <span className="absolute right-3 bottom-3 rounded-md border border-[#D4AF37]/30 bg-[#080708]/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#E6C453]">
                        {safePhotoIndex + 1} / {galleryImages.length}
                      </span>
                    </>
                  )}
                </div>

                {galleryImages.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto border-t border-[#D4AF37]/15 bg-[#0C0B0C] p-2.5">
                    {galleryImages.map((imgUrl, idx) => (
                      <button
                        key={`${idx}-${imgUrl.slice(0, 24)}`}
                        type="button"
                        onClick={() => setActivePhotoIndex(idx)}
                        className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border transition-all cursor-pointer ${
                          safePhotoIndex === idx
                            ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]'
                            : 'border-[#D4AF37]/20 opacity-65 hover:opacity-100'
                        }`}
                        aria-label={`Show photo ${idx + 1}`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${product.title} thumbnail ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-6">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#FAF6EE]/60">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.size}</span>
                <span aria-hidden="true">·</span>
                <span className={inStock ? 'text-[#34D399]' : 'text-[#F87171]'}>
                  {inStock ? `${t.inStock} (${product.stock})` : t.outOfStock}
                </span>
              </div>

              <h2 className="mt-2 font-display text-3xl font-semibold text-[#FAF6EE]">
                {product.title}
              </h2>

              <div className="mt-4 flex items-baseline gap-3 tabular-nums">
                <span className="font-mono text-2xl font-semibold text-[#E6C453]">
                  Rs. {effectivePrice.toLocaleString()}
                </span>
                {hasSale && (
                  <span className="font-mono text-sm text-[#FAF6EE]/45 line-through">
                    Rs. {product.price.toLocaleString()}
                  </span>
                )}
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#FAF6EE]/80">
                {product.description}
              </p>

              {/* Olfactory Notes Pyramid */}
              <div className="mt-6 space-y-3 border-t border-[#D4AF37]/15 pt-5 text-xs">
                {product.notesTop && (
                  <div className="flex justify-between gap-4">
                    <span className="font-semibold text-[#E6C453] shrink-0">{t.topNotes}</span>
                    <span className="text-right text-[#FAF6EE]/80">{product.notesTop}</span>
                  </div>
                )}
                {product.notesHeart && (
                  <div className="flex justify-between gap-4">
                    <span className="font-semibold text-[#E6C453] shrink-0">{t.heartNotes}</span>
                    <span className="text-right text-[#FAF6EE]/80">{product.notesHeart}</span>
                  </div>
                )}
                {product.notesBase && (
                  <div className="flex justify-between gap-4">
                    <span className="font-semibold text-[#E6C453] shrink-0">{t.baseNotes}</span>
                    <span className="text-right text-[#FAF6EE]/80">{product.notesBase}</span>
                  </div>
                )}
                {product.longevity && (
                  <div className="flex justify-between gap-4 border-t border-[#D4AF37]/15 pt-2">
                    <span className="font-semibold text-[#FAF6EE] shrink-0">
                      {t.longevityLabel}
                    </span>
                    <span className="text-right text-[#FAF6EE]/80">{product.longevity}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Contiguous Purchase Module */}
            <div className="mt-8 border-t border-[#D4AF37]/15 pt-5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-[#FAF6EE]/70">Quantity</span>
                <div className="flex items-center rounded-lg border border-[#D4AF37]/25 bg-[#191617]">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="flex h-10 w-10 items-center justify-center text-[#FAF6EE] hover:bg-[#D4AF37]/15 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-medium tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                    className="flex h-10 w-10 items-center justify-center text-[#FAF6EE] hover:bg-[#D4AF37]/15 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!inStock}
                  onClick={() => {
                    onAddToCart(product, qty, false);
                    onClose();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/35 bg-[#191617] px-4 py-2.5 text-sm font-semibold text-[#FAF6EE] hover:border-[#D4AF37] hover:text-[#E6C453] disabled:opacity-45 cursor-pointer"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>{t.addToBag}</span>
                </button>

                <button
                  type="button"
                  disabled={!inStock}
                  onClick={() => {
                    onAddToCart(product, qty, true);
                    onClose();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] disabled:opacity-45 cursor-pointer"
                >
                  {t.orderNow}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <a
                  href={buildWhatsAppShareHref(
                    `UMR PERFUME ka "${product.title}" (${product.size}) sirf Rs. ${effectivePrice.toLocaleString()} mein check karein! Poore Pakistan mein COD available:\n${getPublicStoreUrl()}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#34D399]/30 bg-[#191617] px-3 py-2 text-xs font-semibold text-[#34D399] hover:border-[#34D399]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Share on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await shareOrCopyStoreLink({
                      title: `${product.title} — UMR PERFUME`,
                      text: `${product.title} (${product.size}) — Rs. ${effectivePrice.toLocaleString()} | UMR PERFUME`,
                      url: getPublicStoreUrl(),
                    });
                    if (res === 'copied' || res === 'shared') {
                      setCopiedProductShare(true);
                      setTimeout(() => setCopiedProductShare(false), 2500);
                    }
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-2 text-xs font-semibold text-[#FAF6EE]/85 hover:border-[#D4AF37] cursor-pointer"
                >
                  {copiedProductShare ? (
                    <Check className="h-3.5 w-3.5 text-[#34D399]" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5 text-[#E6C453]" />
                  )}
                  <span>{copiedProductShare ? 'Copied!' : 'Share Scent'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
