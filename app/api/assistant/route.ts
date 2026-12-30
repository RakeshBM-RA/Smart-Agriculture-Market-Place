
import { NextRequest, NextResponse } from 'next/server';
import {
  GoogleGenAI,
  Type,
  type FunctionDeclaration,
} from '@google/genai';

import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';
import { queryMarketPrices } from '@/lib/services/marketSyncService';

function toPlainJson<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, val) => (typeof val === 'bigint' ? Number(val) : val))
  );
}

export const runtime = 'nodejs';

// --------------------------------------------------
// AGRISMART SYSTEM PROMPT
// --------------------------------------------------

const SYSTEM_PROMPT = `
You are AgriSmart, an agricultural assistant.

Help farmers with:
- Soil and crop management
- Irrigation and farming techniques
- Marketplace products
- Orders and sales
- Agricultural knowledge
- Available IoT sensor readings

Respond clearly in English.

IMPORTANT RULES:
- Never invent sensor measurements.
- Never invent weather information.
- Never invent product prices or order details.
- Use database tools when verified information is requested.
- Distinguish general advice from verified database information.
- Ask questions when information is missing.
- Do not provide dangerous pesticide instructions.
- Do not claim a confirmed crop disease diagnosis.
- Never expose credentials or private user information.
`;

// --------------------------------------------------
// GEMINI FUNCTION DECLARATIONS
// --------------------------------------------------

const tools: FunctionDeclaration[] = [
  {
    name: 'search_marketplace_products',
    description: 'Search marketplace products by name or category.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Product name to search for',
        },
        category: {
          type: Type.STRING,
          description: 'Product category',
        },
        maxPrice: {
          type: Type.NUMBER,
          description: 'Maximum product price',
        },
      },
    },
  },
  {
    name: 'get_authenticated_user_orders',
    description: 'Get orders belonging to the authenticated user.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_latest_sensor_readings',
    description: 'Get the latest available IoT sensor readings.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_market_prices',
    description: 'Get latest daily official APMC/AGMARKNET agricultural market prices stored in MySQL, filtered by crop commodity or user location.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        commodity: {
          type: Type.STRING,
          description: 'Agricultural commodity name (e.g. Tomato, Onion, Ragi, Arecanut)',
        },
        location: {
          type: Type.STRING,
          description: 'Optional city, district, or state (e.g. Mangaluru, Karnataka)',
        },
      },
    },
  },
  {
    name: 'get_farmer_context',
    description: 'Get the authenticated farmer profile location, their own listed crops/products, and active harvest reminders.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

// --------------------------------------------------
// MARKETPLACE PRODUCT SEARCH
// --------------------------------------------------

async function searchProducts(args: any) {
  try {
    const pool = getDbPool();
    const where: string[] = ['1=1'];
    const params: any[] = [];

    if (typeof args?.query === 'string' && args.query.trim()) {
      const q = `%${args.query.trim()}%`;
      where.push('(p.name LIKE ? OR p.category LIKE ? OR p.description LIKE ?)');
      params.push(q, q, q);
    }
    if (typeof args?.category === 'string' && args.category.trim()) {
      where.push('p.category LIKE ?');
      params.push(`%${args.category.trim()}%`);
    }
    if (args?.maxPrice !== undefined && args?.maxPrice !== null && Number.isFinite(Number(args.maxPrice))) {
      where.push('p.price <= ?');
      params.push(Number(args.maxPrice));
    }

    const [rows]: any = await pool.query(
      `SELECT p.id, p.name, p.category, p.price, p.unit, p.stock_qty AS stockQty,
              COALESCE(NULLIF(p.farm_location, ''), u.location) AS farmLocation,
              p.grade, p.is_organic AS isOrganic, p.harvest_date AS harvestDate,
              u.name AS farmerName
       FROM products p
       LEFT JOIN users u ON p.farmer_id = u.id
       WHERE ${where.join(' AND ')}
       ORDER BY p.created_at DESC
       LIMIT 20`,
      params
    );

    return toPlainJson({
      products: rows || [],
      requestedQuery: args?.query || null,
      requestedCategory: args?.category || null,
      requestedMaxPrice: args?.maxPrice ?? null,
    });
  } catch (error) {
    console.error('Product search error:', error);

    return {
      error: 'Product search unavailable',
      products: [],
    };
  }
}

// --------------------------------------------------
// AUTHENTICATED USER ORDERS & SALES
// --------------------------------------------------

async function getOrders() {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return {
        error: 'Not authenticated',
        buyerOrders: [],
        farmerSalesOrders: [],
      };
    }

    const pool = getDbPool();

    const [buyerRows]: any = await pool.query(
      `SELECT o.id, o.order_code AS orderCode, o.total_amount AS totalAmount,
              o.payment_method AS paymentMethod, o.payment_status AS paymentStatus,
              o.order_status AS orderStatus, o.created_at AS createdAt
       FROM orders o
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC
       LIMIT 15`,
      [userId]
    );

    const [farmerRows]: any = await pool.query(
      `SELECT o.order_code AS orderCode, oi.product_name AS productName,
              oi.quantity, oi.unit, oi.subtotal,
              o.payment_method AS paymentMethod, o.payment_status AS paymentStatus,
              o.order_status AS orderStatus, o.created_at AS createdAt
       FROM order_items oi
       INNER JOIN orders o ON oi.order_id = o.id
       WHERE oi.farmer_id = ?
       ORDER BY o.created_at DESC
       LIMIT 15`,
      [userId]
    );

    return toPlainJson({
      buyerOrders: buyerRows || [],
      farmerSalesOrders: farmerRows || [],
    });
  } catch (error) {
    console.error('Orders error:', error);

    return {
      error: 'Orders unavailable',
      buyerOrders: [],
      farmerSalesOrders: [],
    };
  }
}

