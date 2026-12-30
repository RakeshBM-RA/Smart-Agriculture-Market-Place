'use client';

export function getAdminCsrfCookie(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)sam_admin_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export async function adminFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers || {});

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = getAdminCsrfCookie();
    if (csrf && !headers.has('x-admin-csrf')) {
      headers.set('x-admin-csrf', csrf);
    }
    if (!headers.has('Content-Type') && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
  }

  return fetch(input, {
    ...init,
    credentials: 'include',
    cache: init.cache || 'no-store',
    headers,
  });
}
