'use client';

import React, { useState, useEffect } from 'react';
import { Sprout } from 'lucide-react';

interface SafeProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeProductImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
}: SafeProductImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-emerald-100 via-teal-50 to-amber-50 text-emerald-700/70 p-3 text-center">
        <Sprout className="w-8 h-8 mb-1 text-emerald-600/70" />
        {fallbackLabel && (
          <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-800/70 line-clamp-1">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
