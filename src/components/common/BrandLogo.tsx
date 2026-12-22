import React from 'react';

export const BRAND_LOGO_SRC =
  '/assets/aistudio/icone-3facil-toldo-branco-original-512_37e3ccd7.png';

interface BrandLogoProps {
  className?: string;
  alt?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = 'h-9 w-9',
  alt = 'Logo 3facil.com',
}) => {
  return (
    <img
      src={BRAND_LOGO_SRC}
      alt={alt}
      draggable={false}
      className={`inline-block object-contain shrink-0 select-none ${className}`}
    />
  );
};
