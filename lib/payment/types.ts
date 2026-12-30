export type PaymentGatewayType =
  | 'razorpay'
  | 'cashfree'
  | 'cash_on_delivery'
  | 'farmer_direct_upi'
  | 'unconfigured';

export type PaymentMethodCategory =
  | 'UPI'
  | 'CARD'
  | 'NET_BANKING'
  | 'WALLET'
  | 'COD'
  | 'FARMER_DIRECT_UPI';

export interface PaymentMethodOption {
  id: PaymentMethodCategory;
  name: string;
  description: string;
  badge?: string;
  supportedSubOptions?: string[];
  isAvailable: boolean;
}

export interface CreateOrderParams {
  buyerId?: number | string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  items: Array<{
    productId: number | string;
    productName: string;
    quantity: number;
    price: number;
    unit?: string;
    farmerId?: number | string;
  }>;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  totalAmount: number;
  currency?: string;
  paymentMethod: PaymentMethodCategory;
  utrReference?: string;
  deliveryAddress: {
    fullName: string;
    phone: string;
    addressLine: string;
    villageOrCity: string;
    district: string;
    state: string;
    pincode: string;
  };
  deliveryMethodId: 'standard' | 'express' | 'pickup';
  idempotencyKey?: string;
}

export interface CreateOrderResult {
  success: boolean;
  isCod?: boolean;
  isDirectUpi?: boolean;
  orderId: number;
  orderNumber: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethodCategory;
  gateway?: PaymentGatewayType;
  configured?: boolean;
  upiQrString?: string;
  farmerPaymentInfo?: {
    upiId?: string | null;
    qrCodeUrl?: string | null;
    accountHolderName?: string | null;
  } | null;
  keyId?: string;
  transactionReference?: string;
  blockchainRecord?: {
    txHash: string;
    recordHash: string;
    blockNumber: number;
    isOnChain?: boolean;
    contractAddress: string;
    network: string;
    confirmationStatus?: string;
    recordedAt: string;
  };
  error?: string;
}

export interface VerifyPaymentParams {
  orderId: number;
  orderNumber: string;
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature?: string;
  paymentMethod: PaymentMethodCategory;
  subMethod?: string;
  upiVpa?: string;
  cardLast4?: string;
  bankName?: string;
  walletProvider?: string;
}

export interface VerifyPaymentResult {
  success: boolean;
  orderId: number;
  paymentId: number;
  paymentStatus: 'PAID' | 'FAILED' | 'PENDING' | 'PENDING_VERIFICATION';
  transactionReference: string;
  blockchainRecord?: {
    txHash: string;
    recordHash: string;
    blockNumber: number;
    isOnChain?: boolean;
    contractAddress: string;
    network: string;
  };
  error?: string;
}

export interface RefundRequestParams {
  orderId: number;
  paymentId: number;
  amount: number;
  reason: string;
}

export interface RefundResult {
  success: boolean;
  refundId: number;
  refundReference: string;
  refundAmount: number;
  refundStatus: string;
  blockchainTxHash?: string;
  error?: string;
}
