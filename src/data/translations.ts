import type { Language, OrderStatus } from '../types';

export function isRTL(lang: Language): boolean {
  return lang === 'ur' || lang === 'sd';
}

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  ur: 'اردو',
  sd: 'سنڌي',
  roman: 'Roman Urdu',
};

export interface UIStrings {
  navCollection: string;
  navHouse: string;
  navTrack: string;
  navConcierge: string;
  navAdmin: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCta: string;
  heroSecondaryCta: string;
  featuredHeading: string;
  featuredSubheading: string;
  allCategories: string;
  searchPlaceholder: string;
  addToBag: string;
  orderNow: string;
  outOfStock: string;
  inStock: string;
  saveAmount: string;
  viewDetails: string;
  topNotes: string;
  heartNotes: string;
  baseNotes: string;
  longevityLabel: string;
  craftEyebrow: string;
  craftTitle: string;
  craftBody: string;
  founderQuote: string;
  bagTitle: string;
  emptyBag: string;
  subtotal: string;
  shipping: string;
  freeShipping: string;
  total: string;
  proceedCheckout: string;
  checkoutTitle: string;
  fullName: string;
  phone: string;
  emailOptional: string;
  city: string;
  address: string;
  postalCode: string;
  paymentMethodTitle: string;
  codLabel: string;
  codDesc: string;
  onlineLabel: string;
  paymentRefLabel: string;
  placeOrderBtn: string;
  aiProcessingOrder: string;
  orderSuccessTitle: string;
  orderCodeLabel: string;
  trackOrderTitle: string;
  trackOrderPlaceholder: string;
  trackBtn: string;
  myOrdersTitle: string;
  conciergeTitle: string;
  conciergePlaceholder: string;
  conciergeSend: string;
  adminTitle: string;
  signInGoogle: string;
  signOut: string;
  statusLabels: Record<OrderStatus, string>;
}

