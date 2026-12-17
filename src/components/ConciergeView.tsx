import React, { useMemo, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { isRTL, TRANSLATIONS } from '../data/translations';
import type { Language, Product, StoreSettings } from '../types';

interface ConciergeViewProps {
  language: Language;
  products: Product[];
  settings: StoreSettings;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export const ConciergeView: React.FC<ConciergeViewProps> = ({
  language,
  products,
  settings,
}) => {
  const t = TRANSLATIONS[language];
  const rtl = isRTL(language);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text:
        language === 'ur'
          ? 'السلام علیکم! عمر پرفیوم (UMR PERFUME) میں خوش آمدید۔ نیچے سے کیٹیگری منتخب کریں یا کوئی بھی سوال پوچھیں۔'
          : language === 'sd'
          ? 'السلام عليڪم! UMR PERFUME ۾ ڀليڪار. هيٺان ڪيٽيگري چونڊيو يا پنهنجو سوال پڇو.'
          : language === 'roman'
          ? 'Assalam-o-Alaikum! UMR PERFUME mein khush aamdeed. Neeche se category chunein ya koi bhi sawal poochein — AI usi category ke mutabiq jawab dega.'
          : 'Welcome to UMR PERFUME by Umar Khaskheli. Pick a category below or ask any question — I will answer specifically for your chosen scent category, payments, or delivery.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const categoryTopics = useMemo(() => {
    const productCats = Array.from(
      new Set(
        products
          .filter((p) => p.isActive !== false && p.category)
          .map((p) => p.category.trim())
      )
    );
    return ['all', ...productCats, 'Payment & COD', 'Delivery & Tracking'];
  }, [products]);

  const sendMessage = async (textToSend?: string, overrideCategory?: string) => {
    const queryText = (textToSend ?? input).trim();
    if (!queryText || loading) return;

    const categoryToSend = overrideCategory ?? selectedCategory;
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: queryText }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: queryText,
          language,
          selectedCategory: categoryToSend,
          catalog: products.filter((p) => p.isActive !== false),
          storeInfo: {
            codEnabled: settings.codEnabled,
            easypaisaNumber: settings.easypaisaNumber,
            jazzcashNumber: settings.jazzcashNumber,
            bankIban: settings.bankIban,
            standardDeliveryFee: settings.standardDeliveryFee,
            freeDeliveryThreshold: settings.freeDeliveryThreshold,
            preferredCourier: settings.preferredCourier,
          },
          history: nextMessages.slice(-8),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Concierge unavailable.');
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'AI Concierge is temporarily busy. Please try again in a moment.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = useMemo(() => {
    const firstCat = products.find((p) => p.isActive !== false)?.category || 'Oud & Amber';
    return [
      { label: `${firstCat} perfumes & prices`, cat: firstCat },
      { label: 'How does Cash on Delivery & Easypaisa work?', cat: 'Payment & COD' },
      { label: 'Delivery charges & parcel tracking?', cat: 'Delivery & Tracking' },
      { label: 'Urdu / Roman Urdu mein guide karein', cat: 'all' },
    ];
  }, [products]);

  return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="mx-auto max-w-4xl px-4 py-10 pb-28 sm:px-6 md:pb-14">
      <div className="overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#121011]">
        <div className="border-b border-[#D4AF37]/20 bg-[#080708] px-6 py-5 text-[#FAF6EE]">
          <p className="text-xs font-semibold text-[#E6C453]">
            Category-Focused Multilingual AI Support
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#FAF6EE]">
            {t.conciergeTitle}
          </h1>
        </div>

        {/* Category Focus Selector */}
        <div className="border-b border-[#D4AF37]/15 bg-[#191617] px-6 py-3">
          <p className="mb-2 text-[11px] font-semibold text-[#FAF6EE]/65">
            Select Topic / Perfume Category:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {categoryTopics.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  if (cat !== 'all') {
                    sendMessage(`Tell me about ${cat}`, cat);
                  }
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#D4AF37] text-[#080708]'
                    : 'border border-[#D4AF37]/25 bg-[#121011] text-[#FAF6EE]/80 hover:border-[#D4AF37] hover:text-[#E6C453]'
                }`}
              >
                {cat === 'all' ? 'All Categories' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-[#D4AF37]/15 bg-[#0E0C0D] px-6 py-3">
          {quickPrompts.map((qp) => (
            <button
              key={qp.label}
              type="button"
              onClick={() => {
                setSelectedCategory(qp.cat);
                sendMessage(qp.label, qp.cat);
              }}
              className="rounded-lg border border-[#D4AF37]/20 bg-[#121011] px-3 py-1.5 text-xs font-medium text-[#FAF6EE]/80 hover:border-[#D4AF37] hover:text-[#E6C453] cursor-pointer"
            >
              {qp.label}
            </button>
          ))}
        </div>

        <div className="max-h-[440px] min-h-[300px] space-y-4 overflow-y-auto p-6">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#D4AF37] font-medium text-[#080708]'
                    : 'border border-[#D4AF37]/20 bg-[#191617] text-[#FAF6EE]'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#FAF6EE]/65">
              <Loader2 className="h-4 w-4 animate-spin text-[#E6C453]" />
              <span>Composing reply...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex gap-3 border-t border-[#D4AF37]/20 bg-[#0E0C0D] p-4"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.conciergePlaceholder}
            className="min-h-[44px] flex-1 rounded-lg border border-[#D4AF37]/25 bg-[#191617] px-4 py-2 text-sm text-[#FAF6EE] placeholder:text-[#FAF6EE]/45 focus:border-[#D4AF37] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>{t.conciergeSend}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
