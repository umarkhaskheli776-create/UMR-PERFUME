import type { AdVideo, Product, StoreSettings } from '../types';

export const BRAND_ASSETS = {
  logo: '/assets/aistudio/file_0000000041ec820884eaf7d5894b5768_8c0f87d5.png',
  hero: '/src/assets/images/hero_umr_atelier_1796727176549.jpg',
  craft: '/src/assets/images/craftsmanship_oud_botanicals_1796727178805.jpg',
  edpBottle: '/src/assets/images/product_umr_edp_30ml_1796727176936.jpg',
  coolWaterBottle: '/src/assets/images/product_umr_cool_water_30ml_1796727175253.jpg',
};

export const DEFAULT_PRODUCTS: Product[] = [
  {
    id: 'umr-edp-30ml',
    title: 'UMR PERFUME Eau de Parfum 30 ML',
    subtitle: 'Signature Amber Bottle with Gold Crown Emblem',
    description:
      'UMR PERFUME Eau de Parfum 30 ML in amber bottle with gold crown logo - luxury fragrance brand founded by Umar Khaskheli, premium 30ML',
    category: 'Oud & Amber',
    size: '30ML',
    price: 2500,
    salePrice: 2200,
    stock: 48,
    soldCount: 126,
    imageUrl: BRAND_ASSETS.edpBottle,
    notesTop: 'Kashmiri Saffron, Calabrian Bergamot, Pink Pepper',
    notesHeart: 'Damask Rose, Warm Amber Resin, Velvet Cardamom',
    notesBase: 'Royal Agarwood Oud, Mysore Sandalwood, Golden Musk',
    longevity: '10–12 Hours Extrait Projection',
    isActive: true,
    featured: true,
  },
  {
    id: 'umr-cool-water-30ml',
    title: 'UMR Cool Water Perfume for Men – 30ML | Fresh Aquatic Fragrance',
    subtitle: 'Crisp Oceanic Elegance for Daily & Executive Wear',
    description:
      'Fresh, cool and elegant scent for men — clean and confident impression. Perfect for daily wear, office, casual outings and special occasions. Size: 30ML, Type: Fresh & Aquatic',
    category: 'Fresh & Aquatic',
    size: '30ML',
    price: 2500,
    salePrice: 2200,
    stock: 64,
    soldCount: 94,
    imageUrl: BRAND_ASSETS.coolWaterBottle,
    notesTop: 'Ocean Sea Spray, Crisp Mint, Sicilian Lemon',
    notesHeart: 'French Lavender, Neroli Blossom, Rosemary',
    notesBase: 'Atlas Cedarwood, Driftwood, White Musk',
    longevity: '8–10 Hours Clean Sillage',
    isActive: true,
    featured: true,
  },
];

export interface CourierPartnerInfo {
  id: string;
  name: string;
  rateRange: string;
  pickupInfo: string;
  bestFor: string;
  portalUrl: string;
  supportsDirectApi: boolean;
}

export const BUDGET_COURIER_PARTNERS: CourierPartnerInfo[] = [
  {
    id: 'PostEx COD',
    name: 'PostEx COD',
    rateRange: 'Rs. 160 – 190 / parcel',
    pickupInfo: 'Free Home / Store Rider Pickup',
    bestFor: 'Low COD rates, fast cash settlement & 1-click API booking',
    portalUrl: 'https://merchant.postex.pk',
    supportsDirectApi: true,
  },
  {
    id: 'Call Courier',
    name: 'Call Courier',
    rateRange: 'Rs. 150 – 175 / parcel',
    pickupInfo: 'Free Home Pickup Across Pakistan',
    bestFor: 'Lowest delivery charges for small 30ML perfume parcels',
    portalUrl: 'https://callcourier.com.pk',
    supportsDirectApi: false,
  },
  {
    id: 'Trax Logistics',
    name: 'Trax Logistics',
    rateRange: 'Rs. 170 – 195 / parcel',
    pickupInfo: 'Free Doorstep Pickup',
    bestFor: 'Affordable major-city & nationwide COD e-commerce',
    portalUrl: 'https://sonic.pk',
    supportsDirectApi: false,
  },
  {
    id: 'Leopards Courier',
    name: 'Leopards Courier',
    rateRange: 'Rs. 180 – 210 / parcel',
    pickupInfo: 'Free Doorstep COD Pickup',
    bestFor: 'Widest delivery reach to smaller towns & rural areas',
    portalUrl: 'https://www.leopardscourier.com',
    supportsDirectApi: false,
  },
];

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  brandName: 'UMR PERFUME',
  founderName: 'Umar Khaskheli',
  announcementText: 'Grand Launch January 1, 2027 · Low-Cost COD Delivery (Free Above Rs. 4,000)',
  freeDeliveryThreshold: 4000,
  standardDeliveryFee: 160,
  codEnabled: true,
  onlinePaymentEnabled: true,
  jazzcashNumber: '',
  easypaisaNumber: '03343391424',
  bankIban: '',
  aiAutopilotEnabled: true,
  aiAutoApproveMaxCod: 15000,
  launchDate: 'January 1, 2027',
  logoUrl: BRAND_ASSETS.logo,
  preferredCourier: 'PostEx COD',
  pickupCity: 'Karachi',
  pickupAddress: 'Gulshan-e-Iqbal Block 3, Quba Masjid Landmark',
  pickupPhone: '03343391424',
  pickupAddressCode: '',
  riderWhatsapp: '',
};

