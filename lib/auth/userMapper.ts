import type { MarketplaceRole, UserProfile } from '@/lib/types/marketplace';

export function mapDbUserToProfile(row: any, roleOverride?: MarketplaceRole): UserProfile {
  let meta: Record<string, any> = {};
  if (row.metadata) {
    try {
      meta = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
    } catch {
      meta = {};
    }
  }

  const dbRole = String(row.role || 'buyer').toUpperCase();
  const resolvedRole: MarketplaceRole =
    roleOverride ||
    (dbRole === 'FARMER' || dbRole === 'BUYER' || dbRole === 'ADMIN' ? dbRole : 'BUYER');

  const isVerified = Boolean(
    row.is_verified === 1 && String(row.verification_status || '').toUpperCase() === 'VERIFIED'
  );

  return {
    id: String(row.id),
    name: row.name || '',
    email: row.email || '',
    phone: row.phone || '',
    role: resolvedRole,
    avatarUrl: row.avatar_url || meta.avatarUrl || undefined,
    state: row.state || meta.state || '',
    district: row.district || meta.district || '',
    villageOrCity: row.village_or_city || meta.villageOrCity || '',
    pincode: row.pincode || meta.pincode || '',
    isVerified,
    farmName: row.farm_name || meta.farmName || undefined,
    farmSizeAcres: row.farm_size_acres != null ? Number(row.farm_size_acres) : meta.farmSizeAcres,
    farmingType: row.farming_type || meta.farmingType || undefined,
    cropsGrown: Array.isArray(meta.cropsGrown) ? meta.cropsGrown : undefined,
    preferredLanguage: (['en', 'kn', 'hi'].includes(row.preferred_language || meta.preferredLanguage)
      ? (row.preferred_language || meta.preferredLanguage)
      : 'en') as 'en' | 'kn' | 'hi',
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
  };
}
