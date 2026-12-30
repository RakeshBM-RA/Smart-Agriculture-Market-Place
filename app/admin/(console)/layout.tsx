import React from 'react';
import { redirect } from 'next/navigation';
import { verifySuperAdminRequest } from '@/lib/auth/adminSecurity';
import SuperAdminShell from '@/components/admin/SuperAdminShell';

export const dynamic = 'force-dynamic';

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await verifySuperAdminRequest();
  if (!auth.ok) {
    redirect('/admin/login');
  }

  return (
    <SuperAdminShell
      admin={auth.adminUser}
      sessionId={auth.sessionId}
      expiresAt={auth.expiresAt}
    >
      {children}
    </SuperAdminShell>
  );
}
