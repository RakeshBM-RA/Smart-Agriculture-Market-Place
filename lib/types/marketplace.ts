export type MarketplaceRole = 'BUYER' | 'FARMER' | 'ADMIN';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: MarketplaceRole;
  avatarUrl?: string;
  state: string;
  district: string;
  villageOrCity: string;
  pincode: string;
  isVerified: boolean;
  farmName?: string;
  farmSizeAcres?: number;
  farmingType?: 'Organic' | 'Precision' | 'Conventional' | 'Hydroponic';
  cropsGrown?: string[];
  preferredLanguage?: 'en' | 'kn' | 'hi';
  createdAt: string;
  passwordHash?: string;
}

export interface StoredAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  state: string;
  district: string;
  villageOrCity: string;
  pincode: string;
  passwordHash: string;
  createdAt: string;
}

export interface AccountSuggestion {
  id: string;
  name: string;
  identifier: string;
  email: string;
  phone: string;
  avatarUrl?: string;
}

export type ProductCategory =
  | 'Vegetables'
  | 'Fruits'
  | 'Grains'
  | 'Pulses'
  | 'Spices'
  | 'Dairy'
  | 'Seeds'
  | 'Fertilizers'
  | 'Farming Tools'
  | 'Organic Products'
  | 'Other';

export interface MarketplaceProduct {
  id: string;
  name: string;
  category: ProductCategory;
  images: string[];
  price: number; // in ₹
  unit: 'kg' | 'quintal' | 'crate' | 'dozen' | 'bag';
  availableQty: number;
  soldQty: number;
  reservedQty: number;
  farmerId: string;
  farmerName: string;
  farmerPhoto?: string;
  farmName: string;
  farmerLocation: {
    village: string;
    district: string;
    state: string;
  };
  farmerRating: number;
  isVerifiedFarmer: boolean;
  verificationStatus?: string;
  isDemoFarmer?: boolean;
  isAvailable?: boolean;
  qualityGrade: 'A+' | 'A' | 'B';
  harvestDate?: string | null;
  isOrganic: boolean;
  organicCertNo?: string;
  freshnessScore?: number | null;
  description: string;
  deliveryEstimateDays: string;
  minBulkQty?: number;
  bulkDiscountPct?: number;
  variety?: string;
  farmLocation?: string;
  storageInstructions?: string;
  mandiReference?: {
    commodity: string;
    modalPriceKg: number;
    minPriceKg: number;
    maxPriceKg: number;
    modalPriceQuintal: number;
    market: string;
    district: string;
    state: string;
    arrivalDate: string;
    dataSource: string;
    proximityLabel?: string;
  } | null;
  reviewsCount: number;
  status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'PAUSED';
  createdAt: string;
}

export interface VerifiedFarmerSummary {
  id: string;
  name: string;
  farmName: string | null;
  avatarUrl: string | null;
  isVerified: boolean;
  verificationStatus: string;
  location: {
    villageOrCity: string;
    district: string;
    state: string;
    pincode: string;
  };
  proximityLabel: string | null;
  farmSizeAcres: number | null;
  farmingType: string | null;
  rating: number | null;
  reviewsCount: number;
  activeProductsCount: number;
  products: Array<{
    id: string;
    name: string;
    category: string;
    price: number;
    quantity: number;
    unit: string;
    imageUrl: string | null;
    harvestDate: string | null;
    qualityGrade: string;
    isOrganic: boolean;
  }>;
  joinedAt: string | null;
}

export interface CartItem {
  id: string;
  productId: string;
  product: MarketplaceProduct;
  quantity: number;
  addedAt: string;
}

