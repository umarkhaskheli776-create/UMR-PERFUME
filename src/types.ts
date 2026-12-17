import type { Timestamp } from 'firebase/firestore';

export type Language = 'en' | 'ur' | 'sd' | 'roman';

export type OrderStatus =
  | 'pending_verification'
  | 'ai_confirmed'
  | 'packed'
  | 'dispatched'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'COD' | 'JazzCash' | 'Easypaisa' | 'BankTransfer' | 'Card';

export type PaymentStatus = 'unpaid_cod' | 'pending_verification' | 'verified_paid' | 'flagged';

export interface Product {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  category: string;
  size: string;
  price: number;
  salePrice: number;
  stock: number;
  soldCount: number;
  imageUrl: string;
  imageUrls?: string[];
  videoUrl?: string;
  notesTop?: string;
  notesHeart?: string;
  notesBase?: string;
  longevity?: string;
  isActive: boolean;
  featured: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface OrderItem {
  productId: string;
  title: string;
  qty: number;
  unitPrice: number;
}

export interface AiDecision {
  approved: boolean;
  riskLevel: string;
  recommendedCourier: string;
  estimatedDelivery: string;
  customerMessage: string;
  adminSummary: string;
}

export interface Order {
  id: string;
  orderCode: string;
  customerUid: string;
  customerName: string;
  phone: string;
  email?: string;
  city: string;
  address: string;
  postalCode?: string;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  courier: string;
  trackingNumber?: string;
  aiDecision?: AiDecision;
  adminNotes?: string;
  language: Language;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface OrderTracking {
  orderCode: string;
  orderId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  city: string;
  courier: string;
  trackingNumber?: string;
  estimatedDelivery: string;
  aiNote?: string;
  totalAmount: number;
  updatedAt?: Timestamp | Date | null;
}

export interface StoreSettings {
  brandName: string;
  founderName: string;
  announcementText?: string;
  freeDeliveryThreshold: number;
  standardDeliveryFee: number;
  codEnabled: boolean;
  onlinePaymentEnabled: boolean;
  jazzcashNumber?: string;
  easypaisaNumber?: string;
  bankIban?: string;
  aiAutopilotEnabled: boolean;
  aiAutoApproveMaxCod: number;
  launchDate: string;
  logoUrl?: string;
  preferredCourier?: string;
  pickupCity?: string;
  pickupAddress?: string;
  pickupPhone?: string;
  pickupAddressCode?: string;
  riderWhatsapp?: string;
  updatedAt?: Timestamp | Date | null;
}

export interface AdVideo {
  id: string;
  title: string;
  caption?: string;
  videoUrl: string;
  posterUrl?: string;
  productId?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AiOpsLog {
  id: string;
  orderCode: string;
  action: string;
  actor: 'AI_AUTOPILOT' | 'ADMIN_MANUAL';
  details: string;
  createdAt?: Timestamp | Date | null;
}

export interface CartItem {
  product: Product;
  qty: number;
}

export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  productTitleMax: 140,
  productSubtitleMax: 160,
  productDescriptionMax: 1200,
  categoryMax: 60,
  sizeMax: 20,
  imageUrlMax: 500,
  productGalleryMax: 6,
  noteMax: 160,
  longevityMax: 60,
  customerNameMax: 100,
  phoneMax: 30,
  emailMax: 120,
  cityMax: 60,
  addressMax: 300,
  postalCodeMax: 20,
  paymentReferenceMax: 100,
  courierMax: 60,
  trackingNumberMax: 80,
  adminNotesMax: 500,
  aiNoteMax: 300,
  announcementMax: 200,
  adTitleMax: 120,
  adCaptionMax: 300,
  adVideoUrlMax: 500,
} as const;