export interface PromoSlide {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  cropClass?: string;
  productId?: string;
}

export const PROMO_CAMPAIGN_SLIDES: PromoSlide[] = [
  {
    id: 'promo-gold-elixir',
    title: 'UMR PERFUME — Royal Black & Gold',
    subtitle: 'Signature Extrait de Parfum · Long-lasting royal amber & saffron projection.',
    imageUrl: '/assets/aistudio/Screenshot_20261209-165402_48368073.jpg',
    cropClass: 'object-cover object-top scale-[1.12]',
    productId: 'umr-edp-30ml',
  },
  {
    id: 'promo-khaskheli-edition',
    title: 'Luxury Fragrance for a Luxurious You',
    subtitle: 'UMR PERFUME Khaskheli Edition · Unisex Choice · Premium Long-Lasting Quality.',
    imageUrl: '/assets/aistudio/Screenshot_20261209-164756_957dbf98.jpg',
    cropClass: 'object-cover object-center scale-[1.22]',
    productId: 'umr-edp-30ml',
  },
  {
    id: 'promo-gold-mist',
    title: 'Crafted by Umar Khaskheli',
    subtitle: 'Exclusively bottled 30ML concentrates · Cash on Delivery nationwide across Pakistan.',
    imageUrl: '/assets/aistudio/Screenshot_20261209-165401_dd0ca8b6.jpg',
    cropClass: 'object-cover object-top scale-[1.12]',
    productId: 'umr-edp-30ml',
  },
  {
    id: 'promo-atelier-showcase',
    title: 'UMR PERFUME Boutique Collection',
    subtitle: 'Signature 30ML scents loved across Karachi, Lahore, Islamabad & 18+ cities.',
    imageUrl: '/assets/aistudio/Screenshot_20261209-165434_4a9a54a9.jpg',
    cropClass: 'object-cover object-center scale-[1.12]',
    productId: 'umr-cool-water-30ml',
  },
  {
    id: 'promo-signature-spray',
    title: 'Feel the Royal Difference',
    subtitle: 'Grand Launch January 1, 2027 · Pre-Launch Exclusive Prices from Rs. 2,200.',
    imageUrl: '/assets/aistudio/Screenshot_20261209-165407_665896a2.jpg',
    cropClass: 'object-cover object-top scale-[1.12]',
    productId: 'umr-edp-30ml',
  },
];

export const DEFAULT_AD_VIDEOS: AdVideo[] = [
  {
    id: 'ad-umr-edp-film',
    title: 'UMR Eau de Parfum 30ML — The Amber Crown Film',
    caption:
      'Experience royal agarwood, saffron, and warm amber bottled in signature black and gold.',
    videoUrl: '/ads/umr-edp-campaign.mp4',
    posterUrl: BRAND_ASSETS.hero,
    productId: 'umr-edp-30ml',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'ad-umr-cool-water-film',
    title: 'UMR Cool Water 30ML — Fresh Aquatic Campaign',
    caption:
      'Crisp oceanic mint and cedarwood engineered for daily confidence across Pakistan.',
    videoUrl: '/ads/umr-cool-water-campaign.mp4',
    posterUrl: BRAND_ASSETS.coolWaterBottle,
    productId: 'umr-cool-water-30ml',
    isActive: true,
    sortOrder: 2,
  },
];

export const PAKISTAN_CITIES = [
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Hyderabad',
  'Sukkur',
  'Multan',
  'Faisalabad',
  'Peshawar',
  'Quetta',
  'Sialkot',
  'Gujranwala',
  'Bahawalpur',
  'Larkana',
  'Nawabshah',
  'Mirpurkhas',
  'Mardan',
  'Abbottabad',
];
