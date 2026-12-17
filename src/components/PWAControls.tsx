import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'banner' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'banner'
            ? 'inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#080708] transition-colors hover:bg-[#E6C453] whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#141112] px-3 py-1.5 text-[11px] font-medium text-[#E6C453] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#080708] whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        {isInstallable ? <Download className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
        <span>Get Mobile App</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl border border-[#D4AF37]/30 bg-[#121011] p-6 text-[#FAF6EE] shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-xl font-semibold text-[#E6C453]">
                Download UMR PERFUME App
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-[#FAF6EE]/60 hover:bg-[#FAF6EE]/10 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <p className="mt-3 text-sm leading-relaxed text-[#FAF6EE]/80">
                1. Safari mein neeche <strong>Share</strong> icon par tap karein.
                <br />
                2. Neeche scroll karke <strong>Add to Home Screen</strong> dabayein — aapki mobile app home screen par aa jayegi.
              </p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-[#FAF6EE]/80">
                1. Pehle ye app direct <strong>Google Chrome</strong> mein kholen (agar preview mein hai to neeche se link copy karke Chrome mein paste karein).
                <br />
                2. Chrome ke upar right corner par <strong>3 dots (⋮)</strong> dabayein aur <strong>Install app</strong> ya <strong>Add to Home screen</strong> par tap karein.
              </p>
            )}

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/30 bg-[#191617] py-2.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#D4AF37] cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-[#34D399]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#D4AF37]" />
                )}
                <span>{copiedLink ? 'App Link Copied!' : 'Copy App Link for Chrome / Safari'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full rounded-lg bg-[#D4AF37] py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#121011] px-3 py-2 text-xs font-medium text-[#FAF6EE] shadow-lg md:bottom-4">
      <WifiOff className="h-3.5 w-3.5 text-[#E6C453]" />
      <span>Offline Mode — Viewing cached UMR catalog</span>
    </div>
  );
};
