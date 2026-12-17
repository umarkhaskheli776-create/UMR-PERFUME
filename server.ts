import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FOUNDER_EMAIL = 'umarkhaskheli776@gmail.com';

const UPLOADS_DIR = path.resolve(__dirname, 'public', 'uploads');
const ADS_DIR = path.resolve(__dirname, 'public', 'ads');
const AUDIO_DIR = path.resolve(__dirname, 'public', 'audio');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(ADS_DIR, { recursive: true });
fs.mkdirSync(AUDIO_DIR, { recursive: true });

function getFirebaseApiKey(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  } catch {
    return '';
  }
}

const FIREBASE_WEB_API_KEY = getFirebaseApiKey();

async function verifyFounderIdToken(authHeader: string | undefined): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !FIREBASE_WEB_API_KEY) return false;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u || !u.email || u.emailVerified !== true) return false;
    return u.email.toLowerCase() === FOUNDER_EMAIL.toLowerCase();
  } catch {
    return false;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsAi: GoogleGenAI | null = null;
function getTtsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily/i.test(msg);
}

function extractReadableGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'AI service unavailable.');
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // not JSON
  }
  if (/503|UNAVAILABLE|high demand/i.test(raw)) {
    return 'AI server is temporarily busy due to high demand. Please try again in a few seconds.';
  }
  return raw;
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: {
    contents: string;
    config?: Record<string, unknown>;
  }
) {
  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let lastError: unknown;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const isLastModel = i === models.length - 1;
    try {
      const call = ai.models.generateContent({
        model,
        contents: params.contents,
        ...(params.config ? { config: params.config } : {}),
      });
      if (isLastModel) {
        return await call;
      }
      return await Promise.race([
        call,
        new Promise<never>((_resolve, reject) =>
          setTimeout(() => reject(new Error('503 Primary model timeout')), 12000)
        ),
      ]);
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err) || isLastModel) {
        throw err;
      }
    }
  }

  throw lastError;
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

const ALLOWED_LOGO_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

const ALLOWED_VIDEO_MIMES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