// --------------------------------------------------
// AUTHENTICATED FARMER CONTEXT
// --------------------------------------------------

async function getAuthenticatedUserLocation(): Promise<string | null> {
  try {
    const userId = await getSessionUserId();
    if (!userId) return null;
    const pool = getDbPool();
    const [rows]: any = await pool.query('SELECT location FROM users WHERE id = ? LIMIT 1', [userId]);
    return rows?.[0]?.location || null;
  } catch {
    return null;
  }
}

async function getFarmerContext() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { error: 'Not authenticated' };
    }
    const pool = getDbPool();
    const [userRows]: any = await pool.query(
      'SELECT id, name, role, location, farm_name AS farmName, preferred_language AS preferredLanguage FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    const [productRows]: any = await pool.query(
      'SELECT id, name, category, price, unit, stock_qty AS stockQty, status, harvest_date AS harvestDate, farm_location AS farmLocation FROM products WHERE farmer_id = ? ORDER BY created_at DESC LIMIT 20',
      [userId]
    );
    let reminders: any[] = [];
    try {
      const [remRows]: any = await pool.query(
        'SELECT id, crop_name AS cropName, expected_harvest_date AS expectedHarvestDate, reminder_date AS reminderDate, status, notes FROM harvest_reminders WHERE farmer_id = ? ORDER BY expected_harvest_date ASC LIMIT 10',
        [userId]
      );
      reminders = remRows || [];
    } catch {}

    return toPlainJson({
      profile: userRows?.[0] || null,
      listedProducts: productRows || [],
      harvestReminders: reminders,
    });
  } catch (error) {
    console.error('Farmer context error:', error);
    return { error: 'Farmer context unavailable' };
  }
}

// --------------------------------------------------
// LIVE IOT SENSOR READINGS
// --------------------------------------------------

async function getSensorReadings() {
  try {
    const pool = getDbPool();

    const [rows]: any = await pool.query(
      `SELECT device_id, device_name, dht22_temp_c, dht22_humidity_pct, probe_temp_c,
              rain_detected, ph_value, ph_status, soil_moisture_pct, soil_condition,
              is_live_hardware, connection_mode, battery_pct, signal_rssi, created_at
       FROM sensor_readings
       WHERE is_live_hardware = 1
       ORDER BY created_at DESC
       LIMIT 1`
    );

    const reading = rows && rows.length > 0 ? rows[0] : null;
    return toPlainJson({
      reading,
      note: reading
        ? `Latest hardware reading recorded at ${reading.created_at}. Mention the exact recorded timestamp if referencing values.`
        : 'No live hardware IoT sensor reading available in database.',
    });
  } catch (error) {
    console.error('Sensor readings error:', error);

    return {
      error: 'Sensor data unavailable',
    };
  }
}

