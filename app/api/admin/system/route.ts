import fs from 'fs';
import path from 'path';
import os from 'os';
import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';
import { logAdminAudit } from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const dbStart = Date.now();
    await pool.query('SELECT 1');
    const dbLatencyMs = Date.now() - dbStart;

    const [tblRows]: any = await pool.query('SHOW TABLE STATUS');
    const tables = (tblRows || []).map((t: any) => ({
      name: t.Name,
      rows: Number(t.Rows || 0),
      dataBytes: Number(t.Data_length || 0),
      indexBytes: Number(t.Index_length || 0),
      engine: t.Engine,
    }));

    const backupsDir = path.join(process.cwd(), 'backups');
    let backups: { name: string; sizeBytes: number; createdAt: string }[] = [];
    if (fs.existsSync(backupsDir)) {
      backups = fs
        .readdirSync(backupsDir)
        .filter((f) => f.endsWith('.json') || f.endsWith('.sql'))
        .map((name) => {
          const st = fs.statSync(path.join(backupsDir, name));
          return {
            name,
            sizeBytes: st.size,
            createdAt: st.mtime.toISOString(),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    let uploadFilesCount = 0;
    let uploadTotalBytes = 0;
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else {
          uploadFilesCount++;
          uploadTotalBytes += fs.statSync(full).size;
        }
      }
    };
    walk(uploadsDir);

    const mem = process.memoryUsage();
    return NextResponse.json({
      success: true,
      database: {
        status: 'CONNECTED',
        latencyMs: dbLatencyMs,
        tablesCount: tables.length,
        tables,
      },
      backups,
      uploads: {
        filesCount: uploadFilesCount,
        totalBytes: uploadTotalBytes,
      },
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        rssMb: Math.round(mem.rss / 1024 / 1024),
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        hostTotalMemGb: Number((os.totalmem() / 1024 / 1024 / 1024).toFixed(2)),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const backupsDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });

    const [tblRows]: any = await pool.query('SHOW TABLES');
    const snapshot: any = {
      createdAt: new Date().toISOString(),
      triggeredByAdmin: auth.user.email,
      tables: {},
      rowCounts: {},
    };

    for (const r of tblRows || []) {
      const tName = Object.values(r)[0] as string;
      const [rows]: any = await pool.query('SELECT * FROM `' + tName + '`');
      // Redact password hashes & 2FA secrets in UI-triggered snapshots for extra safety
      const safeRows =
        tName === 'users'
          ? rows.map((u: any) => ({
              ...u,
              password: '[REDACTED]',
              two_factor_secret_enc: u.two_factor_secret_enc ? '[REDACTED]' : null,
              two_factor_backup_hashes: u.two_factor_backup_hashes ? '[REDACTED]' : null,
            }))
          : rows;
      snapshot.tables[tName] = safeRows;
      snapshot.rowCounts[tName] = safeRows.length;
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `manual_backup_${stamp}.json`;
    const fullPath = path.join(backupsDir, fileName);
    fs.writeFileSync(fullPath, JSON.stringify(snapshot, null, 2), 'utf8');
    const sizeBytes = fs.statSync(fullPath).size;

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_CREATE_DATABASE_BACKUP',
      targetType: 'backup',
      targetId: fileName,
      details: { sizeBytes, tablesCount: Object.keys(snapshot.rowCounts).length },
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, fileName, sizeBytes });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