export const TRANSLATIONS: Record<Language, UIStrings> = {
  en: {
    navCollection: 'Collection',
    navHouse: 'The House',
    navTrack: 'Track Order',
    navConcierge: 'Concierge',
    navAdmin: 'Admin',
    heroEyebrow: 'Founded by Umar Khaskheli · Grand Launch January 1, 2027',
    heroTitle: 'Royal Pakistani Perfumery in Burgundy & Gold',
    heroSubtitle:
      'Signature 30ML Extrait & Eau de Parfum creations crafted for timeless presence. Nationwide Cash on Delivery and automated AI order fulfillment across Pakistan.',
    heroCta: 'Explore Collection',
    heroSecondaryCta: 'Track Parcel',
    featuredHeading: 'Signature 30ML Collection',
    featuredSubheading: 'Small-batch amber & aquatic compositions bottled for lasting distinction.',
    allCategories: 'All Fragrances',
    searchPlaceholder: 'Search scents, notes, or 30ML editions...',
    addToBag: 'Add to Bag',
    orderNow: 'Order Now',
    outOfStock: 'Out of Stock',
    inStock: 'In Stock',
    saveAmount: 'Save',
    viewDetails: 'Scent Notes & Details',
    topNotes: 'Top Notes',
    heartNotes: 'Heart Notes',
    baseNotes: 'Base Notes',
    longevityLabel: 'Longevity',
    craftEyebrow: 'House of UMR PERFUME',
    craftTitle: 'VIP Pakistani Craftsmanship, World-Class Presence',
    craftBody:
      'Every 30ML bottle carries our gold crown crest—an emblem of discipline, pure aromatic oils, and refined longevity designed for Pakistan’s climate from Karachi coasts to Islamabad evenings.',
    founderQuote: '“Our vision is a world-class Pakistani fragrance house with royal poise.” — Umar Khaskheli',
    bagTitle: 'Your Fragrance Bag',
    emptyBag: 'Your bag is empty. Select a signature 30ML scent to begin.',
    subtotal: 'Subtotal',
    shipping: 'Delivery',
    freeShipping: 'Complimentary',
    total: 'Total Payable',
    proceedCheckout: 'Proceed to Checkout',
    checkoutTitle: 'Express Checkout — Pakistan Delivery',
    fullName: 'Full Name',
    phone: 'Mobile Number (03XX-XXXXXXX)',
    emailOptional: 'Email (Optional)',
    city: 'Delivery City',
    address: 'Complete Street Address & House No.',
    postalCode: 'Postal Code (Optional)',
    paymentMethodTitle: 'Payment Option',
    codLabel: 'Cash on Delivery (COD)',
    codDesc: 'Pay cash at your doorstep anywhere in Pakistan.',
    onlineLabel: 'Online Payment',
    paymentRefLabel: 'Transaction / Reference ID (for JazzCash, Easypaisa, Bank)',
    placeOrderBtn: 'Confirm Order with AI Verification',
    aiProcessingOrder: 'AI Autopilot verifying address & courier route...',
    orderSuccessTitle: 'Order Confirmed & Routed',
    orderCodeLabel: 'Order Tracking Code',
    trackOrderTitle: 'Live Parcel & AI Dispatch Tracker',
    trackOrderPlaceholder: 'Enter Order Code (e.g. UMR-1042)',
    trackBtn: 'Track Order',
    myOrdersTitle: 'My Recent Orders',
    conciergeTitle: 'UMR AI Fragrance Concierge',
    conciergePlaceholder: 'Ask about scents, longevity, COD, or your order...',
    conciergeSend: 'Send',
    adminTitle: 'Founder Command Center',
    signInGoogle: 'Sign in with Google',
    signOut: 'Sign Out',
    statusLabels: {
      pending_verification: 'Pending AI Verification',
      ai_confirmed: 'AI Confirmed',
      packed: 'Packed at Atelier',
      dispatched: 'Dispatched via Courier',
      out_for_delivery: 'Out for Delivery',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    },
  },
  ur: {
    navCollection: 'مجموعہ',
    navHouse: 'ہمارا برانڈ',
    navTrack: 'آرڈر ٹریکنگ',
    navConcierge: 'اے آئی مددگار',
    navAdmin: 'ایڈمن پینل',
    heroEyebrow: 'بانی عمر خاصخیلی · شاندار آغاز یکم جنوری 2027',
    heroTitle: 'برگنڈی اور گولڈ میں شاہی پاکستانی پرفیوم',
    heroSubtitle:
      'خاص 30 ملی لیٹر پرفیوم جو دیرپا خوشبو اور وقار کے لیے تیار کیے گئے ہیں۔ پورے پاکستان میں کیش آن ڈیلیوری، آن لائن ادائیگی اور خودکار اے آئی آرڈر سسٹم۔',
    heroCta: 'پرفیوم دیکھیں',
    heroSecondaryCta: 'آرڈر ٹریک کریں',
    featuredHeading: 'خاص 30ML کلیکشن',
    featuredSubheading: 'عمدہ امبر اور فریش ایکواٹک خوشبوئیں جو دن بھر تازگی برقرار رکھیں۔',
    allCategories: 'تمام خوشبوئیں',
    searchPlaceholder: 'خوشبو یا نوٹس تلاش کریں...',
    addToBag: 'بیگ میں شامل کریں',
    orderNow: 'ابھی آرڈر کریں',
    outOfStock: 'اسٹاک ختم',
    inStock: 'دستیاب ہے',
    saveAmount: 'بچت',
    viewDetails: 'تفصیل اور خوشبو کے نوٹس',
    topNotes: 'ابتدائی نوٹس',
    heartNotes: 'درمیانی نوٹس',
    baseNotes: 'بنیادی نوٹس',
    longevityLabel: 'دیرپائی',
    craftEyebrow: 'عمر پرفیوم ہاؤس',
    craftTitle: 'پاکستانی کاریگری، عالمی معیار کا وقار',
    craftBody:
      'ہر 30 ملی لیٹر بوتل پر سنہری تاج کا نشان ہمارے معیار، خالص تیل اور پاکستانی موسم کے مطابق دیرپا خوشبو کی ضمانت ہے۔',
    founderQuote: '“ہمارا وژن ایک عالمی معیار کا پاکستانی وی آئی پی پرفیوم برانڈ بنانا ہے۔” — عمر خاصخیلی',
    bagTitle: 'آپ کا شاپنگ بیگ',
    emptyBag: 'آپ کا بیگ خالی ہے۔ آرڈر شروع کرنے کے لیے پرفیوم منتخب کریں۔',
    subtotal: 'ذیلی کل',
    shipping: 'ڈیلیوری چارجز',
    freeShipping: 'مفت ڈیلیوری',
    total: 'کل قابل ادا رقم',
    proceedCheckout: 'چیک آؤٹ کریں',
    checkoutTitle: 'فوری چیک آؤٹ — پورے پاکستان میں ڈیلیوری',
    fullName: 'مکمل نام',
    phone: 'موبائل نمبر (03XX-XXXXXXX)',
    emailOptional: 'ای میل (اختیاری)',
    city: 'شہر',
    address: 'مکمل پتہ اور مکان نمبر',
    postalCode: 'پوسٹل کوڈ (اختیاری)',
    paymentMethodTitle: 'ادائیگی کا طریقہ',
    codLabel: 'کیش آن ڈیلیوری (COD)',
    codDesc: 'پاکستان بھر میں پارسل وصول کرتے وقت نقد ادائیگی کریں۔',
    onlineLabel: 'آن لائن ادائیگی',
    paymentRefLabel: 'ٹرانزیکشن / ریفرنس آئی ڈی',
    placeOrderBtn: 'اے آئی تصدیق کے ساتھ آرڈر مکمل کریں',
    aiProcessingOrder: 'اے آئی سسٹم پتہ اور کوریئر روٹ کی جانچ کر رہا ہے...',
    orderSuccessTitle: 'آرڈر تصدیق شدہ اور روانہ ہونے کے لیے تیار',
    orderCodeLabel: 'آرڈر ٹریکنگ کوڈ',
    trackOrderTitle: 'لائیو پارسل ٹریکنگ',
    trackOrderPlaceholder: 'آرڈر کوڈ درج کریں (مثلاً UMR-1042)',
    trackBtn: 'ٹریک کریں',
    myOrdersTitle: 'میرے حالیہ آرڈرز',
    conciergeTitle: 'عمر پرفیوم اے آئی مشیر',
    conciergePlaceholder: 'خوشبو، ڈیلیوری یا آرڈر کے بارے میں پوچھیں...',
    conciergeSend: 'بھیجیں',
    adminTitle: 'ایڈمن کمانڈ سینٹر',
    signInGoogle: 'گوگل سے سائن ان کریں',
    signOut: 'سائن آؤٹ',
    statusLabels: {
      pending_verification: 'اے آئی تصدیق زیر التوا',
      ai_confirmed: 'اے آئی سے تصدیق شدہ',
      packed: 'پیک ہو چکا ہے',
      dispatched: 'کوریئر کے حوالے',
      out_for_delivery: 'ڈیلیوری کے لیے روانہ',
      delivered: 'موصول ہو گیا',
      cancelled: 'منسوخ',
    },
  },
  sd: {
    navCollection: 'مجموعو',
    navHouse: 'برانڊ بابت',
    navTrack: 'آرڊر ٽريڪنگ',
    navConcierge: 'AI مددگار',
    navAdmin: 'ايڊمن پينل',
    heroEyebrow: 'باني عمر خاصخيلي · شاندار لانچ 1 جنوري 2027',
    heroTitle: 'برگنڊي ۽ گولڊ ۾ شاهي پاڪستاني پرفيوم',
    heroSubtitle:
      'اعليٰ معيار جا 30ML پرفيوم جيڪي ڊگهي خوشبو ۽ وقار لاءِ تيار ڪيا ويا آهن. سڄي پاڪستان ۾ ڪيش آن ڊليوري، آن لائين ادائيگي ۽ AI آرڊر سسٽم.',
    heroCta: 'پرفيوم ڏسو',
    heroSecondaryCta: 'آرڊر ٽريڪ ڪريو',
    featuredHeading: 'خاص 30ML مجموعو',
    featuredSubheading: 'امبر ۽ فريش ايڪواٽڪ خوشبوون جيڪي سڄو ڏينهن تازگي برقرار رکن.',
    allCategories: 'سڀ خوشبوون',
    searchPlaceholder: 'خوشبو يا نوٽس ڳوليو...',
    addToBag: 'بيگ ۾ شامل ڪريو',
    orderNow: 'هاڻي آرڊر ڪريو',
    outOfStock: 'اسٽاڪ ختم',
    inStock: 'اسٽاڪ ۾ موجود',
    saveAmount: 'بچت',
    viewDetails: 'تفصيل ۽ خوشبو جا نوٽس',
    topNotes: 'شروعاتي نوٽس',
    heartNotes: 'وچيان نوٽس',
    baseNotes: 'بنيادي نوٽس',
    longevityLabel: 'خوشبو جو وقت',
    craftEyebrow: 'عمر پرفيوم هائوس',
    craftTitle: 'پاڪستاني هنر، عالمي معيار جو شان',
    craftBody:
      'هر 30ML بوتل تي سونهري تاج اسان جي خالص خوشبو ۽ پاڪستاني موسم لاءِ ٺهيل معيار جي نشاني آهي.',
    founderQuote: '“اسان جو خواب هڪ عالمي معيار جو پاڪستاني VIP پرفيوم برانڊ ٺاهڻ آهي.” — عمر خاصخيلي',
    bagTitle: 'توهان جو شاپنگ بيگ',
    emptyBag: 'توهان جو بيگ خالي آهي. آرڊر شروع ڪرڻ لاءِ پرفيوم چونڊيو.',
    subtotal: 'سب ٽوٽل',
    shipping: 'ڊليوري فيس',
    freeShipping: 'مفت ڊليوري',
    total: 'ڪل رقم',
    proceedCheckout: 'چيڪ آئوٽ ڪريو',
    checkoutTitle: 'تڪڙو چيڪ آئوٽ — سڄي پاڪستان ۾ ڊليوري',
    fullName: 'پورو نالو',
    phone: 'موبائل نمبر (03XX-XXXXXXX)',
    emailOptional: 'اي ميل (اختياري)',
    city: 'شهر',
    address: 'مڪمل پتو ۽ گهر نمبر',
    postalCode: 'پوسٽل ڪوڊ (اختياري)',
    paymentMethodTitle: 'ادائيگي جو طريقو',
    codLabel: 'ڪيش آن ڊليوري (COD)',
    codDesc: 'سڄي پاڪستان ۾ پارسل ملڻ تي نقد پئسا ڏيو.',
    onlineLabel: 'آن لائين ادائيگي',
    paymentRefLabel: 'ٽرانزيڪشن / ريفرنس آئي ڊي',
    placeOrderBtn: 'AI تصديق سان آرڊر مڪمل ڪريو',
    aiProcessingOrder: 'AI سسٽم پتو ۽ ڪوريئر روٽ چيڪ ڪري رهيو آهي...',
    orderSuccessTitle: 'آرڊر تصديق ٿي ويو',
    orderCodeLabel: 'آرڊر ٽريڪنگ ڪوڊ',
    trackOrderTitle: 'لائيو پارسل ٽريڪنگ',
    trackOrderPlaceholder: 'آرڊر ڪوڊ لکو (مثال UMR-1042)',
    trackBtn: 'ٽريڪ ڪريو',
    myOrdersTitle: 'منهنجا تازا آرڊر',
    conciergeTitle: 'عمر پرفيوم AI مددگار',
    conciergePlaceholder: 'خوشبو، ڊليوري يا آرڊر بابت پڇو...',
    conciergeSend: 'موڪليو',
    adminTitle: 'ايڊمن ڪمانڊ سينٽر',
    signInGoogle: 'گوگل ذريعي سائن ان ڪريو',
    signOut: 'سائن آئوٽ',
    statusLabels: {
      pending_verification: 'AI تصديق هيٺ',
      ai_confirmed: 'AI تصديق ٿيل',
      packed: 'پيڪ ٿيل',
      dispatched: 'ڪوريئر ذريعي روانو',
      out_for_delivery: 'ڊليوري لاءِ نڪتل',
      delivered: 'پهچي ويو',
      cancelled: 'رد ٿيل',
    },
  },
  roman: {
    navCollection: 'Collection',
    navHouse: 'Humara Brand',
    navTrack: 'Order Track',
    navConcierge: 'AI Madadgar',
    navAdmin: 'Admin Panel',
    heroEyebrow: 'Founder Umar Khaskheli · Grand Launch January 1, 2027',
    heroTitle: 'Burgundy aur Gold mein Shahi Pakistani Perfume',
    heroSubtitle:
      'Signature 30ML luxury fragrances jo long-lasting aur VIP impression dein. Poore Pakistan mein Cash on Delivery, Online Payment aur automated AI order system.',
    heroCta: 'Collection Dekhein',
    heroSecondaryCta: 'Order Track Karein',
    featuredHeading: 'Signature 30ML Collection',
    featuredSubheading: 'Premium amber aur fresh aquatic scents har occasion ke liye.',
    allCategories: 'Tamam Perfumes',
    searchPlaceholder: 'Perfume ya notes search karein...',
    addToBag: 'Bag Mein Daalein',
    orderNow: 'Abhi Order Karein',
    outOfStock: 'Stock Khatam',
    inStock: 'Available Hai',
    saveAmount: 'Bachat',
    viewDetails: 'Details aur Notes Dekhein',
    topNotes: 'Top Notes',
    heartNotes: 'Heart Notes',
    baseNotes: 'Base Notes',
    longevityLabel: 'Lasting',
    craftEyebrow: 'UMR PERFUME House',
    craftTitle: 'VIP Pakistani Craftsmanship, World-Class Mayaar',
    craftBody:
      'Har 30ML bottle par gold crown logo humare pure fragrance oils aur Pakistan ke mausam ke mutabiq lasting ki zamanat hai.',
    founderQuote: '“Humara vision ek world-class Pakistani VIP perfume brand banana hai.” — Umar Khaskheli',
    bagTitle: 'Aapka Shopping Bag',
    emptyBag: 'Aapka bag khali hai. Order karne ke liye koi 30ML perfume select karein.',
    subtotal: 'Subtotal',
    shipping: 'Delivery Charges',
    freeShipping: 'Muft Delivery',
    total: 'Kul Raqam',
    proceedCheckout: 'Checkout Karein',
    checkoutTitle: 'Express Checkout — Poore Pakistan Mein Delivery',
    fullName: 'Mukammal Naam',
    phone: 'Mobile Number (03XX-XXXXXXX)',
    emailOptional: 'Email (Optional)',
    city: 'Shehar (City)',
    address: 'Mukammal Pata aur Ghar No.',
    postalCode: 'Postal Code (Optional)',
    paymentMethodTitle: 'Payment Option',
    codLabel: 'Cash on Delivery (COD)',
    codDesc: 'Parcel milne par ghar par cash ada karein.',
    onlineLabel: 'Online Payment',
    paymentRefLabel: 'Transaction / Reference ID (JazzCash, Easypaisa, Bank)',
    placeOrderBtn: 'AI Verification ke Sath Order Confirm Karein',
    aiProcessingOrder: 'AI Autopilot aapka address aur courier route check kar raha hai...',
    orderSuccessTitle: 'Order Confirm Ho Gaya',
    orderCodeLabel: 'Order Tracking Code',
    trackOrderTitle: 'Live Parcel aur AI Dispatch Tracker',
    trackOrderPlaceholder: 'Order Code likhein (e.g. UMR-1042)',
    trackBtn: 'Track Karein',
    myOrdersTitle: 'Mere Haaliya Orders',
    conciergeTitle: 'UMR AI Fragrance Concierge',
    conciergePlaceholder: 'Perfume, lasting, COD ya order ke bare mein poochein...',
    conciergeSend: 'Bhejein',
    adminTitle: 'Founder Command Center',
    signInGoogle: 'Google se Sign In Karein',
    signOut: 'Sign Out',
    statusLabels: {
      pending_verification: 'AI Verification Pending',
      ai_confirmed: 'AI Confirmed',
      packed: 'Pack Ho Gaya',
      dispatched: 'Courier Par Rawana',
      out_for_delivery: 'Delivery Ke Liye Nikla',
      delivered: 'Deliver Ho Gaya',
      cancelled: 'Cancel',
    },
  },
};
