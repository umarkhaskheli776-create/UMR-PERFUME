import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BRAND_ASSETS, type PromoSlide } from '../data/defaults';
import { playWelcomeVoice, stopWelcomeVoice } from '../lib/welcomeVoice';

interface PromoSplashModalProps {
  open: boolean;
  slides: PromoSlide[];
  logoUrl?: string;
  onClose: () => void;
  onShopProduct: (productId?: string) => void;
}

export const PromoSplashModal: React.FC<PromoSplashModalProps> = ({
  open,
  slides,
  logoUrl,
  onClose,
  onShopProduct,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [voiceState, setVoiceState] = useState<'idle' | 'playing' | 'tap_needed' | 'muted'>('idle');

  const safeSlides = slides.length > 0 ? slides : [];

  // Attempt immediate female voice welcome on open; if browser blocks un-gestured autoplay,
  // trigger automatically on the user's very first tap or click anywhere in the app.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const handleEnded = () => {
      if (!cancelled) {
        setVoiceState('idle');
      }
    };

    const unlockAndPlay = async () => {
      if (cancelled) return;
      const result = await playWelcomeVoice(false, handleEnded);
      if (cancelled) return;
      setVoiceState(result === 'played' ? 'playing' : 'tap_needed');
    };

    unlockAndPlay();

    const onFirstTap = (event: Event) => {
      if (cancelled) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-voice-toggle="true"]')) {
        return;
      }
      playWelcomeVoice(false, handleEnded).then((res) => {
        if (!cancelled && res === 'played') {
          setVoiceState('playing');
        }
      });
    };

    window.addEventListener('pointerdown', onFirstTap, { once: true, capture: true });
    window.addEventListener('keydown', onFirstTap, { once: true, capture: true });

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', onFirstTap, { capture: true });
      window.removeEventListener('keydown', onFirstTap, { capture: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open || paused || safeSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % safeSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [open, paused, safeSlides.length]);

  useEffect(() => {
    if (activeIndex >= safeSlides.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, safeSlides.length]);

  if (!open || safeSlides.length === 0) return null;

  const current = safeSlides[activeIndex] || safeSlides[0];

  const handlePrev = () => {
    setPaused(true);
    setActiveIndex((prev) => (prev - 1 + safeSlides.length) % safeSlides.length);
  };

  const handleNext = () => {
    setPaused(true);
    setActiveIndex((prev) => (prev + 1) % safeSlides.length);
  };

  const handleVoiceButton = async () => {
    if (voiceState === 'playing') {
      stopWelcomeVoice();
      setVoiceState('muted');
      return;
    }
    const res = await playWelcomeVoice(true, () => setVoiceState('idle'));
    if (res === 'played') {
      setVoiceState('playing');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#080708]/98 text-[#FAF6EE] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="UMR PERFUME Luxury Campaign Showcase"
    >
      {/* Top Bar */}
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={logoUrl || BRAND_ASSETS.logo}
            alt="UMR PERFUME Logo"
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (!e.currentTarget.src.endsWith(BRAND_ASSETS.logo)) {
                e.currentTarget.src = BRAND_ASSETS.logo;
              }
            }}
            className="h-9 w-9 rounded-lg border border-[#D4AF37]/50 object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-bold tracking-wide text-[#E6C453]">
              UMR PERFUME
            </p>
            <p className="truncate text-[11px] text-[#FAF6EE]/65">
              Official Campaign · Umar Khaskheli
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-voice-toggle="true"
            onClick={handleVoiceButton}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#141112] px-3 py-2 text-xs font-semibold text-[#E6C453] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/15 whitespace-nowrap cursor-pointer"
            aria-label={voiceState === 'playing' ? 'Mute welcome voice' : 'Play welcome voice'}
          >
            {voiceState === 'muted' ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {voiceState === 'tap_needed'
                ? 'Tap for Welcome Voice'
                : voiceState === 'muted'
                ? 'Play Welcome'
                : 'Welcome Voice'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#141112] px-4 py-2 text-xs font-semibold text-[#E6C453] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#080708] whitespace-nowrap cursor-pointer"
          >
            <span>Skip to Store</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Story Progress Indicators */}
      <div className="mx-auto flex w-full max-w-6xl gap-1.5 px-4 sm:px-6">
        {safeSlides.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            onClick={() => {
              setPaused(true);
              setActiveIndex(idx);
            }}
            aria-label={`View campaign slide ${idx + 1}`}
            className="h-1 flex-1 overflow-hidden rounded-full bg-[#FAF6EE]/15 cursor-pointer"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                idx <= activeIndex ? 'w-full bg-[#D4AF37]' : 'w-0 bg-transparent'
              }`}
            />
          </button>
        ))}
      </div>

      {/* Main Campaign Stage */}
      <div
        className="mx-auto flex flex-1 w-full max-w-6xl flex-col justify-center overflow-y-auto px-4 py-4 sm:px-6"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="grid items-stretch overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#121011] shadow-2xl lg:grid-cols-12">
          {/* Left: High-Contrast Framed Campaign Visual */}
          <div className="relative flex min-h-[340px] items-center justify-center overflow-hidden bg-[#080708] sm:min-h-[440px] lg:col-span-6 lg:min-h-[540px]">
            <img
              key={current.id}
              src={current.imageUrl}
              alt={current.title}
              referrerPolicy="no-referrer"
              className={`h-full w-full transition-opacity duration-300 ${
                current.cropClass || 'object-cover object-center'
              }`}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080708]/85 via-transparent to-[#080708]/20" />

            {/* Prev / Next Arrows */}
            {safeSlides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous promo image"
                  className="absolute top-1/2 left-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#080708]/80 text-[#FAF6EE] backdrop-blur-xs transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next promo image"
                  className="absolute top-1/2 right-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#080708]/80 text-[#FAF6EE] backdrop-blur-xs transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-[#E6C453]">
              <span>
                Campaign {activeIndex + 1} / {safeSlides.length}
              </span>
              <span className="text-[#FAF6EE]/75">Grand Launch · Jan 1, 2027</span>
            </div>
          </div>

          {/* Right: Editorial Copy & Shop Actions */}
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6 lg:p-10">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#D4AF37]">
                UMR PERFUME · LUXURY SHOWCASE
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold leading-tight text-[#FAF6EE] sm:text-4xl lg:text-[2.75rem]">
                {current.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#FAF6EE]/75 sm:text-base">
                {current.subtitle}
              </p>

              {/* Thumbnail Strip for Quick Tap Switching */}
              {safeSlides.length > 1 && (
                <div className="mt-6">
                  <p className="mb-2 text-[11px] font-medium text-[#FAF6EE]/55">
                    Tap to preview campaign stills
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {safeSlides.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => {
                          setPaused(true);
                          setActiveIndex(idx);
                        }}
                        className={`h-14 w-14 overflow-hidden rounded-lg border transition-transform cursor-pointer ${
                          idx === activeIndex
                            ? 'scale-105 border-[#D4AF37] ring-1 ring-[#D4AF37]'
                            : 'border-[#FAF6EE]/15 opacity-60 hover:opacity-100'
                        }`}
                        aria-label={`Select ${slide.title}`}
                      >
                        <img
                          src={slide.imageUrl}
                          alt={slide.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 flex flex-col gap-3 border-t border-[#D4AF37]/15 pt-6 sm:flex-row">
              <button
                type="button"
                onClick={() => onShopProduct(current.productId)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-6 py-3 text-sm font-bold text-[#080708] transition-colors hover:bg-[#E6C453] whitespace-nowrap cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Order Now</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#191617] px-5 py-3 text-sm font-semibold text-[#FAF6EE] transition-colors hover:border-[#D4AF37] hover:text-[#E6C453] whitespace-nowrap cursor-pointer"
              >
                <span>Enter Boutique</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
