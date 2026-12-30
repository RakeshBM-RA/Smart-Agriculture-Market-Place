import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie } from '@/lib/auth/session';
import { getDbPool } from '@/lib/db/mysql';
import { mapDbUserToProfile } from '@/lib/auth/userMapper';
import { getAuthenticatedSession } from '@/lib/auth/getFarmerUser';
import type { MarketplaceRole } from '@/lib/types/marketplace';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedSession();
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const numericId = Number(auth.dbUser.id);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ success: false, error: 'Invalid user ID.' }, { status: 400 });
    }

    const body = await req.json();
    const pool = getDbPool();
    const current = auth.dbUser;
    const currentMeta = current.metadata
      ? typeof current.metadata === 'string'
        ? JSON.parse(current.metadata)
        : current.metadata
      : {};

    const nextName = body.name != null ? String(body.name).trim() : current.name;
    const nextPhone = body.phone != null ? String(body.phone).trim() : current.phone;
    const nextFarmName = body.farmName !== undefined ? (String(body.farmName).trim() || null) : current.farm_name;
    const nextAvatarUrl = body.avatarUrl !== undefined ? (String(body.avatarUrl).trim() || null) : current.avatar_url;
    const nextState = body.state !== undefined ? String(body.state).trim() : current.state;
    const nextDistrict = body.district !== undefined ? String(body.district).trim() : current.district;
    const nextVillage = body.villageOrCity !== undefined ? String(body.villageOrCity).trim() : current.village_or_city;
    const nextPincode = body.pincode !== undefined ? String(body.pincode).trim() : current.pincode;
    const nextFarmSize = body.farmSizeAcres !== undefined ? Number(body.farmSizeAcres) || null : current.farm_size_acres;
    const nextFarmingType = body.farmingType !== undefined ? String(body.farmingType).trim() : current.farming_type;
    const nextCropsGrown = Array.isArray(body.cropsGrown) ? body.cropsGrown : currentMeta.cropsGrown;
    const nextPreferredLang = ['en', 'kn', 'hi'].includes(body.preferredLanguage)
      ? body.preferredLanguage
      : current.preferred_language || currentMeta.preferredLanguage || 'en';

    let nextDbRole = current.role;
    let roleOverride: MarketplaceRole = auth.modeRole;
    if (body.role === 'FARMER' || body.role === 'BUYER') {
      roleOverride = body.role;
    }

    // Farmer verification submission / completion
    let isVerified = current.is_verified;
    let verificationStatus = current.verification_status;
    if (body.submitFarmerVerification && nextFarmName && nextState && nextDistrict) {
      isVerified = 1;
      verificationStatus = 'VERIFIED';
      nextDbRole = 'farmer';
      roleOverride = 'FARMER';
    }

    const updatedMeta = {
      ...currentMeta,
      state: nextState,
      district: nextDistrict,
      villageOrCity: nextVillage,
      pincode: nextPincode,
      farmName: nextFarmName,
      avatarUrl: nextAvatarUrl,
      farmSizeAcres: nextFarmSize,
      farmingType: nextFarmingType,
      cropsGrown: nextCropsGrown,
      preferredLanguage: nextPreferredLang,
      isVerified: isVerified === 1,
      verificationStatus,
    };

    await pool.query(
      `UPDATE users SET
         name = ?, phone = ?, role = ?, farm_name = ?, avatar_url = ?,
         state = ?, district = ?, village_or_city = ?, pincode = ?,
         farm_size_acres = ?, farming_type = ?, is_verified = ?, verification_status = ?,
         preferred_language = ?, metadata = ?
       WHERE id = ?`,
      [
        nextName,
        nextPhone,
        nextDbRole,
        nextFarmName,
        nextAvatarUrl,
        nextState,
        nextDistrict,
        nextVillage,
        nextPincode,
        nextFarmSize,
        nextFarmingType,
        isVerified,
        verificationStatus,
        nextPreferredLang,
        JSON.stringify(updatedMeta),
        numericId,
      ]
    );

    const [updatedRows]: any = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [numericId]);
    const freshUser = mapDbUserToProfile(updatedRows[0], roleOverride);
    const response = NextResponse.json({ success: true, user: freshUser });
    await attachSessionCookie(response, freshUser, true);
    return response;
  } catch (err: any) {
    console.error('Profile update error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to update profile.' },
      { status: 500 }
    );
  }
}
