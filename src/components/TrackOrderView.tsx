import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, PackageCheck, Search, Truck } from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { isRTL, TRANSLATIONS } from '../data/translations';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Language, Order, OrderStatus, OrderTracking } from '../types';

interface TrackOrderViewProps {
  initialCode?: string;
  language: Language;
  user: User | null;
  onSignIn: () => void;
}

const PROGRESS_STEPS: OrderStatus[] = [
  'pending_verification',
  'ai_confirmed',
  'packed',
  'dispatched',
  'out_for_delivery',
  'delivered',
];

export const TrackOrderView: React.FC<TrackOrderViewProps> = ({
  initialCode = '',
  language,
  user,
  onSignIn,
}) => {
  const t = TRANSLATIONS[language];
  const rtl = isRTL(language);

  const [codeInput, setCodeInput] = useState(initialCode);
  const [tracking, setTracking] = useState<OrderTracking | null>(null);
  const [searching, setSearching] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [recentCodes, setRecentCodes] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('umr_recent_orders') || '[]');
      if (Array.isArray(saved)) setRecentCodes(saved);
    } catch {
      // ignore
    }
  }, []);

  const lookupTracking = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setSearching(true);
    setNotFound(false);
    try {
      const snap = await getDoc(doc(db, 'order_tracking', clean));
      if (snap.exists()) {
        setTracking(snap.data() as OrderTracking);
      } else {
        setTracking(null);
        setNotFound(true);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `order_tracking/${clean}`);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
      lookupTracking(initialCode);
    }
  }, [initialCode]);

  useEffect(() => {
    if (!user) {
      setMyOrders([]);
      return;
    }
    const fetchMine = async () => {
      try {
        const q = query(
          collection(db, 'orders'),
          where('customerUid', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(20)
        );
        const snap = await getDocs(q);
        setMyOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    };
    fetchMine();
  }, [user]);

  const currentStepIndex = tracking ? PROGRESS_STEPS.indexOf(tracking.status) : -1;

  return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="mx-auto max-w-5xl px-4 py-10 pb-28 sm:px-6 md:pb-14">
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121011] p-6 sm:p-8">
        <h1 className="font-display text-3xl font-semibold text-[#FAF6EE] sm:text-4xl">
          {t.trackOrderTitle}
        </h1>
        <p className="mt-2 text-sm text-[#FAF6EE]/70">
          Enter your UMR tracking code to check live AI verification and courier dispatch status across Pakistan.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookupTracking(codeInput);
          }}
          className="mt-6 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#D4AF37]/70" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={t.trackOrderPlaceholder}
              className="min-h-[44px] w-full rounded-lg border border-[#D4AF37]/25 bg-[#191617] py-2.5 pr-4 pl-10 font-mono text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/45 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="min-h-[44px] rounded-lg bg-[#D4AF37] px-6 py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {searching ? 'Checking...' : t.trackBtn}
          </button>
        </form>

        {recentCodes.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#FAF6EE]/65">
            <span>Recent on this device:</span>
            {recentCodes.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCodeInput(c);
                  lookupTracking(c);
                }}
                className="font-mono text-[#E6C453] underline-offset-4 hover:underline cursor-pointer"
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {notFound && (
          <div className="mt-6 rounded-xl border border-[#D4AF37]/25 bg-[#191617] p-5 text-sm text-[#FAF6EE]/80">
            No parcel found with code{' '}
            <span className="font-mono font-semibold text-[#E6C453]">{codeInput}</span>.
          </div>
        )}

        {tracking && (
          <div className="mt-8 border-t border-[#D4AF37]/20 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#FAF6EE]/60">{t.orderCodeLabel}</p>
                <p className="font-mono text-xl font-semibold text-[#E6C453]">
                  {tracking.orderCode}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#FAF6EE]/60">Status</p>
                <p className="text-sm font-semibold text-[#FAF6EE]">
                  {t.statusLabels[tracking.status] || tracking.status}
                </p>
              </div>
            </div>

            {tracking.status !== 'cancelled' && (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-6">
                {PROGRESS_STEPS.map((st, idx) => {
                  const done = idx <= currentStepIndex;
                  return (
                    <div
                      key={st}
                      className={`rounded-lg border p-3 text-xs ${
                        done
                          ? 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#E6C453]'
                          : 'border-[#FAF6EE]/10 bg-[#191617] text-[#FAF6EE]/45'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {idx < 2 ? (
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                        ) : idx < 4 ? (
                          <PackageCheck className="h-3.5 w-3.5 shrink-0" />
                        ) : idx === 4 ? (
                          <Truck className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{t.statusLabels[st]}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 grid gap-4 rounded-xl border border-[#D4AF37]/20 bg-[#191617] p-5 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[#FAF6EE]/55">Destination</p>
                <p className="mt-1 font-semibold text-[#FAF6EE]">{tracking.city}</p>
              </div>
              <div>
                <p className="text-[#FAF6EE]/55">Courier</p>
                <p className="mt-1 font-semibold text-[#FAF6EE]">{tracking.courier}</p>
              </div>
              <div>
                <p className="text-[#FAF6EE]/55">Estimated Arrival</p>
                <p className="mt-1 font-semibold text-[#FAF6EE]">{tracking.estimatedDelivery}</p>
              </div>
              <div>
                <p className="text-[#FAF6EE]/55">Amount</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[#E6C453]">
                  Rs. {tracking.totalAmount.toLocaleString()}
                </p>
              </div>
            </div>

            {tracking.trackingNumber && (
              <p className="mt-4 text-xs text-[#FAF6EE]/75">
                Courier Airway Bill:{' '}
                <span className="font-mono font-semibold text-[#E6C453]">
                  {tracking.trackingNumber}
                </span>
              </p>
            )}

            {tracking.aiNote && (
              <p className="mt-3 text-xs leading-relaxed text-[#FAF6EE]/75">
                <strong className="text-[#E6C453]">AI Note:</strong> {tracking.aiNote}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Signed-In Customer Orders */}
      <div className="mt-8 rounded-2xl border border-[#D4AF37]/25 bg-[#121011] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
            {t.myOrdersTitle}
          </h2>
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-lg border border-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#E6C453] hover:bg-[#D4AF37] hover:text-[#080708] cursor-pointer"
            >
              {t.signInGoogle}
            </button>
          )}
        </div>

        {!user ? (
          <p className="mt-3 text-sm text-[#FAF6EE]/65">
            Sign in with Google to view your synced UMR PERFUME order history across devices.
          </p>
        ) : myOrders.length === 0 ? (
          <p className="mt-3 text-sm text-[#FAF6EE]/65">
            No orders placed under this Google account yet.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#D4AF37]/15">
            {myOrders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4 text-sm"
              >
                <div>
                  <p className="font-mono font-semibold text-[#E6C453]">{ord.orderCode}</p>
                  <p className="mt-0.5 text-xs text-[#FAF6EE]/65">
                    {ord.items.map((i) => `${i.title} ×${i.qty}`).join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-6">
                  <span className="text-xs font-medium text-[#FAF6EE]">
                    {t.statusLabels[ord.status] || ord.status}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#E6C453]">
                    Rs. {ord.totalAmount.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
