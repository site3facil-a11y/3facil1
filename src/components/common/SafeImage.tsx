import React, { useState, useEffect } from 'react';
import { ImageOff } from 'lucide-react';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackText?: string;
  compact?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt = 'Imagem do item',
  className = '',
  fallbackText = 'Foto indisponível',
  compact = false,
  onError,
  ...props
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 select-none ${
          compact ? 'p-1' : 'p-2'
        } ${className}`}
        role="img"
        title={fallbackText}
        aria-label={alt || fallbackText}
      >
        <ImageOff className={compact ? 'w-5 h-5 opacity-60 shrink-0' : 'w-8 h-8 mb-1.5 opacity-60 shrink-0'} />
        {!compact && (
          <span className="text-[11px] leading-tight font-medium tracking-wide text-center break-words max-w-full">
            {fallbackText}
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
      onError={(e) => {
        setHasError(true);
        if (onError) onError(e);
      }}
      loading="lazy"
      {...props}
    />
  );
};