export interface DeliveryAddress {
  id: string;
  fullName: string;
  phone: string;
  alternatePhone?: string;
  addressLine: string;
  villageOrCity: string;
  district: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface DeliveryMethod {
  id: 'standard' | 'express' | 'pickup';
  title: string;
  description: string;
  fee: number;
  estimateDays: string;
}

export type PaymentMethodType = 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET' | 'COD' | 'FARMER_DIRECT_UPI';

export interface OrderItem {
  productId: string;
  productName: string;
  productImage: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  farmerId: string;
  farmerName: string;
}

export type OrderStatus =
  | 'ORDER_PLACED'
  | 'ORDER_CONFIRMED'
  | 'PACKED'
  | 'PICKED_UP'
  | 'SHIPPED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface TrackingStep {
  title: string;
  description: string;
  timestamp: string;
  isCompleted: boolean;
  isCurrent: boolean;
}

export interface Order {
  id: string;
  orderNumber: string;
  invoiceNumber: string;
  createdAt: string;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  deliveryAddress: DeliveryAddress;
  deliveryMethod: DeliveryMethod;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  tax: number;
  totalAmount: number;
  paymentMethod: PaymentMethodType;
  paymentStatus: 'PENDING' | 'PENDING_COD' | 'PENDING_VERIFICATION' | 'PAID' | 'FAILED' | 'REFUNDED';
  orderStatus: OrderStatus;
  trackingSteps: TrackingStep[];
  courierPartner?: string;
  trackingNumber?: string;
  transactionReference?: string;
  blockchainTxHash?: string;
  blockchainRecordHash?: string;
  blockNumber?: number;
}

export interface MandiPriceItem {
  id: string;
  cropName: string;
  mandiName: string;
  district: string;
  state: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  referencePrice: number;
  unit: string;
  aiSuggestedPriceMin: number;
  aiSuggestedPriceMax: number;
  demandLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  demandTrend: 'UP' | 'STABLE' | 'DOWN';
  trend7d: number[];
  trend30d: number[];
  updatedDate: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  buyerName: string;
  buyerLocation: string;
  rating: number;
  qualityRating: number;
  freshnessRating: number;
  farmerRating: number;
  deliveryRating: number;
  comment: string;
  createdAt: string;
  verifiedPurchase: boolean;
  helpfulCount: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: 'BUYER' | 'FARMER';
  senderName: string;
  text: string;
  timestamp: string;
  productRef?: {
    id: string;
    name: string;
    price: number;
    image: string;
    unit: string;
  };
  orderRef?: string;
}

export type NotificationCategory =
  | 'Orders'
  | 'Payments'
  | 'Market'
  | 'Weather'
  | 'IoT'
  | 'AI'
  | 'Messages'
  | 'System';

export interface MarketNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  timestamp: string;
  isRead: boolean;
  linkUrl?: string;
  priority?: 'NORMAL' | 'HIGH' | 'URGENT';
}

export interface CropCalendarEntry {
  id: string;
  cropName: string;
  season: 'Kharif' | 'Rabi' | 'Zaid';
  plantingPeriod: string;
  growthStage: string;
  expectedHarvest: string;
  recommendedActivities: string[];
}

export interface HarvestReminderEntry {
  id: string;
  cropName: string;
  fieldLocation: string;
  expectedHarvestDate: string;
  reminderDate: string;
  notes: string;
  status: 'PENDING' | 'TRIGGERED' | 'DISMISSED';
}

export interface IoTSensorNode {
  id: string;
  name: string;
  zone: string;
  soilMoisturePct: number;
  temperatureC: number;
  humidityPct: number;
  soilPh: number;
  batteryLevelPct: number;
  connectionStatus: 'ONLINE' | 'WEAK' | 'OFFLINE';
  lastUpdated: string;
}

export interface SmartIrrigationZone {
  isAutoEnabled: boolean;
  isPumpRunning: boolean;
  currentSoilMoisture: number;
  targetMoistureThreshold: number;
  lastWateredTime: string;
  nextScheduledWatering: string;
  waterSavedTodayLiters: number;
}

export interface IoTAlertItem {
  id: string;
  nodeName: string;
  zone: string;
  level: 'Normal' | 'Warning' | 'Critical';
  title: string;
  message: string;
  timestamp: string;
}