async function createServer() {
  const app = express();

  // Serve public ads & uploaded logos/videos directly in both dev and production
  app.use('/uploads', express.static(UPLOADS_DIR), (_req, res) => {
    res.status(404).end();
  });
  app.use('/ads', express.static(ADS_DIR), (_req, res) => {
    res.status(404).end();
  });
  app.use('/audio', express.static(AUDIO_DIR), (_req, res) => {
    res.status(404).end();
  });

  // Dedicated larger JSON parser for authenticated admin media uploads
  app.post(
    '/api/admin/upload-media',
    express.json({ limit: '32mb' }),
    async (req, res) => {
      try {
        const authorized = await verifyFounderIdToken(req.headers.authorization);
        if (!authorized) {
          return res.status(403).json({ error: 'Founder authentication required for uploads.' });
        }

        const body = req.body ?? {};
        const kind = body.kind === 'video' ? 'video' : 'logo';
        const mimeType = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : '';
        const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';

        const extMap = kind === 'video' ? ALLOWED_VIDEO_MIMES : ALLOWED_LOGO_MIMES;
        const ext = extMap[mimeType];
        if (!ext) {
          return res.status(400).json({ error: `Unsupported ${kind} file type.` });
        }

        const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
        const buffer = Buffer.from(cleanBase64, 'base64');
        const maxBytes = kind === 'video' ? 24 * 1024 * 1024 : 3 * 1024 * 1024;
        if (buffer.length === 0 || buffer.length > maxBytes) {
          return res.status(400).json({
            error: `File exceeds ${kind === 'video' ? '24 MB' : '3 MB'} size limit.`,
          });
        }

        const safeName = `${kind}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, safeName);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          return res.status(400).json({ error: 'Invalid upload destination.' });
        }

        fs.writeFileSync(targetPath, buffer);
        return res.json({ url: `/uploads/${safeName}` });
      } catch (err) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'Upload failed.',
        });
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'UMR PERFUME Server' });
  });

  const resolveOrigin = (req: express.Request) => {
    const proto = req.headers['x-forwarded-proto']?.toString().split(',')[0] || req.protocol || 'https';
    const host = req.get('host') || '';
    const isLocal = host.startsWith('127.0.0.1') || host.startsWith('localhost');
    if (host && !isLocal) return `${proto}://${host}`;
    return (
      process.env.APP_URL?.replace(/\/$/, '') ||
      'https://ais-pre-hkzfjpclr72nzwdshmyn2y-159375062290.asia-east1.run.app'
    );
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolveOrigin(req);
    res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolveOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const routes = [
      { path: '/', priority: '1.0', changefreq: 'daily' },
      { path: '/privacy-policy', priority: '0.6', changefreq: 'monthly' },
      { path: '/terms', priority: '0.5', changefreq: 'monthly' },
      { path: '/shipping-policy', priority: '0.7', changefreq: 'monthly' },
      { path: '/return-policy', priority: '0.6', changefreq: 'monthly' },
    ];
    const urlEntries = routes
      .map(
        (r) =>
          `  <url>\n    <loc>${origin}${r.path}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`
      )
      .join('\n');

    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>`
      );
  });

  // Static & cached Pakistani Urdu female welcome voice via Gemini 3.8 TTS
  app.get('/api/audio/welcome', async (_req, res) => {
    try {
      const welcomeFile = path.resolve(AUDIO_DIR, 'welcome-umr-ur.wav');
      if (fs.existsSync(welcomeFile)) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=604800');
        return res.sendFile(welcomeFile);
      }

      const ttsAi = getTtsGeminiClient();
      const ttsResponse = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'السلام علیکم! یو ایم آر پرفیوم میں خوش آمدید۔ عمر خاصخیلی کی خاص لگژری خوشبوؤں کی دنیا میں آپ کا دل سے استقبال ہے۔',
                speechMetadata: {
                  style: 'Warm, graceful Pakistani Urdu-speaking luxury boutique female host speaking clear, natural Pakistani Urdu',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio =
        ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'Gemini TTS returned no audio data.' });
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      fs.writeFileSync(welcomeFile, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      return res.send(wavBuffer);
    } catch (err) {
      return res.status(500).json({ error: extractReadableGeminiError(err) });
    }
  });

  // 0. Authenticated Founder Courier Pickup Booking (PostEx Merchant API v3 or Portal Fallback)
  app.post('/api/admin/book-courier', async (req, res) => {
    try {
      const authorized = await verifyFounderIdToken(req.headers.authorization);
      if (!authorized) {
        return res.status(403).json({ error: 'Founder authentication required for courier dispatch.' });
      }

      const body = req.body ?? {};
      const orderCode = sanitizeText(body.orderCode, 40);
      const courier = sanitizeText(body.courier, 60) || 'PostEx COD';
      const customerName = sanitizeText(body.customerName, 100);
      const customerPhone = sanitizeText(body.customerPhone, 30);
      const cityName = sanitizeText(body.cityName, 60);
      const customerAddress = sanitizeText(body.customerAddress, 300);
      const pickupAddressCode = sanitizeText(body.pickupAddressCode, 60);
      const remarks = sanitizeText(body.remarks, 200);
      const invoicePayment = Math.max(0, Math.round(Number(body.invoicePayment || 0)));
      const itemsCount = Math.max(1, Math.min(50, Math.round(Number(body.itemsCount || 1))));

      if (!orderCode || !customerName || !customerPhone || !cityName || !customerAddress) {
        return res.status(400).json({ error: 'Missing required parcel delivery details.' });
      }

      const portalMap: Record<string, string> = {
        'PostEx COD': 'https://merchant.postex.pk',
        'Call Courier': 'https://callcourier.com.pk',
        'Trax Logistics': 'https://sonic.pk',
        'Leopards Courier': 'https://www.leopardscourier.com',
      };
      const portalUrl = portalMap[courier] || 'https://merchant.postex.pk';

      if (courier !== 'PostEx COD') {
        return res.json({
          bookedViaApi: false,
          reason: 'portal_dispatch',
          courier,
          portalUrl,
          message: `${courier} selected (low-cost doorstep pickup). Use "Export Pickup CSV" or "Copy Pickup Slip" to dispatch via ${courier} merchant portal, then enter your CN number.`,
        });
      }

      const postexToken = process.env.POSTEX_API_TOKEN?.trim();
      if (!postexToken) {
        return res.json({
          bookedViaApi: false,
          reason: 'merchant_token_missing',
          courier: 'PostEx COD',
          portalUrl,
          message:
            'PostEx Merchant API token (POSTEX_API_TOKEN) is not added in server Secrets yet. Register a free COD pickup account on merchant.postex.pk, or export the Pickup CSV below to book your rider immediately.',
        });
      }

      const payload: Record<string, unknown> = {
        transactionId: orderCode,
        orderType: 'Normal',
        cityName,
        customerName,
        customerPhone,
        customerAddress,
        invoicePayment,
        emsCreation: false,
        items: itemsCount,
        weight: Number((itemsCount * 0.3).toFixed(2)),
        remarks: remarks || 'UMR PERFUME 30ML Bottle - Handle With Care',
      };
      if (pickupAddressCode) {
        payload.pickupAddressCode = pickupAddressCode;
      }

      const postexRes = await fetch(
        'https://api.postex.pk/services/integration/api/order/v3/create-order',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            token: postexToken,
          },
          body: JSON.stringify(payload),
        }
      );

      const postexJson = (await postexRes.json().catch(() => ({}))) as {
        statusCode?: string;
        statusMessage?: string;
        dist?: { trackingNumber?: string; orderStatus?: string };
      };

      if (!postexRes.ok || !postexJson?.dist?.trackingNumber) {
        return res.status(400).json({
          error:
            postexJson?.statusMessage ||
            `PostEx rejected booking (HTTP ${postexRes.status}). Check Pickup Address Code and city spelling.`,
        });
      }

      return res.json({
        bookedViaApi: true,
        courier: 'PostEx COD',
        trackingNumber: String(postexJson.dist.trackingNumber),
        message: 'PostEx rider doorstep pickup booked successfully.',
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Courier pickup booking failed.',
      });
    }
  });

  // 1. AI Order Verification, Courier Routing & Payment Screening
  app.post('/api/ai/process-order', async (req, res) => {
    try {
      const body = req.body ?? {};
      const customerName = sanitizeText(body.customerName, 100);
      const phone = sanitizeText(body.phone, 30);
      const city = sanitizeText(body.city, 60);
      const address = sanitizeText(body.address, 300);
      const paymentMethod = sanitizeText(body.paymentMethod, 30);
      const paymentReference = sanitizeText(body.paymentReference, 100);
      const preferredCourier = sanitizeText(body.preferredCourier, 60) || 'PostEx COD';
      const language = sanitizeText(body.language, 20) || 'en';
      const totalAmount = Number(body.totalAmount || 0);
      const maxCodLimit = Number(body.maxCodLimit || 15000);
      const autopilotEnabled = Boolean(body.aiAutopilotEnabled ?? true);
      const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];

      if (!customerName || !phone || !city || !address || items.length === 0) {
        return res.status(400).json({ error: 'Missing required order fields for AI processing.' });
      }

      const ai = getGeminiClient();

      const prompt = `You are the automated AI Order & Logistics Operations Manager for UMR PERFUME (luxury 30ML Pakistani fragrance brand founded by Umar Khaskheli, delivering nationwide in Pakistan).

Analyze this incoming customer order and determine automated fulfillment routing, payment verification status, and courier dispatch:
- Customer Name: ${customerName}
- Phone: ${phone}
- City: ${city}
- Street Address: ${address}
- Payment Method: ${paymentMethod}
- Payment Reference / Txn ID: ${paymentReference || 'None provided'}
- Total Amount (PKR): ${totalAmount}
- Max Auto-Approve COD Limit (PKR): ${maxCodLimit}
- AI Autopilot Active: ${autopilotEnabled}
- Customer Language: ${language} (en = English, ur = Urdu script, sd = Sindhi script, roman = Roman Urdu)
- Items: ${JSON.stringify(items.map((i: Record<string, unknown>) => ({ title: String(i.title || '').slice(0, 100), qty: Number(i.qty || 1) })))}

Rules:
1. Check if Pakistani phone format looks reasonable (e.g. 03XX or +923XX or landline, 10-13 digits) and address has street/house/sector/area details.
2. For COD: if AI Autopilot is active, risk is low, and totalAmount <= maxCodLimit, set approved=true and recommendedStatus="ai_confirmed", paymentStatus="unpaid_cod". If phone/address is suspicious or total > maxCodLimit, set approved=false, recommendedStatus="pending_verification", paymentStatus="flagged".
3. For JazzCash / Easypaisa / BankTransfer: if a valid-looking transaction reference is present, set paymentStatus="pending_verification" and if autopilot is active + address valid, approved=true, recommendedStatus="ai_confirmed"; otherwise flagged or pending_verification.
4. For Card: set paymentStatus="pending_verification".
5. Prioritize low-cost Pakistani COD couriers that offer free doorstep home pickup: default to "${preferredCourier}" when appropriate, choosing among "PostEx COD", "Call Courier", "Trax Logistics", or "Leopards Courier" (for remote towns).
6. Write customerMessage warmly in the customer's chosen language (${language}).
7. Write a concise 1-sentence adminSummary in English for Umar Khaskheli.`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              approved: { type: Type.BOOLEAN },
              recommendedStatus: { type: Type.STRING },
              paymentStatus: { type: Type.STRING },
              riskLevel: { type: Type.STRING },
              recommendedCourier: { type: Type.STRING },
              estimatedDelivery: { type: Type.STRING },
              customerMessage: { type: Type.STRING },
              adminSummary: { type: Type.STRING },
            },
            required: [
              'approved',
              'recommendedStatus',
              'paymentStatus',
              'riskLevel',
              'recommendedCourier',
              'estimatedDelivery',
              'customerMessage',
              'adminSummary',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      return res.json(parsed);
    } catch (err) {
      return res.status(500).json({ error: extractReadableGeminiError(err) });
    }
  });

  // 2. Multilingual Fragrance Concierge & Order Support (Category-Focused)
  app.post('/api/ai/concierge', async (req, res) => {
    try {
      const body = req.body ?? {};
      const message = sanitizeText(body.message, 600);
      const language = sanitizeText(body.language, 20) || 'en';
      const selectedCategory = sanitizeText(body.selectedCategory, 60);
      const catalog = Array.isArray(body.catalog) ? body.catalog.slice(0, 30) : [];
      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const trackingInfo = body.trackingInfo ? JSON.stringify(body.trackingInfo).slice(0, 600) : null;
      const storeInfo = body.storeInfo && typeof body.storeInfo === 'object' ? body.storeInfo : {};

      if (!message) {
        return res.status(400).json({ error: 'Message is required.' });
      }

      const ai = getGeminiClient();

      const liveCatalog = catalog.map((p: Record<string, unknown>) => ({
        title: p.title,
        category: p.category,
        size: p.size,
        price: p.price,
        salePrice: p.salePrice,
        stock: p.stock,
        longevity: p.longevity,
        notesTop: p.notesTop,
        notesHeart: p.notesHeart,
        notesBase: p.notesBase,
        description: p.description,
      }));

      const paymentSummary = [
        storeInfo.codEnabled !== false ? 'Cash on Delivery (COD) nationwide' : null,
        storeInfo.easypaisaNumber ? `Easypaisa (${storeInfo.easypaisaNumber})` : null,
        storeInfo.jazzcashNumber ? `JazzCash (${storeInfo.jazzcashNumber})` : null,
        storeInfo.bankIban ? `Bank Transfer / Raast (${storeInfo.bankIban})` : null,
      ]
        .filter(Boolean)
        .join(', ');

      const deliveryFee = Number(storeInfo.standardDeliveryFee ?? 160);
      const freeThreshold = Number(storeInfo.freeDeliveryThreshold ?? 4000);
      const courierName = sanitizeText(storeInfo.preferredCourier, 60) || 'PostEx COD / Call Courier / Trax';

      const systemInstruction = `You are the VIP Fragrance Concierge & Automated Support Agent for UMR PERFUME, a luxury Pakistani fragrance house founded by Umar Khaskheli (Grand Launch: January 1, 2027, nationwide delivery from Karachi across Pakistan).

Language Rule:
- Reply in the customer's chosen language (${language}: 'en'=English, 'ur'=Urdu script, 'sd'=Sindhi script, 'roman'=Roman Urdu), OR mirror the exact language/script the customer writes in (e.g., if they write Roman Urdu, reply in clear, warm Roman Urdu).

Strict Category & Topic Focus Rule:
- Identify the specific category or topic of the customer's question${selectedCategory && selectedCategory !== 'all' ? ` (Customer explicitly selected category focus: "${selectedCategory}")` : ''}.
- Answer STRICTLY about the requested category, perfume, or topic:
  1. If they ask about a specific fragrance category (e.g. "Oud & Amber", "Fresh Aquatic", men's, ladies', summer, winter, evening), ONLY recommend and detail perfumes from that matching category using their exact title, sale/regular PKR price, size, stock status, longevity, and notes. Do not clutter the answer with unrelated categories unless they ask to compare.
  2. If they ask about Payment / COD / Easypaisa / JazzCash / Bank: answer specifically with the live active payment options: ${paymentSummary || 'Cash on Delivery (COD) nationwide'}.
  3. If they ask about Delivery / Shipping / Courier / Tracking: answer specifically with the delivery fee (Rs. ${deliveryFee}, free on orders Rs. ${freeThreshold.toLocaleString()}+), courier (${courierName}), 2-4 day delivery across Pakistan, and the Track Order page using their UMR-XXXX order code.
  4. If a requested category has no matching perfume in the live catalog, politely say what is currently available and offer to help.
- Never invent prices, fake discounts, unconfigured bank numbers, or fake tracking numbers.
- Keep replies concise (under 120 words), well-structured, and helpful.

Live Product Catalog:
${JSON.stringify(liveCatalog)}
${trackingInfo ? `Live tracking info referenced: ${trackingInfo}` : ''}`;

      const formattedHistory = history
        .map((m: Record<string, unknown>) => `${m.role === 'user' ? 'Customer' : 'Concierge'}: ${String(m.text || '').slice(0, 400)}`)
        .join('\n');

      const prompt = formattedHistory
        ? `${formattedHistory}\nCustomer: ${message}\nConcierge:`
        : `Customer: ${message}\nConcierge:`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      return res.json({ reply: (response.text ?? '').trim() });
    } catch (err) {
      return res.status(500).json({ error: extractReadableGeminiError(err) });
    }
  });

  // 3. Admin AI Operations Copilot
  app.post('/api/ai/admin-copilot', async (req, res) => {
    try {
      const body = req.body ?? {};
      const instruction = sanitizeText(body.instruction, 600);
      const summaryContext = body.context ? JSON.stringify(body.context).slice(0, 3500) : '{}';

      if (!instruction) {
        return res.status(400).json({ error: 'Instruction is required.' });
      }

      const ai = getGeminiClient();
      const response = await generateContentWithRetry(ai, {
        contents: `You are Umar Khaskheli's Executive AI Store Manager for UMR PERFUME.
Live store telemetry & catalog context:
${summaryContext}

Founder's request:
${instruction}

Provide actionable, crisp business recommendations, inventory alerts, courier optimizations, or luxury copywriting directly tailored to Pakistani e-commerce (PKR pricing, COD management, PostEx/Call Courier/Trax dispatch). If asked in Urdu or Roman Urdu, respond in that language; otherwise respond in clear English.`,
      });

      return res.json({ reply: (response.text ?? '').trim() });
    } catch (err) {
      return res.status(500).json({ error: extractReadableGeminiError(err) });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UMR PERFUME server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
