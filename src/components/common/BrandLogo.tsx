import React from 'react';

export const BRAND_LOGO_SRC = '/assets/aistudio/image_9f9bc45d.png';

interface BrandLogoProps {
  className?: string;
  alt?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = 'h-9 w-9 rounded-xl',
  alt = 'Logo 3facil.com',
}) => {
  return (
    <span
      className={`relative inline-block overflow-hidden bg-[#3144e1] shrink-0 select-none ${className}`}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt={alt}
        draggable={false}
        className="absolute max-w-none w-[159.46%] h-[154.5%] -left-[31.08%] -top-[24.32%] pointer-events-none"
      />
    </span>
  );
};
