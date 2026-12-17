import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Lock,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { Language, StoreSettings } from '../types';
import type { PolicyTab } from './StorefrontView';

interface PoliciesViewProps {
  activeTab: PolicyTab;
  onSelectTab: (tab: PolicyTab) => void;
  onBackToStore: () => void;
  settings: StoreSettings;
  language: Language;
}

export const PoliciesView: React.FC<PoliciesViewProps> = ({
  activeTab,
  onSelectTab,
  onBackToStore,
  settings,
}) => {
  const brandName = settings.brandName || 'UMR PERFUME';
  const founderName = settings.founderName || 'Umar Khaskheli';
  const easypaisa = settings.easypaisaNumber || '03343391424';
  const pickupCity = settings.pickupCity || 'Karachi';
  const pickupAddress =
    settings.pickupAddress || 'Gulshan-e-Iqbal Block 3, Quba Masjid Landmark, Karachi';
  const freeThreshold = Number(settings.freeDeliveryThreshold || 4000);
  const stdFee = Number(settings.standardDeliveryFee || 160);

  const tabs: Array<{ id: PolicyTab; label: string; icon: React.ReactNode }> = [
    { id: 'privacy', label: 'Privacy Policy', icon: <Lock className="h-4 w-4" /> },
    { id: 'terms', label: 'Terms & Conditions', icon: <FileText className="h-4 w-4" /> },
    { id: 'shipping', label: 'Shipping & COD', icon: <Truck className="h-4 w-4" /> },
    { id: 'returns', label: 'Returns & Authenticity', icon: <RefreshCw className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 pb-24 sm:px-6 md:pb-16">
      <button
        type="button"
        onClick={onBackToStore}
        className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/30 bg-[#121011] px-3.5 py-2 text-xs font-semibold text-[#E6C453] hover:border-[#D4AF37] hover:bg-[#D4AF37]/10 cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Store</span>
      </button>

      <div className="mt-6 rounded-2xl border border-[#D4AF37]/25 bg-[#121011] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D4AF37]/20 pb-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#E6C453]">
              OFFICIAL STORE &amp; APP POLICIES
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-[#FAF6EE] sm:text-4xl">
              {brandName} Customer Protection &amp; Legal Center
            </h1>
            <p className="mt-2 text-sm text-[#FAF6EE]/70">
              Owned &amp; Operated by {founderName} · Karachi, Pakistan · Effective 2026–2027
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 px-3 py-2 text-xs font-medium text-[#34D399]">
            <ShieldCheck className="h-4 w-4" />
            <span>Verified Official Policy</span>
          </div>
        </div>

        {/* Policy Tabs */}
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTab(t.id)}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === t.id
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-[#080708]'
                  : 'border-[#D4AF37]/20 bg-[#191617] text-[#FAF6EE]/80 hover:border-[#D4AF37]/50 hover:text-[#E6C453]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: PRIVACY POLICY */}
        {activeTab === 'privacy' && (
          <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#FAF6EE]/85">
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#080708] p-4 text-xs text-[#E6C453]">
              <strong>Roman Urdu Summary:</strong> Aapka naam, phone number, aur address sirf aapka perfume parcel deliver karne aur order track karne ke liye istemal hota hai. {brandName} aapka data kisi third party ko nahi bechta.
            </div>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                1. Information We Collect
              </h2>
              <p className="mt-2">
                When you browse {brandName}, chat with our AI Fragrance Concierge, or place an order, we collect only the information required to fulfill your fragrance order safely:
              </p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#FAF6EE]/75">
                <li><strong>Order &amp; Delivery Details:</strong> Full name, mobile phone number, delivery city, complete street address, and optional postal code or email address.</li>
                <li><strong>Payment Reference (For Advance Payments):</strong> Transaction ID (TID) or sender reference provided for Easypaisa ({easypaisa}), JazzCash, or Bank Transfer verification.</li>
                <li><strong>Optional Account Sign-In:</strong> If you sign in with Google, we receive your verified display name and email solely to display your personal order history and verify founder access.</li>
                <li><strong>Local App Storage:</strong> Shopping bag items, selected language, and cached media assets stored locally on your device so the app loads quickly and works offline.</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                2. How We Use &amp; Protect Your Data
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#FAF6EE]/75">
                <li><strong>Order Dispatch &amp; Tracking:</strong> Shared strictly with our partnered Pakistani couriers (PostEx COD, Call Courier, Trax Logistics, or Leopards Courier) to deliver your parcel.</li>
                <li><strong>PII Isolation:</strong> Public order tracking shows only order status, city, courier name, and amount—your name, phone number, and home address are never publicly exposed.</li>
                <li><strong>No Data Selling:</strong> {brandName} never sells, rents, or trades customer contact details with third-party marketers.</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                3. Data Deletion &amp; Privacy Contact
              </h2>
              <p className="mt-2 text-[#FAF6EE]/75">
                Customers may request access to, correction of, or deletion of their order records anytime by contacting Founder {founderName} at{' '}
                <span className="font-mono text-[#E6C453]">umarkhaskheli776@gmail.com</span> or visiting our {pickupCity} pickup point ({pickupAddress}).
              </p>
            </section>
          </div>
        )}

        {/* TAB 2: TERMS & CONDITIONS */}
        {activeTab === 'terms' && (
          <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#FAF6EE]/85">
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#080708] p-4 text-xs text-[#E6C453]">
              <strong>Roman Urdu Summary:</strong> Tamam prices Pakistani Rupees (PKR) mein hain. COD aur advance Easypaisa orders verify hone ke baad dispatch kiye jaate hain. Fake ya incomplete orders cancel ho sakte hain.
            </div>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                1. Brand Ownership &amp; Eligibility
              </h2>
              <p className="mt-2 text-[#FAF6EE]/75">
                This application and storefront are the official digital boutique of <strong>{brandName}</strong>, founded by <strong>{founderName}</strong>. By placing an order, you confirm that your shipping details and active contact number are accurate so our courier rider can reach you.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                2. Pricing, Stock &amp; Payments
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#FAF6EE]/75">
                <li>All prices are displayed in <strong>Pakistani Rupees (PKR)</strong> and include bottle packaging.</li>
                <li>We offer <strong>Cash on Delivery (COD)</strong> nationwide as well as verified digital payment via <strong>Easypaisa ({easypaisa})</strong> and Bank Transfer.</li>
                <li>Orders placed with incorrect phone numbers, incomplete addresses, or unverified advance transaction IDs may be held or cancelled by our verification team.</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                3. Intellectual Property
              </h2>
              <p className="mt-2 text-[#FAF6EE]/75">
                All {brandName} logos, royal crest artwork, fragrance names, photography, and campaign films remain the exclusive property of {brandName} &amp; {founderName} and may not be copied or resold without written permission.
              </p>
            </section>
          </div>
        )}

        {/* TAB 3: SHIPPING & COD POLICY */}
        {activeTab === 'shipping' && (
          <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#FAF6EE]/85">
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#080708] p-4 text-xs text-[#E6C453]">
              <strong>Roman Urdu Summary:</strong> Poore Pakistan mein 2 se 5 din mein delivery hoti hai. Rs. {freeThreshold.toLocaleString()} se upar order par delivery bilkul FREE hai, warna sirf Rs. {stdFee} charges hain.
            </div>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                1. Delivery Charges &amp; Free Shipping
              </h2>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#D4AF37]/20 bg-[#191617] p-4">
                  <p className="text-xs font-semibold text-[#E6C453]">Standard Nationwide COD</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#FAF6EE]">Rs. {stdFee}</p>
                  <p className="mt-1 text-xs text-[#FAF6EE]/70">
                    Flat low-cost courier fee across 18+ cities in Pakistan.
                  </p>
                </div>
                <div className="rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 p-4">
                  <p className="text-xs font-semibold text-[#34D399]">Free Luxury Delivery</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#FAF6EE]">
                    Rs. {freeThreshold.toLocaleString()}+
                  </p>
                  <p className="mt-1 text-xs text-[#FAF6EE]/75">
                    Zero delivery fee on orders at or above Rs. {freeThreshold.toLocaleString()}.
                  </p>
                </div>
              </div>
            </section>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                2. Dispatch Schedule &amp; Courier Partners
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#FAF6EE]/75">
                <li><strong>Courier Partners:</strong> PostEx COD, Call Courier, Trax Logistics, and Leopards Courier.</li>
                <li><strong>Dispatch Time:</strong> Verified orders are packed in protective bubble wrap and dispatched within 24–48 working hours.</li>
                <li><strong>Delivery Time:</strong> 1–2 working days in {pickupCity}; 2–5 working days for Lahore, Islamabad, Rawalpindi, Hyderabad, Multan, Faisalabad, Peshawar, Quetta, and all other cities.</li>
                <li><strong>Self-Pickup Hub:</strong> {pickupAddress}.</li>
              </ul>
            </section>
          </div>
        )}

        {/* TAB 4: RETURNS & AUTHENTICITY */}
        {activeTab === 'returns' && (
          <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#FAF6EE]/85">
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#080708] p-4 text-xs text-[#E6C453]">
              <strong>Roman Urdu Summary:</strong> Agar parcel toot-phoot, bottle leak ya ghalat perfume aa jaye to 48 ghante ke andar unboxing video bhej kar 7-day FREE replacement haasil karein. Seal khulne ke baad pasand na aane par return nahi hota.
            </div>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                1. 100% Authentic Extrait &amp; EDP Guarantee
              </h2>
              <p className="mt-2 text-[#FAF6EE]/75">
                Every 30ML bottle crafted by {brandName} is compounded with high-concentration fragrance oils for strong projection and lasting trail. Every parcel is sealed and inspected before dispatch.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
                2. 7-Day Damage &amp; Wrong-Item Replacement
              </h2>
              <ul className="mt-3 space-y-2 text-[#FAF6EE]/75">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                  <span>
                    <strong>Eligible for Free Replacement:</strong> Bottle damaged or broken during courier transit, faulty leaking sprayer, or wrong fragrance delivered.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                  <span>
                    <strong>48-Hour Unboxing Proof:</strong> Record a brief continuous unboxing video when opening your parcel and share it with your Order Code within 48 hours of delivery.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E6C453]" />
                  <span>
                    <strong>Hygiene &amp; Opened Bottles:</strong> Due to cosmetic hygiene and oil integrity standards, opened or sprayed perfumes cannot be returned or exchanged solely for personal scent preference.
                  </span>
                </li>
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
