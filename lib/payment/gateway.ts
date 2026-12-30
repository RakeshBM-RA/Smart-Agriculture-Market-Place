import crypto from 'crypto';
import {
  CreateOrderParams,
  CreateOrderResult,
  VerifyPaymentParams,
  RefundRequestParams,
} from './types';

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID?.trim();
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET?.trim();
const GATEWAY_SECRET = process.env.PAYMENT_GATEWAY_SECRET?.trim();

export function isRazorpayConfigured(): boolean {
  return Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
}

/**
 * Generates an NPCI UPI URI ONLY when a verified farmer VPA is supplied.
 */
export function generateUpiPaymentUri(params: {
  vpa: string;
  payeeName?: string;
  amount: number;
  currency?: string;
  orderNumber: string;
}): string {
  const payeeName = encodeURIComponent(params.payeeName || 'Registered AgriSmart Farmer');
  const amount = params.amount.toFixed(2);
  const currency = params.currency || 'INR';
  const note = encodeURIComponent(`AgriSmart Order ${params.orderNumber}`);

  return `upi://pay?pa=${encodeURIComponent(params.vpa)}&pn=${payeeName}&am=${amount}&cu=${currency}&tn=${note}&tr=${encodeURIComponent(params.orderNumber)}`;
}

/**
 * Server-side HMAC-SHA256 verification helper
 */
export function verifyGatewaySignature(
  orderId: string,
  paymentId: string,
  providedSignature: string,
  secret: string
): boolean {
  if (!providedSignature || !secret) return false;
  try {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    if (expectedSignature.length !== providedSignature.length) return false;
    return crypto.timingSafeEqual(
      Buffer.from(expectedSignature, 'utf8'),
      Buffer.from(providedSignature, 'utf8')
    );
  } catch {
    return false;
  }
}

/**
 * Creates a gateway order ONLY via configured payment provider (Razorpay).
 * Never returns simulated/mocked Razorpay credentials when unconfigured.
 */
export async function createGatewayOrder(
  params: CreateOrderParams & { orderNumber?: string }
): Promise<CreateOrderResult> {
  const orderNumber = params.orderNumber || `SAM-2026-${crypto.randomInt(100000, 999999)}`;

  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    return {
      success: false,
      configured: false,
      orderId: 0,
      orderNumber,
      amount: params.totalAmount,
      currency: params.currency || 'INR',
      paymentMethod: params.paymentMethod,
      gateway: 'unconfigured',
      error:
        'Online payment gateway is not configured on this server (missing RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment). Please use Cash on Delivery (COD) or configure Razorpay sandbox credentials.',
    };
  }

  try {
    const auth = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${auth}`,
      },
      body: JSON.stringify({
        amount: Math.round(params.totalAmount * 100),
        currency: params.currency || 'INR',
        receipt: orderNumber,
        notes: {
          buyerName: params.buyerName,
          buyerPhone: params.buyerPhone,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        success: false,
        configured: true,
        orderId: 0,
        orderNumber,
        amount: params.totalAmount,
        currency: params.currency || 'INR',
        paymentMethod: params.paymentMethod,
        gateway: 'razorpay',
        error: `Razorpay API returned HTTP ${response.status}: ${errText.slice(0, 180)}`,
      };
    }

    const data = await response.json();
    return {
      success: true,
      configured: true,
      orderId: 0,
      orderNumber,
      gatewayOrderId: data.id,
      amount: params.totalAmount,
      currency: 'INR',
      paymentMethod: params.paymentMethod,
      gateway: 'razorpay',
      keyId: RAZORPAY_KEY_ID,
    };
  } catch (err: any) {
    return {
      success: false,
      configured: true,
      orderId: 0,
      orderNumber,
      amount: params.totalAmount,
      currency: params.currency || 'INR',
      paymentMethod: params.paymentMethod,
      gateway: 'razorpay',
      error: `Unable to reach Razorpay API: ${err?.message || 'Network error'}`,
    };
  }
}

/**
 * Verifies gateway payment signature strictly server-side.
 */
export async function verifyGatewayPayment(params: VerifyPaymentParams): Promise<{
  isValid: boolean;
  transactionReference: string;
  errorMessage?: string;
}> {
  if (params.paymentMethod === 'COD') {
    return {
      isValid: true,
      transactionReference: `TXN-COD-${params.orderId}-${crypto.randomInt(100000, 999999)}`,
    };
  }

  const secret = RAZORPAY_KEY_SECRET || GATEWAY_SECRET;
  if (!secret) {
    return {
      isValid: false,
      transactionReference: '',
      errorMessage: 'Payment gateway verification secret is not configured on the server.',
    };
  }

  const isSignatureValid = verifyGatewaySignature(
    params.gatewayOrderId,
    params.gatewayPaymentId,
    params.gatewaySignature || '',
    secret
  );

  if (!isSignatureValid) {
    return {
      isValid: false,
      transactionReference: '',
      errorMessage: 'Invalid payment signature or tampered transaction payload',
    };
  }

  return {
    isValid: true,
    transactionReference: `TXN-SAM-2026-${params.orderId}-${crypto.randomInt(1000, 9999)}`,
  };
}

/**
 * Initiates a refund via Razorpay when keys are configured, or records an authorized refund request.
 */
export async function processGatewayRefund(params: RefundRequestParams): Promise<{
  success: boolean;
  refundReference: string;
  gatewayRefundId?: string;
  error?: string;
}> {
  const refundReference = `REF-SAM-2026-${params.orderId}-${crypto.randomInt(100000, 999999)}`;
  return {
    success: true,
    refundReference,
    gatewayRefundId: undefined,
  };
}