// --------------------------------------------------
// GEMINI ERROR HANDLING
// --------------------------------------------------

// The Gemini SDK retries 429/503 internally (default 5 attempts). That
// multiplies the number of requests hitting an already exhausted free-tier
// quota, so retries are disabled here and handled explicitly below.
const MAX_ATTEMPTS = 2;
const MAX_RETRY_WAIT_MS = 8000;
const DEFAULT_RETRY_AFTER_SEC = 30;

type GeminiErrorInfo = {
  status: number;
  statusText: string;
  isQuota: boolean;
  isBusy: boolean;
  isAuth: boolean;
  retryDelayMs: number | null;
  raw: string;
};

function parseRetryDelayMs(details: unknown): number | null {
  if (!Array.isArray(details)) return null;

  for (const entry of details) {
    const detail = entry as Record<string, unknown>;

    if (
      detail &&
      typeof detail['@type'] === 'string' &&
      detail['@type'].includes('RetryInfo')
    ) {
      const raw = detail.retryDelay;

      if (typeof raw === 'string') {
        const seconds = Number.parseFloat(raw);
        if (!Number.isNaN(seconds)) {
          return Math.max(0, Math.round(seconds * 1000));
        }
      } else if (typeof raw === 'number') {
        return Math.max(0, Math.round(raw * 1000));
      }
    }
  }

  return null;
}

function describeGeminiError(error: unknown): GeminiErrorInfo {
  const errorObj = error as { message?: unknown; status?: unknown } | null;

  const raw =
    typeof errorObj?.message === 'string'
      ? errorObj.message
      : String(error ?? '');

  let status = typeof errorObj?.status === 'number' ? errorObj.status : 0;
  let statusText = '';
  let retryDelayMs: number | null = null;

  try {
    const parsed = JSON.parse(raw);
    const err = parsed?.error ?? parsed;

    if (typeof err?.code === 'number') status = err.code;
    if (typeof err?.status === 'string') statusText = err.status;

    retryDelayMs = parseRetryDelayMs(err?.details);
  } catch {
    if (!status) {
      const match = raw.match(/\b(401|403|404|429|500|503)\b/);
      if (match) status = Number(match[1]);
    }

    if (/RESOURCE_EXHAUSTED/i.test(raw)) statusText = 'RESOURCE_EXHAUSTED';
    else if (/UNAVAILABLE/i.test(raw)) statusText = 'UNAVAILABLE';
    else if (/UNAUTHENTICATED/i.test(raw)) statusText = 'UNAUTHENTICATED';
  }

  const isQuota = status === 429 || /RESOURCE_EXHAUSTED/i.test(statusText);
  const isBusy = status === 503 || /UNAVAILABLE/i.test(statusText);
  const isAuth =
    status === 401 ||
    status === 403 ||
    /UNAUTHENTICATED|PERMISSION_DENIED|API key not valid/i.test(
      statusText + raw
    );

  return { status, statusText, isQuota, isBusy, isAuth, retryDelayMs, raw };
}

const REQUEST_TIMEOUT_MS = 22000;

async function generateWithTimeout(ai: any, params: any) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      ai.models.generateContent(params),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('503 UNAVAILABLE: Gemini API request timed out'));
        }, REQUEST_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithRetry(ai: any, params: any) {
  let lastError: any;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      return await generateWithTimeout(ai, params);
    } catch (error) {
      lastError = error;

      const info = describeGeminiError(error);
      const retryable =
        info.isQuota || info.isBusy || info.status === 500;

      if (!retryable || attempt === MAX_ATTEMPTS - 1) throw error;

      let waitMs: number;

      if (info.isQuota) {
        // Respect the delay Gemini returns. If it is missing, or longer than
        // we are willing to block a request for, surface the quota error to
        // the caller instead of hammering the endpoint.
        if (info.retryDelayMs == null) throw error;

        waitMs = info.retryDelayMs;

        if (waitMs > MAX_RETRY_WAIT_MS) throw error;
      } else {
        waitMs = Math.min(1000 * Math.pow(2, attempt), MAX_RETRY_WAIT_MS);
      }

      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  throw lastError;
}

