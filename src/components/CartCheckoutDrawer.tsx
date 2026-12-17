import React, { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { BRAND_ASSETS, PAKISTAN_CITIES } from '../data/defaults';
import { isRTL, TRANSLATIONS } from '../data/translations';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { resolveProductImage } from '../lib/media';
import {
  VALIDATION_LIMITS,
  type AiDecision,
  type CartItem,
  type Language,
  type PaymentMethod,
  type PaymentStatus,
  type StoreSettings,
} from '../types';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  mediaMap: Record<string, string>;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  settings: StoreSettings;
  language: Language;
  onOrderComplete: (orderCode: string) => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  open,
  onClose,
  items,
  mediaMap,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  settings,
  language,
  onOrderComplete,
}) => {
  const t = TRANSLATIONS[language];
  const rtl = isRTL(language);

  const [step, setStep] = useState<'bag' | 'checkout' | 'success'>('bag');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('Karachi');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedOrder, setCompletedOrder] = useState<{
    orderCode: string;
    courier: string;
    estimatedDelivery: string;
    aiMessage: string;
    totalAmount: number;
  } | null>(null);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => {
    const price =
      item.product.salePrice > 0 && item.product.salePrice < item.product.price
        ? item.product.salePrice
        : item.product.price;
    return sum + price * item.qty;
  }, 0);

  const shippingFee =
    items.length === 0
      ? 0
      : subtotal >= settings.freeDeliveryThreshold
      ? 0
      : settings.standardDeliveryFee;

  const totalAmount = subtotal + shippingFee;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (items.length === 0) return;
    if (customerName.trim().length < 2 || phone.trim().length < 7 || address.trim().length < 5) {
      setErrorMsg('Please enter a valid name, mobile number, and full delivery address.');
      return;
    }

    if (paymentMethod !== 'COD' && paymentMethod !== 'Card' && paymentReference.trim().length < 4) {
      setErrorMsg('Please enter your JazzCash, Easypaisa, or Bank Transfer transaction ID.');
      return;
    }

    setSubmitting(true);

    try {
      const orderItems = items.slice(0, 20).map((item) => ({
        productId: item.product.id.slice(0, 128),
        title: item.product.title.slice(0, VALIDATION_LIMITS.productTitleMax),
        qty: item.qty,
        unitPrice:
          item.product.salePrice > 0 && item.product.salePrice < item.product.price
            ? item.product.salePrice
            : item.product.price,
      }));

      // Step 1: Server-side AI Autopilot Order Verification & Routing (non-blocking if AI temporarily busy)
      let aiData: Record<string, unknown> = {};
      try {
        const aiRes = await fetch('/api/ai/process-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: customerName.trim().slice(0, VALIDATION_LIMITS.customerNameMax),
            phone: phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
            city: city.trim().slice(0, VALIDATION_LIMITS.cityMax),
            address: address.trim().slice(0, VALIDATION_LIMITS.addressMax),
            paymentMethod,
            paymentReference: paymentReference.trim().slice(0, VALIDATION_LIMITS.paymentReferenceMax),
            totalAmount,
            maxCodLimit: settings.aiAutoApproveMaxCod,
            aiAutopilotEnabled: settings.aiAutopilotEnabled,
            preferredCourier: settings.preferredCourier || 'PostEx COD',
            language,
            items: orderItems,
          }),
        });
        if (aiRes.ok) {
          aiData = (await aiRes.json()) as Record<string, unknown>;
        }
      } catch {
        // Proceed with pending_verification status when AI verification is temporarily unavailable
      }

      const safeOrderStatus =
        aiData.recommendedStatus === 'ai_confirmed' && settings.aiAutopilotEnabled
          ? 'ai_confirmed'
          : 'pending_verification';

      const validPaymentStatuses: PaymentStatus[] = [
        'unpaid_cod',
        'pending_verification',
        'flagged',
      ];
      const aiPayStatus = String(aiData.paymentStatus || '') as PaymentStatus;
      const safePaymentStatus: PaymentStatus = validPaymentStatuses.includes(aiPayStatus)
        ? aiPayStatus
        : paymentMethod === 'COD'
        ? 'unpaid_cod'
        : 'pending_verification';

      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const orderCode = `UMR-${Math.floor(1000 + Math.random() * 9000)}-${String(Date.now()).slice(-3)}`;

      const currentUser = auth.currentUser;
      const customerUid =
        currentUser && currentUser.emailVerified ? currentUser.uid : 'guest';

      const aiDecision: AiDecision = {
        approved: Boolean(aiData.approved),
        riskLevel: String(aiData.riskLevel || 'review').slice(0, 30),
        recommendedCourier: String(
          aiData.recommendedCourier || settings.preferredCourier || 'PostEx COD'
        ).slice(0, VALIDATION_LIMITS.courierMax),
        estimatedDelivery: String(aiData.estimatedDelivery || '2-4 Business Days').slice(0, 80),
        customerMessage: String(
          aiData.customerMessage ||
            'Aapka order receive ho gaya hai aur verification ke baad dispatch kiya jayega.'
        ).slice(0, 300),
        adminSummary: String(
          aiData.adminSummary || 'Order saved directly for Founder confirmation.'
        ).slice(0, 300),
      };

      const orderDoc: Record<string, unknown> = {
        orderCode,
        customerUid,
        customerName: customerName.trim().slice(0, VALIDATION_LIMITS.customerNameMax),
        phone: phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
        city: city.trim().slice(0, VALIDATION_LIMITS.cityMax),
        address: address.trim().slice(0, VALIDATION_LIMITS.addressMax),
        paymentMethod,
        paymentStatus: safePaymentStatus,
        status: safeOrderStatus,
        items: orderItems,
        subtotal,
        shippingFee,
        totalAmount,
        courier: aiDecision.recommendedCourier,
        aiDecision,
        language,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (email.trim()) {
        orderDoc.email = email.trim().slice(0, VALIDATION_LIMITS.emailMax);
      }
      if (postalCode.trim()) {
        orderDoc.postalCode = postalCode.trim().slice(0, VALIDATION_LIMITS.postalCodeMax);
      }
      if (paymentReference.trim()) {
        orderDoc.paymentReference = paymentReference
          .trim()
          .slice(0, VALIDATION_LIMITS.paymentReferenceMax);
      }

      const trackingDoc = {
        orderCode,
        orderId,
        status: safeOrderStatus,
        paymentStatus: safePaymentStatus,
        city: city.trim().slice(0, VALIDATION_LIMITS.cityMax),
        courier: aiDecision.recommendedCourier,
        estimatedDelivery: aiDecision.estimatedDelivery,
        aiNote: aiDecision.customerMessage.slice(0, VALIDATION_LIMITS.aiNoteMax),
        totalAmount,
        updatedAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderDoc);
      batch.set(doc(db, 'order_tracking', orderCode), trackingDoc);

      try {
        await batch.commit();
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.WRITE, `orders/${orderId}`);
      }

      // Persist orderCode locally for quick guest lookup
      try {
        const prev = JSON.parse(localStorage.getItem('umr_recent_orders') || '[]');
        const next = [orderCode, ...(Array.isArray(prev) ? prev : [])].slice(0, 10);
        localStorage.setItem('umr_recent_orders', JSON.stringify(next));
      } catch {
        // ignore storage restrictions
      }

      setCompletedOrder({
        orderCode,
        courier: aiDecision.recommendedCourier,
        estimatedDelivery: aiDecision.estimatedDelivery,
        aiMessage: aiDecision.customerMessage,
        totalAmount,
      });
      onClearCart();
      setStep('success');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to place order right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs">
      <div
        dir={rtl ? 'rtl' : 'ltr'}
        className="flex h-full w-full max-w-lg flex-col border-l border-[#D4AF37]/25 bg-[#0E0C0D] text-[#FAF6EE] shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#D4AF37]/20 px-6 py-4">
          <h2 className="font-display text-2xl font-semibold text-[#E6C453]">
            {step === 'bag'
              ? t.bagTitle
              : step === 'checkout'
              ? t.checkoutTitle
              : t.orderSuccessTitle}
          </h2>
          <button
            type="button"
            onClick={() => {
              setStep('bag');
              onClose();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#FAF6EE]/70 hover:bg-[#FAF6EE]/10 hover:text-[#E6C453] cursor-pointer"
            aria-label="Close bag"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'bag' && (
            <>
              {items.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-sm text-[#FAF6EE]/65">{t.emptyBag}</p>
                </div>
              ) : (
                <div className="divide-y divide-[#D4AF37]/15">
                  {items.map((item) => {
                    const price =
                      item.product.salePrice > 0 && item.product.salePrice < item.product.price
                        ? item.product.salePrice
                        : item.product.price;
                    return (
                      <div key={item.product.id} className="flex gap-4 py-4">
                        <img
                          src={resolveProductImage(item.product.imageUrl, mediaMap)}
                          alt={item.product.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (!e.currentTarget.src.endsWith(BRAND_ASSETS.edpBottle)) {
                              e.currentTarget.src = BRAND_ASSETS.edpBottle;
                            }
                          }}
                          className="h-20 w-20 rounded-lg border border-[#D4AF37]/25 object-cover shrink-0"
                        />
                        <div className="flex flex-1 flex-col justify-between">
                          <div>
                            <h3 className="text-sm font-semibold text-[#FAF6EE]">
                              {item.product.title}
                            </h3>
                            <p className="mt-1 font-mono text-xs text-[#E6C453] tabular-nums">
                              Rs. {price.toLocaleString()} · {item.product.size}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center justify-between">
                            <div className="flex items-center rounded-md border border-[#D4AF37]/25 bg-[#191617]">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.product.id, item.qty - 1)}
                                className="flex h-8 w-8 items-center justify-center hover:bg-[#D4AF37]/15 cursor-pointer"
                                aria-label="Decrease"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-8 text-center font-mono text-xs tabular-nums">
                                {item.qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.product.id, item.qty + 1)}
                                className="flex h-8 w-8 items-center justify-center hover:bg-[#D4AF37]/15 cursor-pointer"
                                aria-label="Increase"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.product.id)}
                              className="p-2 text-[#FAF6EE]/50 hover:text-[#F87171] cursor-pointer"
                              aria-label="Remove item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="umr-checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
              {errorMsg && (
                <div className="rounded-lg border border-[#F87171]/40 bg-[#F87171]/10 p-3 text-xs font-medium text-[#FCA5A5]">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">{t.fullName}</label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.customerNameMax}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-2 text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/40 focus:border-[#D4AF37] focus:outline-none"
                  placeholder="e.g. Bilal Ahmed"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#FAF6EE]">{t.phone}</label>
                  <input
                    type="tel"
                    required
                    maxLength={VALIDATION_LIMITS.phoneMax}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-2 font-mono text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/40 focus:border-[#D4AF37] focus:outline-none"
                    placeholder="0300-1234567"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#FAF6EE]">{t.city}</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-2 text-sm text-[#FAF6EE] focus:border-[#D4AF37] focus:outline-none"
                  >
                    {PAKISTAN_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FAF6EE]">{t.address}</label>
                <textarea
                  required
                  rows={2}
                  maxLength={VALIDATION_LIMITS.addressMax}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-2 text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/40 focus:border-[#D4AF37] focus:outline-none"
                  placeholder="House / Flat No., Street, Sector / Area, Landmark"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#FAF6EE]">
                    {t.emailOptional}
                  </label>
                  <input
                    type="email"
                    maxLength={VALIDATION_LIMITS.emailMax}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-2 text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/40 focus:border-[#D4AF37] focus:outline-none"
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#FAF6EE]">
                    {t.postalCode}
                  </label>
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.postalCodeMax}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-3 py-2 font-mono text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/40 focus:border-[#D4AF37] focus:outline-none"
                    placeholder="75500"
                  />
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="border-t border-[#D4AF37]/15 pt-4">
                <p className="text-xs font-semibold text-[#FAF6EE]">{t.paymentMethodTitle}</p>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {settings.codEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('COD')}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        paymentMethod === 'COD'
                          ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                          : 'border-[#D4AF37]/20 bg-[#191617] hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <Truck className="mt-0.5 h-4 w-4 text-[#E6C453] shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-[#FAF6EE]">{t.codLabel}</p>
                        <p className="mt-0.5 text-[11px] text-[#FAF6EE]/65">{t.codDesc}</p>
                      </div>
                    </button>
                  )}

                  {settings.onlinePaymentEnabled &&
                    (['Easypaisa', 'JazzCash', 'BankTransfer'] as PaymentMethod[])
                      .filter((m) => {
                        if (m === 'Easypaisa') {
                          return Boolean(
                            settings.easypaisaNumber &&
                              !settings.easypaisaNumber.includes('Configure in Admin')
                          );
                        }
                        if (m === 'JazzCash') {
                          return Boolean(
                            settings.jazzcashNumber &&
                              !settings.jazzcashNumber.includes('Configure in Admin')
                          );
                        }
                        if (m === 'BankTransfer') {
                          return Boolean(
                            settings.bankIban && !settings.bankIban.includes('Configure in Admin')
                          );
                        }
                        return true;
                      })
                      .map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                            paymentMethod === m
                              ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                              : 'border-[#D4AF37]/20 bg-[#191617] hover:border-[#D4AF37]/50'
                          }`}
                        >
                          <CreditCard className="mt-0.5 h-4 w-4 text-[#E6C453] shrink-0" />
                          <div>
                            <p className="text-xs font-semibold text-[#FAF6EE]">
                              {m === 'BankTransfer' ? 'Bank Transfer (Raast)' : m}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#FAF6EE]/65">{t.onlineLabel}</p>
                          </div>
                        </button>
                      ))}
                </div>

                {paymentMethod !== 'COD' && (
                  <div className="mt-3 rounded-lg border border-[#D4AF37]/30 bg-[#191617] p-3.5 text-xs">
                    {paymentMethod === 'JazzCash' && (
                      <p className="text-[#FAF6EE]">
                        Send <strong>Rs. {totalAmount.toLocaleString()}</strong> to JazzCash:{' '}
                        <span className="font-mono font-semibold text-[#E6C453]">
                          {settings.jazzcashNumber}
                        </span>
                      </p>
                    )}
                    {paymentMethod === 'Easypaisa' && (
                      <p className="text-[#FAF6EE]">
                        Send <strong>Rs. {totalAmount.toLocaleString()}</strong> to Easypaisa:{' '}
                        <span className="font-mono font-semibold text-[#E6C453]">
                          {settings.easypaisaNumber}
                        </span>
                      </p>
                    )}
                    {paymentMethod === 'BankTransfer' && (
                      <p className="text-[#FAF6EE]">
                        Transfer <strong>Rs. {totalAmount.toLocaleString()}</strong> to IBAN:{' '}
                        <span className="font-mono font-semibold break-all text-[#E6C453]">
                          {settings.bankIban}
                        </span>
                      </p>
                    )}
                    {paymentMethod === 'Card' && (
                      <p className="text-[#FAF6EE]">
                        Enter your card authorization reference or payment slip ID for instant verification.
                      </p>
                    )}
                    <label className="mt-3 block font-semibold text-[#FAF6EE]">
                      {t.paymentRefLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.paymentReferenceMax}
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="e.g. TXN-8849201"
                      className="mt-1.5 min-h-[38px] w-full rounded-md border border-[#D4AF37]/25 bg-[#080708] px-3 py-1.5 font-mono text-xs text-[#FAF6EE] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </form>
          )}

          {step === 'success' && completedOrder && (
            <div className="space-y-5 py-4">
              <div className="rounded-xl border border-[#34D399]/35 bg-[#121011] p-6">
                <div className="flex items-center gap-3 text-[#34D399]">
                  <CheckCircle2 className="h-6 w-6 shrink-0" />
                  <h3 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                    {t.orderSuccessTitle}
                  </h3>
                </div>

                <div className="mt-5 space-y-3 border-t border-[#D4AF37]/15 pt-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#FAF6EE]/65">{t.orderCodeLabel}</span>
                    <span className="font-mono font-semibold text-[#E6C453]">
                      {completedOrder.orderCode}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#FAF6EE]/65">Courier Partner</span>
                    <span className="font-medium text-[#FAF6EE]">{completedOrder.courier}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#FAF6EE]/65">Estimated Arrival</span>
                    <span className="font-medium text-[#FAF6EE]">
                      {completedOrder.estimatedDelivery}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#FAF6EE]/65">{t.total}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#E6C453]">
                      Rs. {completedOrder.totalAmount.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="mt-5 rounded-lg border border-[#D4AF37]/20 bg-[#191617] p-4 text-xs leading-relaxed text-[#FAF6EE]/85">
                  <p className="font-semibold text-[#E6C453]">AI Dispatch Confirmation</p>
                  <p className="mt-1">{completedOrder.aiMessage}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const code = completedOrder.orderCode;
                  setStep('bag');
                  onClose();
                  onOrderComplete(code);
                }}
                className="w-full min-h-[44px] rounded-lg bg-[#D4AF37] py-3 text-sm font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
              >
                {t.trackBtn} ({completedOrder.orderCode})
              </button>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {step !== 'success' && items.length > 0 && (
          <div className="border-t border-[#D4AF37]/20 bg-[#121011] px-6 py-4">
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[#FAF6EE]/70">
                <span>{t.subtotal}</span>
                <span className="font-mono">Rs. {subtotal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-[#FAF6EE]/70">
                <span>{t.shipping}</span>
                <span className="font-mono">
                  {shippingFee === 0 ? t.freeShipping : `Rs. ${shippingFee.toLocaleString()}`}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#D4AF37]/15 pt-2 text-sm font-semibold text-[#FAF6EE]">
                <span>{t.total}</span>
                <span className="font-mono text-[#E6C453]">Rs. {totalAmount.toLocaleString()}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="mt-4 w-full min-h-[44px] rounded-lg bg-[#D4AF37] py-3 text-sm font-bold text-[#080708] transition-colors hover:bg-[#E6C453] cursor-pointer"
              >
                {t.proceedCheckout}
              </button>
            ) : (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep('bag')}
                  className="min-h-[44px] rounded-lg border border-[#D4AF37]/30 px-4 py-2.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#D4AF37] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="umr-checkout-form"
                  disabled={submitting}
                  className="inline-flex flex-1 min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="truncate">{t.aiProcessingOrder}</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span className="truncate">{t.placeOrderBtn}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
