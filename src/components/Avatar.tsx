import React, { useEffect, useState } from 'react';
import { useBasicMode } from '../lib/basicMode.tsx';

interface AvatarProps {
  src?: string | null;
  name: string;
  sizeClass?: string;
  textClass?: string;
  ringClass?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  sizeClass = 'w-10 h-10',
  textClass = 'text-sm',
  ringClass = 'border border-white/15',
}) => {
  const { basicMode } = useBasicMode();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initial = (name || 'U').trim().charAt(0).toUpperCase();

  if (!basicMode && src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover bg-zinc-800 ${ringClass} shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-zinc-800 ${ringClass} flex items-center justify-center font-bold text-white shrink-0 ${textClass}`}
      aria-label={name}
    >
      {initial}
    </div>
  );
};
