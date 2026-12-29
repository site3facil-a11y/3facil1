import React, { useState } from 'react';
import { UserCheck } from 'lucide-react';

export const VIRTUAL_ATTENDANT_SRC =
  '/assets/aistudio/atendente-virtual-3facil_e397c24b.png';

interface VirtualAttendantAvatarProps {
  className?: string;
  alt?: string;
}

export const VirtualAttendantAvatar: React.FC<VirtualAttendantAvatarProps> = ({
  className = 'w-12 h-12 sm:w-14 sm:h-14',
  alt = 'Atendente virtual 3facil',
}) => {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <span
        aria-label={alt}
        className={`inline-flex items-center justify-center shrink-0 text-slate-500 ${className}`}
      >
        <UserCheck className="w-7 h-7" />
      </span>
    );
  }

  return (
    <img
      src={VIRTUAL_ATTENDANT_SRC}
      alt={alt}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`inline-block aspect-square object-contain object-bottom bg-transparent shrink-0 select-none ${className}`}
    />
  );
};
