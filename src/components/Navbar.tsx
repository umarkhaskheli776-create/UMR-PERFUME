import React from 'react';
import {
  LayoutDashboard,
  MessageSquare,
  PackageSearch,
  ShoppingBag,
  Store,
} from 'lucide-react';
import { BRAND_ASSETS } from '../data/defaults';
import { TRANSLATIONS } from '../data/translations';
import type { Language } from '../types';

export type ActiveView = 'shop' | 'track' | 'concierge' | 'policies' | 'admin';

interface NavbarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  language: Language;
  logoUrl?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onNavigate,
  cartCount,
  onOpenCart,
  language,
  logoUrl,
}) => {
  const t = TRANSLATIONS[language];

  return (
    <>
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#D4AF37]/20 bg-[#080708]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:h-16 sm:px-6">
          {/* Zone 1: Brand Wordmark (Single line) */}
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="flex items-center gap-2.5 text-left font-display text-xl font-bold tracking-wide text-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer sm:text-2xl"
          >
            <img
              src={logoUrl || BRAND_ASSETS.logo}
              alt="UMR PERFUME Logo"
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (!e.currentTarget.src.endsWith(BRAND_ASSETS.logo)) {
                  e.currentTarget.src = BRAND_ASSETS.logo;
                }
              }}
              className="h-8 w-8 rounded-md border border-[#D4AF37]/50 object-cover shrink-0"
            />
            <span>UMR PERFUME</span>
          </button>

          {/* Zone 2: 5 Clean Single-Line Text Navigation Links */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-[#FAF6EE]/75 md:flex">
            <button
              type="button"
              onClick={() => onNavigate('shop', 'collection')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'shop'
                  ? 'border-[#D4AF37] text-[#E6C453]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {t.navCollection}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('shop', 'house-story')}
              className="border-b-2 border-transparent py-1 transition-colors hover:text-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.navHouse}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'track'
                  ? 'border-[#D4AF37] text-[#E6C453]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {t.navTrack}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('concierge')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'concierge'
                  ? 'border-[#D4AF37] text-[#E6C453]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {t.navConcierge}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'admin'
                  ? 'border-[#D4AF37] text-[#E6C453]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {t.navAdmin}
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#080708] transition-colors hover:bg-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (App-like thumb-zone navigation, compact height <= 60px) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-15 grid-cols-5 items-center border-t border-[#D4AF37]/25 bg-[#080708]/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => onNavigate('shop')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeView === 'shop' ? 'text-[#E6C453]' : 'text-[#FAF6EE]/65'
          }`}
        >
          <Store className="h-5 w-5" />
          <span className="truncate max-w-[64px]">{t.navCollection}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('track')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeView === 'track' ? 'text-[#E6C453]' : 'text-[#FAF6EE]/65'
          }`}
        >
          <PackageSearch className="h-5 w-5" />
          <span className="truncate max-w-[64px]">{t.navTrack}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('concierge')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeView === 'concierge' ? 'text-[#E6C453]' : 'text-[#FAF6EE]/65'
          }`}
        >
          <MessageSquare className="h-5 w-5" />
          <span className="truncate max-w-[64px]">{t.navConcierge}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className="relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#FAF6EE]/65"
        >
          <ShoppingBag className="h-5 w-5 text-[#D4AF37]" />
          <span className="tabular-nums text-[#E6C453]">Bag ({cartCount})</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeView === 'admin' ? 'text-[#E6C453]' : 'text-[#FAF6EE]/65'
          }`}
        >
          <LayoutDashboard className="h-5 w-5" />
          <span className="truncate max-w-[64px]">{t.navAdmin}</span>
        </button>
      </nav>
    </>
  );
};