// --------------------------------------------------
// MAIN AGRISMART POST API
// --------------------------------------------------

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const { message, history } = body;

    // Validate message.
    if (
      typeof message !== 'string' ||
      message.trim().length === 0
    ) {
      return NextResponse.json(
        { error: 'Empty message' },
        { status: 400 }
      );
    }

    if (message.length > 2000) {
      return NextResponse.json(
        { error: 'Message too long' },
        { status: 400 }
      );
    }

    // Check Super Admin feature flag for AI Assistant
    try {
      const pool = getDbPool();
      const [flagRows]: any = await pool.query(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'feature_flags' LIMIT 1"
      );
      if (flagRows?.[0]?.setting_value) {
        const flags =
          typeof flagRows[0].setting_value === 'string'
            ? JSON.parse(flagRows[0].setting_value)
            : flagRows[0].setting_value;
        if (flags?.aiAssistant === false) {
          return NextResponse.json(
            { error: 'AI Assistant is temporarily disabled by platform administrator.' },
            { status: 503 }
          );
        }
      }
    } catch {}

    // Read Gemini API key.
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: 'GEMINI_API_KEY is not configured in .env.local',
        },
        { status: 500 }
      );
    }

    // Primary model comes from configuration. Deterministic fallbacks in the
    // same flash-lite family keep the assistant usable when the configured
    // model is overloaded (503) or rate limited (429). Override with a
    // comma-separated GEMINI_FALLBACK_MODEL, or set it to the primary to
    // disable fallback.
    const primaryModel =
      process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

    const fallbackModels = (process.env.GEMINI_FALLBACK_MODEL ||
      'gemini-flash-lite-latest,gemini-3.5-flash-lite')
      .split(',')
      .map(value => value.trim())
      .filter(Boolean);

    const models = Array.from(
      new Set([primaryModel, ...fallbackModels].filter(Boolean))
    );

    const ai = new GoogleGenAI({
      apiKey,
    });

    // --------------------------------------------------
    // BUILD CONVERSATION HISTORY
    // --------------------------------------------------

    const contents: any[] = [];

    if (Array.isArray(history)) {
      for (const item of history.slice(-10)) {
        if (
          typeof item?.content !== 'string' ||
          !item.content.trim()
        ) {
          continue;
        }

        const role =
          item.role === 'user'
            ? 'user'
            : item.role === 'assistant' || item.role === 'model'
            ? 'model'
            : null;
        if (!role) continue;

        // Gemini contents must start with 'user' and alternate roles.
        if (contents.length === 0 && role !== 'user') continue;
        const last = contents[contents.length - 1];
        if (last && last.role === role) {
          last.parts.push({ text: item.content });
        } else {
          contents.push({
            role,
            parts: [{ text: item.content }],
          });
        }
      }
    }

    // Ensure history does not end on a 'user' turn right before adding current 'user' message.
    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents.pop();
    }

    // Add current message.
    contents.push({
      role: 'user',
      parts: [
        {
          text: message,
        },
      ],
    });

    // --------------------------------------------------
    // GEMINI CONFIGURATION
    // --------------------------------------------------

    const config = {
      systemInstruction: SYSTEM_PROMPT + '\nRespond clearly in English.',

      tools: [
        {
          functionDeclarations: tools,
        },
      ],

      maxOutputTokens: 700,
      temperature: 0.4,

      // Retry decisions are made in generateWithRetry so a single user
      // message cannot fan out into many quota-consuming requests.
      httpOptions: {
        timeout: REQUEST_TIMEOUT_MS,
        retryOptions: {
          attempts: 1,
        },
      },
    };

    // --------------------------------------------------
    // FIRST GEMINI REQUEST (with model fallback)
    // --------------------------------------------------

    let model = models[0];
    let response!: Awaited<ReturnType<typeof generateWithRetry>>;

    for (let index = 0; index < models.length; index++) {
      model = models[index];

      try {
        response = await generateWithRetry(ai, {
          model,
          contents,
          config,
        });
        break;
      } catch (error) {
        const info = describeGeminiError(error);
        const canFallback =
          (info.isQuota || info.isBusy || info.status === 404) && index < models.length - 1;

        if (!canFallback) throw error;

        console.warn(
          `AgriSmart: model "${model}" unavailable (${info.status}), ` +
            `falling back to "${models[index + 1]}"`
        );
      }
    }

    // --------------------------------------------------
    // FUNCTION CALLING
    // --------------------------------------------------

    let attempts = 0;
    const maxAttempts = 5;

    while (attempts < maxAttempts) {
      const parts =
        response.candidates?.[0]?.content?.parts || [];

      const functionCalls = parts
        .filter((part: any) => part.functionCall)
        .map((part: any) => part.functionCall);

      if (functionCalls.length === 0) {
        break;
      }

      // Add model function-call response.
      contents.push({
        role: 'model',
        parts,
      });

      // Execute requested functions and combine all responses into a single 'user' turn.
      const functionResponseParts: any[] = [];
      for (const call of functionCalls) {
        const name = call.name;
        const args = call.args || {};

        let result: any = {
          error: 'Unknown function',
        };

        if (name === 'search_marketplace_products') {
          result = await searchProducts(args);
        } else if (name === 'get_authenticated_user_orders') {
          result = await getOrders();
        } else if (name === 'get_latest_sensor_readings') {
          result = await getSensorReadings();
        } else if (name === 'get_farmer_context') {
          result = await getFarmerContext();
        } else if (name === 'get_market_prices') {
          const fallbackLocation = !args.location ? await getAuthenticatedUserLocation() : null;
          const mRes = await queryMarketPrices({
            search: args.commodity || undefined,
            location: args.location || fallbackLocation || undefined,
            limit: 15,
          });
          result = {
            records: mRes.records,
            lastSync: mRes.lastSync,
            resolvedLocation: args.location || fallbackLocation || null,
            notice: 'Official daily AGMARKNET / data.gov.in wholesale reports.',
          };
        }

        functionResponseParts.push({
          functionResponse: {
            name,
            response: toPlainJson(result),
          },
        });
      }

      // Return all function results to Gemini in a single alternating turn.
      contents.push({
        role: 'user',
        parts: functionResponseParts,
      });

      attempts++;

      // Generate next response.
      response = await generateWithRetry(ai, {
        model,
        contents,
        config,
      });
    }

    // --------------------------------------------------
    // FINAL RESPONSE
    // --------------------------------------------------

    const reply = response.text || '';

    if (!reply.trim()) {
      return NextResponse.json(
        {
          error:
            'The assistant could not generate a response. Please try again.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      reply,
    });

  } catch (error: any) {
    const info = describeGeminiError(error);
    const model =
      process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

    if (info.isAuth) {
      console.error('AgriSmart Gemini assistant error:', 'Authentication failed');

      return NextResponse.json(
        {
          error:
            'Gemini API key is invalid. Check .env.local and restart the server.',
        },
        { status: 401 }
      );
    }

    if (info.isQuota) {
      const retryAfterSec = info.retryDelayMs != null
        ? Math.max(1, Math.ceil(info.retryDelayMs / 1000))
        : DEFAULT_RETRY_AFTER_SEC;

      console.error(
        'AgriSmart Gemini assistant error:',
        `Quota exhausted for model ${model}`
      );

      return NextResponse.json(
        {
          error:
            `Gemini API quota exceeded for model "${model}" ` +
            `(free tier allows about 15 requests per minute). ` +
            `Please wait ${retryAfterSec}s and try again.`,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(retryAfterSec),
          },
        }
      );
    }

    if (info.isBusy) {
      console.error('AgriSmart Gemini assistant error:', 'Service busy');

      return NextResponse.json(
        {
          error:
            'The AI service is temporarily busy. Please try again shortly.',
        },
        {
          status: 503,
          headers: {
            'Retry-After': '5',
          },
        }
      );
    }

    console.error('AgriSmart Gemini assistant error:', info.raw);

    return NextResponse.json(
      {
        error: info.raw || 'Gemini AI provider error',
      },
      { status: 500 }
    );
  }
}
