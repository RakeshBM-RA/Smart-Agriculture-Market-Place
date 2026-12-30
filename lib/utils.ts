export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPct(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}

export function formatDate(dateString: string): string {
  try {
    const d = new Date(dateString);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
}

export function getSeverityBadgeClass(severity: string): string {
  switch (severity?.toUpperCase()) {
    case 'CRITICAL':
      return 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
    case 'HIGH':
    case 'URGENT':
      return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
    case 'MEDIUM':
      return 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20';
    case 'LOW':
      return 'bg-blue-500/10 text-blue-400 border border-blue-500/20';
    case 'OPTIMAL':
      return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
    default:
      return 'bg-slate-800 text-slate-300 border border-slate-700';
  }
}

export function getDeviceStatusClass(status: string): { badge: string; dot: string } {
  switch (status?.toUpperCase()) {
    case 'ONLINE':
      return {
        badge: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
        dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]',
      };
    case 'WARNING':
      return {
        badge: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
        dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]',
      };
    case 'MAINTENANCE':
      return {
        badge: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
        dot: 'bg-cyan-400',
      };
    case 'OFFLINE':
    default:
      return {
        badge: 'bg-rose-500/10 text-rose-400 border border-rose-500/20',
        dot: 'bg-rose-400',
      };
  }
}

export function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}
