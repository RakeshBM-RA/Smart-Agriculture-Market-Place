import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';
import { logAdminAudit } from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const probeGemini = req.nextUrl.searchParams.get('probeGemini') === '1';
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
    const geminiModel = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

    let geminiHealth: { status: string; latencyMs: number | null; detail: string } = {
      status: geminiConfigured ? 'CONFIGURED' : 'UNCONFIGURED',
      latencyMs: null,
      detail: geminiConfigured
        ? `Key present for model ${geminiModel} (click "Run Live Probe" to test API round-trip).`
        : 'GEMINI_API_KEY is missing in environment configuration.',
    };

    if (probeGemini && geminiConfigured) {
      const start = Date.now();
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
        const r = await Promise.race([
          ai.models.generateContent({
            model: geminiModel,
            contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }],
            config: { maxOutputTokens: 10, httpOptions: { retryOptions: { attempts: 1 } } },
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Gemini probe timed out (8s)')), 8000)),
        ]) as any;
        geminiHealth = {
          status: 'ONLINE',
          latencyMs: Date.now() - start,
          detail: `Verified response from ${geminiModel}: "${String(r?.text || 'OK').trim().slice(0, 30)}"`,
        };
      } catch (err: any) {
        geminiHealth = {
          status: 'DEGRADED',
          latencyMs: Date.now() - start,
          detail: err?.message ? String(err.message).slice(0, 180) : 'Gemini probe failed',
        };
      }
    }

    // Live HTTP check on Whisper FastAPI service (127.0.0.1:8001/health)
    let whisperHealth: { status: string; endpoint: string; detail: string } = {
      status: 'OFFLINE',
      endpoint: 'http://127.0.0.1:8001/health',
      detail: 'Whisper service did not respond on port 8001.',
    };
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      const wRes = await fetch('http://127.0.0.1:8001/health', { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (wRes.ok) {
        const wData = await wRes.json().catch(() => ({}));
        whisperHealth = {
          status: 'ONLINE',
          endpoint: 'http://127.0.0.1:8001/health',
          detail: `Whisper FastAPI active (${wData?.model || 'faster-whisper small'})`,
        };
      } else {
        whisperHealth.detail = `HTTP ${wRes.status} from Whisper health endpoint`;
      }
    } catch {
      whisperHealth.status = 'UNAVAILABLE';
      whisperHealth.detail = 'Local Whisper STT process is not running on 127.0.0.1:8001 (start via start-agrismart.ps1).';
    }

    const pool = getDbPool();
    const [syncRows]: any = await pool.query(
      'SELECT source, status, records_upserted, synced_at, error_message FROM market_sync_logs ORDER BY id DESC LIMIT 5'
    );
    const [settingsRows]: any = await pool.query(
      "SELECT setting_key, setting_value FROM platform_settings WHERE setting_key IN ('feature_flags','language_settings')"
    );
    const settings: Record<string, any> = {};
    for (const r of settingsRows || []) {
      settings[r.setting_key] =
        typeof r.setting_value === 'string' ? JSON.parse(r.setting_value) : r.setting_value;
    }

    return NextResponse.json({
      success: true,
      gemini: geminiHealth,
      whisper: whisperHealth,
      agmarknetLogs: syncRows || [],
      settings,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const body = await req.json();
    const pool = getDbPool();

    if (body.featureFlags) {
      await pool.query(
        `INSERT INTO platform_settings (setting_key, setting_value, updated_by)
         VALUES ('feature_flags', ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
        [JSON.stringify(body.featureFlags), auth.user.id]
      );
    }

    if (body.languageSettings) {
      await pool.query(
        `INSERT INTO platform_settings (setting_key, setting_value, updated_by)
         VALUES ('language_settings', ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
        [JSON.stringify(body.languageSettings), auth.user.id]
      );
    }

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_UPDATE_AI_LANGUAGE_SETTINGS',
      targetType: 'platform_settings',
      details: body,
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
