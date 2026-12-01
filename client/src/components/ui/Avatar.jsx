import { useState } from 'react';
import { env } from '../../config/env';
import { cn } from '../../utils/cn';
import { getInitials } from '../../utils/initials';

const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-9 w-9 text-sm', lg: 'h-14 w-14 text-lg' };

export default function Avatar({ name, avatarVersion, imageSrc, size = 'md', className }) {
  const [failedSource, setFailedSource] = useState(null);
  const src = imageSrc ?? (avatarVersion ? `${env.apiUrl}/auth/profile-picture?v=${encodeURIComponent(avatarVersion)}` : null);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 font-semibold text-accent',
        sizes[size],
        className,
      )}
    >
      {src && failedSource !== src ? <img src={src} alt="" crossOrigin={src.startsWith('data:') ? undefined : 'use-credentials'} className="h-full w-full object-cover" onError={() => setFailedSource(src)} /> : getInitials(name)}
    </span>
  );
}
