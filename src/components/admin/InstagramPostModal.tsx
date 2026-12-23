import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Instagram,
  X,
  Download,
  Copy,
  Check,
  Smartphone,
  Square,
  RectangleVertical,
  ExternalLink,
  MessageCircle,
  Share2,
  Car,
  Home,
  ShoppingBag,
  Briefcase,
  Film,
  Loader2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { StoreItem, StoreProfile, StoreType } from '../../types/store';
import { formatCurrency, formatNumber, formatPhoneBR } from '../../utils/formatters';
import { BRAND_LOGO_SRC } from '../common/BrandLogo';

interface InstagramPostModalProps {
  item: StoreItem;
  store: StoreProfile;
  isOpen: boolean;
  onClose: () => void;
  isDark?: boolean;
}

type PostFormat = 'feed4x5' | 'stories' | 'square';
type ThemeStyle = 'light' | 'dark' | 'segment';

interface FormatSpec {
  id: PostFormat;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  padX: number;
  showQr: boolean;
}

const FORMAT_SPECS: Record<PostFormat, FormatSpec> = {
  feed4x5: {
    id: 'feed4x5',
    label: 'Feed (4:5)',
    shortLabel: '1080×1350',
    width: 1080,
    height: 1350,
    safeTop: 64,
    safeBottom: 64,
    padX: 60,
    showQr: false,
  },
  stories: {
    id: 'stories',
    label: 'Stories / Status (9:16)',
    shortLabel: '1080×1920',
    width: 1080,
    height: 1920,
    safeTop: 200,
    safeBottom: 200,
    padX: 64,
    showQr: true,
  },
  square: {
    id: 'square',
    label: 'Quadrado (1:1)',
    shortLabel: '1080×1080',
    width: 1080,
    height: 1080,
    safeTop: 52,
    safeBottom: 52,
    padX: 56,
    showQr: false,
  },
};

const SEGMENT_META: Record<
  StoreType,
  {
    label: string;
    primary: string;
    darkBg: string;
    lightTint: string;
    badgeBg: string;
    hashtags: string[];
  }
> = {
  veiculo: {
    label: 'Veículos',
    primary: '#dc2626',
    darkBg: '#450a0a',
    lightTint: '#fef2f2',
    badgeBg: '#dc2626',
    hashtags: ['#veiculos', '#carros', '#seminovos', '#oportunidade'],
  },
  imovel: {
    label: 'Imóveis',
    primary: '#059669',
    darkBg: '#064e3b',
    lightTint: '#ecfdf5',
    badgeBg: '#059669',
    hashtags: ['#imoveis', '#imobiliaria', '#casa', '#apartamento'],
  },
  produto: {
    label: 'Produtos',
    primary: '#2563eb',
    darkBg: '#1e3a8a',
    lightTint: '#eff6ff',
    badgeBg: '#2563eb',
    hashtags: ['#produtos', '#lojaonline', '#oferta', '#promocao'],
  },
  servico: {
    label: 'Serviços',
    primary: '#7c3aed',
    darkBg: '#3b0764',
    lightTint: '#f5f3ff',
    badgeBg: '#7c3aed',
    hashtags: ['#servicos', '#atendimento', '#orcamento', '#profissional'],
  },
};

const BADGE_OPTIONS = ['OPORTUNIDADE', 'NOVIDADE', 'OFERTA', 'EXCLUSIVO'];

const normalizeTag = (val?: string): string => {
  if (!val) return '';
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
};

const drawSegmentIcon = (
  ctx: CanvasRenderingContext2D,
  type: StoreType,
  x: number,
  y: number,
  size: number,
  color: string
) => {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'veiculo') {
    ctx.beginPath();
    ctx.moveTo(5, 16);
    ctx.lineTo(3, 16);
    ctx.lineTo(3, 12);
    ctx.lineTo(5.5, 6.5);
    ctx.lineTo(18.5, 6.5);
    ctx.lineTo(21, 12);
    ctx.lineTo(21, 16);
    ctx.lineTo(19, 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, 12);
    ctx.lineTo(20, 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(7.5, 16.5, 2.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16.5, 16.5, 2.2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (type === 'imovel') {
    ctx.beginPath();
    ctx.moveTo(3, 11);
    ctx.lineTo(12, 3.5);
    ctx.lineTo(21, 11);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, 9.5);
    ctx.lineTo(5, 20);
    ctx.lineTo(19, 20);
    ctx.lineTo(19, 9.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(9.5, 20);
    ctx.lineTo(9.5, 14);
    ctx.lineTo(14.5, 14);
    ctx.lineTo(14.5, 20);
    ctx.stroke();
  } else if (type === 'servico') {
    ctx.beginPath();
    ctx.roundRect(3, 7, 18, 13, 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 7);
    ctx.lineTo(8, 5);
    ctx.lineTo(16, 5);
    ctx.lineTo(16, 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3, 12.5);
    ctx.lineTo(21, 12.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(6, 7);
    ctx.lineTo(18, 7);
    ctx.lineTo(19.5, 20);
    ctx.lineTo(4.5, 20);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(12, 7, 3.5, Math.PI, 0, false);
    ctx.stroke();
  }
  ctx.restore();
};

const wrapLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] => {
  const words = (text || '').trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines - 1) {
        let truncated = word;
        while (ctx.measureText(`${truncated}...`).width > maxWidth && truncated.length > 0) {
          truncated = truncated.slice(0, -1);
        }
        current = truncated ? `${truncated}...` : '';
        break;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
};

const loadImage = (src: string): Promise<HTMLImageElement | null> => {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
};

const SegmentIcon: React.FC<{ type: StoreType; className?: string }> = ({ type, className = 'h-3.5 w-3.5' }) => {
  if (type === 'veiculo') return <Car className={className} />;
  if (type === 'imovel') return <Home className={className} />;
  if (type === 'servico') return <Briefcase className={className} />;
  return <ShoppingBag className={className} />;
};

const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export const InstagramPostModal: React.FC<InstagramPostModalProps> = ({
  item,
  store,
  isOpen,
  onClose,
  isDark = false,
}) => {
  const [format, setFormat] = useState<PostFormat>('feed4x5');
  const [themeStyle, setThemeStyle] = useState<ThemeStyle>('light');
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [customBadge, setCustomBadge] = useState('OPORTUNIDADE');
  const [showPrice, setShowPrice] = useState(true);
  const [showSpecs, setShowSpecs] = useState(true);
  const [showContact, setShowContact] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [captionText, setCaptionText] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const hiddenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const segmentType: StoreType = item.itemType || store.type || 'produto';
  const seg = SEGMENT_META[segmentType] || SEGMENT_META.produto;
  const spec = FORMAT_SPECS[format];

  const storeSlug = store.slug || '';
  const shortStoreUrl = storeSlug ? `3facil.com/${storeSlug}` : '3facil.com';
  const fullStoreUrl = storeSlug ? `https://www.3facil.com/${storeSlug}` : 'https://www.3facil.com';
  const formattedWhatsapp = store.whatsapp ? formatPhoneBR(store.whatsapp) : '';

  const images = useMemo(
    () => (item.images && item.images.length > 0 ? item.images : []),
    [item.images]
  );
  const currentImage = images[selectedImageIndex] || images[0] || '';

  const hasPromo =
    typeof item.promotionalPrice === 'number' &&
    item.promotionalPrice > 0 &&
    typeof item.price === 'number' &&
    item.promotionalPrice < item.price;

  const discountPct = hasPromo && item.price
    ? Math.round(((item.price - (item.promotionalPrice as number)) / item.price) * 100)
    : 0;

  const isSobConsulta = item.itemType === 'servico' && item.priceType === 'sob_consulta';
  const isAPartirDe = item.itemType === 'servico' && item.priceType === 'a_partir_de';
  const rentSuffix = item.itemType === 'imovel' && item.transactionType === 'aluguel' ? '/mês' : '';

  const finalPriceLabel = isSobConsulta
    ? 'Sob Consulta'
    : `${isAPartirDe ? 'A partir de ' : ''}${formatCurrency(hasPromo ? item.promotionalPrice : item.price)}${rentSuffix}`;

  const originalPriceLabel = hasPromo ? `De ${formatCurrency(item.price)}` : '';

  const cityStateLabel = store.city
    ? `${store.city}${store.state ? ` - ${store.state}` : ''}`
    : '';

  const supportsVideo =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';

  // Gera especificações resumidas para o banner e legenda
  const getSpecsList = (): string[] => {
    const specs: string[] = [];
    if (item.itemType === 'veiculo') {
      if (item.yearFab && item.yearModel) specs.push(`${item.yearFab}/${item.yearModel}`);
      if (item.mileage !== undefined) specs.push(`${formatNumber(item.mileage)} km`);
      if (item.transmission) specs.push(item.transmission.toUpperCase());
      if (item.fuel) specs.push(item.fuel.toUpperCase());
    } else if (item.itemType === 'imovel') {
      if (item.areaUtil) specs.push(`${item.areaUtil} m²`);
      if (item.bedrooms) specs.push(`${item.bedrooms} quartos`);
      if (item.garageSpots) specs.push(`${item.garageSpots} vagas`);
      if (item.neighborhood) specs.push(item.neighborhood);
    } else if (item.itemType === 'produto') {
      if (item.condition) specs.push(item.condition === 'novo' ? 'Novo' : item.condition === 'usado' ? 'Seminovo' : 'Reembalado');
      if (item.brand) specs.push(item.brand);
      if (item.inStock) specs.push('Pronta entrega');
    } else if (item.itemType === 'servico') {
      if (item.estimatedDuration) specs.push(item.estimatedDuration);
      if (item.category) specs.push(item.category);
    }
    return specs.slice(0, 4);
  };

  // Gera QR Code da vitrine (usado no formato Stories/Status 9:16)
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(fullStoreUrl, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [fullStoreUrl]);

  // Limpa URL de vídeo gerada ao fechar ou trocar anúncio/formato
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
      setVideoFile(null);
    }
  }, [format, themeStyle, selectedImageIndex, customBadge, showPrice, showSpecs, showContact]);

  // Legenda inteligente atualizada
  const generateCaption = (): string => {
    const priceLine = hasPromo
      ? `💰 De ${formatCurrency(item.price)} por apenas *${formatCurrency(item.promotionalPrice)}*${discountPct > 0 ? ` (-${discountPct}%)` : ''}`
      : `💰 ${finalPriceLabel}`;

    const introIcon =
      segmentType === 'veiculo' ? '🚗' : segmentType === 'imovel' ? '🏡' : segmentType === 'servico' ? '💼' : '🛍️';

    const specs = getSpecsList();
    const specsText = specs.length > 0 ? `\n\n📌 Destaques:\n${specs.map((s) => `• ${s}`).join('\n')}` : '';

    const cta = formattedWhatsapp
      ? `📲 Chama no WhatsApp e garanta já: ${formattedWhatsapp}`
      : `📲 Fale com ${store.name} pela vitrine online!`;

    const tags = new Set<string>(['#3facil']);
    const storeTag = normalizeTag(store.name);
    if (storeTag) tags.add(`#${storeTag}`);
    seg.hashtags.forEach((h) => tags.add(h));
    if (item.itemType === 'veiculo' && item.brand) {
      const b = normalizeTag(item.brand);
      if (b) tags.add(`#${b}`);
    }
    if (item.itemType === 'imovel' && item.neighborhood) {
      const n = normalizeTag(item.neighborhood);
      if (n) tags.add(`#${n}`);
    }
    const cityTag = normalizeTag(store.city);
    if (cityTag) tags.add(`#${cityTag}`);
    const stateTag = normalizeTag(store.state);
    if (stateTag) tags.add(`#${stateTag}`);

    return `${introIcon} *${item.title}*\n🏪 ${store.name}${cityStateLabel ? ` • ${cityStateLabel}` : ''}\n${priceLine}${specsText}\n\n${cta}\n\n🔗 Veja mais na vitrine: ${fullStoreUrl}\n\n${Array.from(tags).join(' ')}`;
  };

  useEffect(() => {
    setCaptionText(generateCaption());
  }, [item.id, store.id, format, showPrice, showContact]);

  if (!isOpen) return null;

  const showNotice = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleCopyCaption = () => {
    navigator.clipboard?.writeText(captionText).catch(() => {});
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 3000);
  };

  // Desenha a arte no Canvas (reusado pelo PNG estático e por cada frame do vídeo)
  const drawArtwork = (
    ctx: CanvasRenderingContext2D,
    assets: {
      photo: HTMLImageElement | null;
      logo: HTMLImageElement | null;
      qr: HTMLImageElement | null;
    },
    animProgress = 1
  ) => {
    const { width, height, safeTop, safeBottom, padX, showQr } = spec;
    const isLight = themeStyle === 'light';
    const isSegment = themeStyle === 'segment';

    const textPrimary = isLight ? '#0f172a' : '#ffffff';
    const textMuted = isLight ? '#475569' : isSegment ? 'rgba(255,255,255,0.85)' : '#cbd5e1';
    const accentColor = isSegment ? '#ffffff' : seg.primary;
    const dividerColor = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.16)';

    // 1. Fundo
    const bgGrad = ctx.createLinearGradient(0, 0, width * 0.4, height);
    if (isLight) {
      bgGrad.addColorStop(0, '#f0f6ff');
      bgGrad.addColorStop(0.55, '#ffffff');
      bgGrad.addColorStop(1, seg.lightTint);
    } else if (isSegment) {
      bgGrad.addColorStop(0, seg.primary);
      bgGrad.addColorStop(1, seg.darkBg);
    } else {
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(1, '#020617');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Faixa superior de acento da marca/segmento
    const barGrad = ctx.createLinearGradient(0, 0, width, 0);
    barGrad.addColorStop(0, '#0f46ea');
    barGrad.addColorStop(1, isSegment ? '#ffffff' : seg.primary);
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, 0, width, 16);

    const contentW = width - padX * 2;
    const headerEase = easeOutCubic(Math.min(1, animProgress / 0.3));
    const priceEase = easeOutCubic(Math.min(1, Math.max(0, (animProgress - 0.14) / 0.28)));
    const footerEase = easeOutCubic(Math.min(1, Math.max(0, (animProgress - 0.28) / 0.28)));

    // 2. Cabeçalho: Ícone 3facil + Nome da Loja + Cidade + Selo
    ctx.save();
    ctx.globalAlpha = headerEase;
    ctx.translate(0, (1 - headerEase) * 18);

    let textStartX = padX;
    if (assets.logo) {
      const logoSize = format === 'square' ? 68 : 76;
      ctx.drawImage(assets.logo, padX, safeTop, logoSize, logoSize);
      textStartX = padX + logoSize + 20;
    }

    const headerCenterY = safeTop + (format === 'square' ? 30 : 34);
    ctx.textAlign = 'left';
    ctx.fillStyle = textPrimary;
    ctx.font = `800 ${format === 'square' ? 38 : 42}px "Noto Sans", sans-serif`;

    // Reserva espaço para o selo no canto direito
    const badgeText = customBadge || seg.label.toUpperCase();
    ctx.font = '800 22px "Noto Sans", sans-serif';
    const badgeW = Math.min(300, ctx.measureText(badgeText).width + 44);
    const maxStoreNameW = contentW - (textStartX - padX) - badgeW - 24;

    ctx.font = `800 ${format === 'square' ? 36 : 40}px "Noto Sans", sans-serif`;
    let storeName = store.name || 'Loja';
    while (ctx.measureText(storeName).width > maxStoreNameW && storeName.length > 3) {
      storeName = storeName.slice(0, -1);
    }
    if (storeName !== store.name) storeName = `${storeName.trim()}...`;
    ctx.fillText(storeName, textStartX, headerCenterY);

    // Cidade + segmento
    ctx.fillStyle = textMuted;
    ctx.font = '600 24px "Noto Sans", sans-serif';
    const subParts = [seg.label];
    if (cityStateLabel) subParts.push(cityStateLabel);
    ctx.fillText(subParts.join(' • '), textStartX, headerCenterY + 34);

    // Selo (topo direito)
    const badgeH = 50;
    const badgeX = width - padX - badgeW;
    const badgeY = safeTop + 12;
    ctx.fillStyle = isSegment ? 'rgba(255,255,255,0.2)' : seg.badgeBg;
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 25);
    ctx.fill();
    if (isSegment) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 21px "Noto Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 32);
    ctx.restore();

    // 3. Dimensões verticais seguras da foto, bloco de texto e rodapé
    const imgTop = safeTop + (format === 'square' ? 102 : 118);
    const footerH = showQr ? 176 : showContact ? 116 : 92;
    const footerTop = height - safeBottom - footerH;
    const infoBlockH =
      (format === 'square' ? 196 : format === 'feed4x5' ? 250 : 320);
    const imgHeight = Math.max(360, footerTop - infoBlockH - imgTop - 28);

    // 4. Foto do produto com recorte arredondado e zoom suave na animação
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(padX, imgTop, contentW, imgHeight, 34);
    ctx.clip();

    if (assets.photo) {
      const zoom = 1 + (1 - Math.cos(animProgress * Math.PI)) * 0.055; // 1.00 -> 1.11 suave
      const baseScale = Math.max(contentW / assets.photo.width, imgHeight / assets.photo.height);
      const nw = assets.photo.width * baseScale * zoom;
      const nh = assets.photo.height * baseScale * zoom;
      const nx = padX + (contentW - nw) / 2;
      const ny = imgTop + (imgHeight - nh) / 2;
      ctx.drawImage(assets.photo, nx, ny, nw, nh);
    } else {
      ctx.fillStyle = isLight ? '#e2e8f0' : '#1e293b';
      ctx.fillRect(padX, imgTop, contentW, imgHeight);
      drawSegmentIcon(ctx, segmentType, width / 2 - 48, imgTop + imgHeight / 2 - 64, 96, seg.primary);
      ctx.fillStyle = isLight ? '#475569' : '#94a3b8';
      ctx.font = '700 28px "Noto Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(seg.label, width / 2, imgTop + imgHeight / 2 + 64);
    }

    // Selo de desconto sobre a foto quando houver promoção
    if (showPrice && hasPromo && discountPct > 0) {
      const dLabel = `-${discountPct}% OFF`;
      ctx.font = '900 26px "Noto Sans", sans-serif';
      const dw = ctx.measureText(dLabel).width + 38;
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.roundRect(padX + 24, imgTop + 24, dw, 54, 16);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(dLabel, padX + 24 + dw / 2, imgTop + 60);
    }
    ctx.restore();

    // Borda sutil da foto
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(padX, imgTop, contentW, imgHeight, 34);
    ctx.stroke();

    // 5. Bloco de título, preço e detalhes
    let cursorY = imgTop + imgHeight + (format === 'square' ? 50 : 62);
    ctx.save();
    ctx.globalAlpha = priceEase;
    ctx.translate(0, (1 - priceEase) * 26);

    // Chip discreto do segmento com ícone
    const chipLabel = seg.label.toUpperCase();
    ctx.font = '800 18px "Noto Sans", sans-serif';
    const chipW = ctx.measureText(chipLabel).width + 54;
    const chipY = cursorY - 30;
    ctx.fillStyle = isLight ? seg.lightTint : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(padX, chipY, chipW, 36, 18);
    ctx.fill();
    drawSegmentIcon(ctx, segmentType, padX + 12, chipY + 7, 22, isSegment ? '#ffffff' : seg.primary);
    ctx.fillStyle = isSegment ? '#ffffff' : seg.primary;
    ctx.textAlign = 'left';
    ctx.fillText(chipLabel, padX + 40, chipY + 25);

    cursorY += 54;

    // Título (até 2 linhas com reticências)
    ctx.fillStyle = textPrimary;
    const titleSize = format === 'square' ? 38 : 44;
    ctx.font = `800 ${titleSize}px "Noto Sans", sans-serif`;
    const titleLines = wrapLines(ctx, item.title, contentW, format === 'square' ? 1 : 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, padX, cursorY + idx * (titleSize + 8));
    });
    cursorY += titleLines.length * (titleSize + 8) + 12;

    // Preço (com De / Por promocional)
    if (showPrice) {
      if (hasPromo) {
        ctx.fillStyle = isLight ? '#64748b' : 'rgba(255,255,255,0.72)';
        ctx.font = '600 28px "Noto Sans", sans-serif';
        const deW = ctx.measureText(originalPriceLabel).width;
        ctx.fillText(originalPriceLabel, padX, cursorY);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(padX, cursorY - 9);
        ctx.lineTo(padX + deW, cursorY - 9);
        ctx.stroke();
        cursorY += 58;
      }

      ctx.fillStyle = isSegment ? '#fef08a' : isLight ? '#047857' : '#34d399';
      ctx.font = `900 ${format === 'square' ? 54 : 62}px "Noto Sans", sans-serif`;
      ctx.fillText(finalPriceLabel, padX, cursorY + 4);
      cursorY += 52;
    }

    // Especificações rápidas
    if (showSpecs) {
      const specs = getSpecsList();
      if (specs.length > 0 && cursorY < footerTop - 36) {
        let sx = padX;
        ctx.font = '700 22px "Noto Sans", sans-serif';
        specs.forEach((sp) => {
          const pw = ctx.measureText(sp).width + 32;
          if (sx + pw > width - padX) return;
          ctx.fillStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.12)';
          ctx.beginPath();
          ctx.roundRect(sx, cursorY - 26, pw, 42, 12);
          ctx.fill();
          ctx.fillStyle = isLight ? '#334155' : '#f1f5f9';
          ctx.textAlign = 'left';
          ctx.fillText(sp, sx + 16, cursorY + 3);
          sx += pw + 12;
        });
      }
    }
    ctx.restore();

    // 6. Rodapé com linha divisória, endereço curto da vitrine, WhatsApp opcional e QR Code (9:16)
    ctx.save();
    ctx.globalAlpha = footerEase;
    ctx.translate(0, (1 - footerEase) * 20);

    ctx.strokeStyle = dividerColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, footerTop);
    ctx.lineTo(width - padX, footerTop);
    ctx.stroke();

    const qrBoxSize = showQr && assets.qr ? 136 : 0;
    const footerCenterY = footerTop + footerH / 2;

    if (showQr && assets.qr) {
      const qrX = width - padX - qrBoxSize;
      const qrY = footerTop + (footerH - qrBoxSize) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(qrX, qrY, qrBoxSize, qrBoxSize, 20);
      ctx.fill();
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.drawImage(assets.qr, qrX + 10, qrY + 10, qrBoxSize - 20, qrBoxSize - 20);
    }

    ctx.textAlign = 'left';
    let fy = showContact && formattedWhatsapp ? footerCenterY - 12 : footerCenterY - 4;

    if (showContact && formattedWhatsapp) {
      ctx.fillStyle = textPrimary;
      ctx.font = '800 32px "Noto Sans", sans-serif';
      ctx.fillText(`WhatsApp: ${formattedWhatsapp}`, padX, fy);
      fy += 42;
    } else if (showQr) {
      ctx.fillStyle = textPrimary;
      ctx.font = '800 28px "Noto Sans", sans-serif';
      ctx.fillText('Aponte a câmera e veja a vitrine', padX, fy);
      fy += 40;
    }

    ctx.fillStyle = accentColor === '#ffffff' ? '#ffffff' : '#0f46ea';
    if (!isLight && !isSegment) ctx.fillStyle = '#60a5fa';
    ctx.font = '700 28px "Noto Sans", sans-serif';
    ctx.fillText(shortStoreUrl, padX, fy + (showContact || showQr ? 2 : 12));

    ctx.restore();
  };

  const renderCanvasToBlob = async (): Promise<Blob> => {
    const canvas = hiddenCanvasRef.current;
    if (!canvas) throw new Error('Canvas indisponível');
    canvas.width = spec.width;
    canvas.height = spec.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexto 2D indisponível');

    const [photo, logo, qr] = await Promise.all([
      loadImage(currentImage),
      loadImage(BRAND_LOGO_SRC),
      spec.showQr ? loadImage(qrDataUrl) : Promise.resolve(null),
    ]);

    drawArtwork(ctx, { photo, logo, qr }, 1);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Falha ao exportar imagem PNG.'));
        },
        'image/png',
        0.95
      );
    });
  };

  const getFileName = (ext: string) =>
    `3facil-${format}-${(item.title || 'anuncio').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.${ext}`;

  const triggerDownload = (blobOrUrl: Blob | string, filename: string) => {
    const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (typeof blobOrUrl !== 'string') {
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  };

  const handleDownloadImage = async () => {
    setIsGenerating(true);
    try {
      const blob = await renderCanvasToBlob();
      triggerDownload(blob, getFileName('png'));
      showNotice('Imagem baixada! Agora é só publicar no Instagram ou Status do WhatsApp.');
    } catch (err: any) {
      showNotice(`Erro ao gerar imagem: ${err.message || 'tente novamente.'}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleNativeShare = async () => {
    setIsSharing(true);
    try {
      const blob = await renderCanvasToBlob();
      const file = new File([blob], getFileName('png'), { type: 'image/png' });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: item.title,
          text: captionText,
        });
        showNotice('Pronto! Escolha WhatsApp Status ou Instagram Stories para concluir.');
      } else {
        triggerDownload(blob, getFileName('png'));
        showNotice('Seu navegador não compartilha imagem direto. Baixamos o PNG — é só postar no app!');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        showNotice('Não foi possível abrir o compartilhamento. Use "Baixar imagem".');
      }
    } finally {
      setIsSharing(false);
    }
  };

  // Fase 2: vídeo curto animado (6s, zoom suave + entrada de preço) via Canvas + MediaRecorder
  const handleGenerateVideo = async () => {
    if (!supportsVideo) {
      showNotice('Seu navegador não suporta gravação de vídeo direto na página.');
      return;
    }

    setVideoProgress(0);
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
      setVideoFile(null);
    }

    try {
      const canvas = hiddenCanvasRef.current;
      if (!canvas) throw new Error('Canvas indisponível');
      canvas.width = spec.width;
      canvas.height = spec.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Contexto 2D indisponível');

      const [photo, logo, qr] = await Promise.all([
        loadImage(currentImage),
        loadImage(BRAND_LOGO_SRC),
        spec.showQr ? loadImage(qrDataUrl) : Promise.resolve(null),
      ]);

      const preferredTypes = [
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const stream = canvas.captureStream(30);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 })
        : new MediaRecorder(stream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' }));
        };
      });

      const durationMs = 6000;
      const start = performance.now();
      recorder.start();

      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          const progress = Math.min(1, (now - start) / durationMs);
          drawArtwork(ctx, { photo, logo, qr }, progress);
          setVideoProgress(Math.round(progress * 100));
          if (progress < 1) {
            requestAnimationFrame(tick);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(tick);
      });

      recorder.stop();
      const blob = await done;
      stream.getTracks().forEach((t) => t.stop());

      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([blob], getFileName(ext), { type: blob.type || 'video/webm' });
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      setVideoFile(file);
      showNotice('Vídeo de 6 segundos pronto! Toque em Compartilhar ou Baixar vídeo.');
    } catch (err: any) {
      showNotice(`Não foi possível gerar o vídeo: ${err.message || 'use a imagem PNG.'}`);
    } finally {
      setVideoProgress(null);
    }
  };

  const handleShareVideo = async () => {
    if (!videoFile || !videoUrl) return;
    try {
      if (navigator.share && navigator.canShare?.({ files: [videoFile] })) {
        await navigator.share({
          files: [videoFile],
          title: item.title,
          text: captionText,
        });
      } else {
        triggerDownload(videoUrl, videoFile.name);
        showNotice('Vídeo baixado! Agora é só subir nos Reels ou Status do WhatsApp.');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        triggerDownload(videoUrl, videoFile.name);
      }
    }
  };

  const handleOpenInstagram = () => {
    handleCopyCaption();
    window.open('https://www.instagram.com/', '_blank');
  };

  const handleShareWhatsAppText = () => {
    const waText = encodeURIComponent(captionText);
    window.open(`https://api.whatsapp.com/send?text=${waText}`, '_blank');
  };

  const previewSizeClass =
    format === 'stories'
      ? 'w-[248px] sm:w-[270px] aspect-[9/16]'
      : format === 'feed4x5'
      ? 'w-[280px] sm:w-[320px] aspect-[4/5]'
      : 'w-[280px] sm:w-[320px] aspect-square';

  const previewIsLight = themeStyle === 'light';
  const previewIsSegment = themeStyle === 'segment';

  const previewBgStyle = previewIsLight
    ? `linear-gradient(160deg, #f0f6ff 0%, #ffffff 55%, ${seg.lightTint} 100%)`
    : previewIsSegment
    ? `linear-gradient(160deg, ${seg.primary} 0%, ${seg.darkBg} 100%)`
    : 'linear-gradient(180deg, #0f172a 0%, #020617 100%)';

  const cardSurface = isDark
    ? 'bg-slate-950/80 border-slate-800 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-black/70 backdrop-blur-sm overflow-y-auto">
      <canvas ref={hiddenCanvasRef} className="hidden" />

      <div
        className={`w-full max-w-5xl rounded-3xl border shadow-2xl overflow-hidden my-auto ${
          isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Cabeçalho */}
        <div
          className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 flex items-center justify-center text-white shadow-md shrink-0">
              <Instagram className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className={`text-base sm:text-lg font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Posts, Stories & Status
              </h3>
              <p className={`text-xs truncate sm:whitespace-normal ${mutedText}`}>
                Escolha o formato, compartilhe direto no celular ou baixe em alta resolução.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className={`p-2 rounded-xl transition shrink-0 ${
              isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-200 text-slate-700'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 max-h-[84vh] overflow-y-auto">
          {/* COLUNA 1: CONTROLES, PREVIEW E AÇÕES DE IMAGEM/VÍDEO */}
          <div className="lg:col-span-7 space-y-4">
            <div className={`p-3.5 rounded-2xl border space-y-3 ${cardSurface}`}>
              {/* Formatos */}
              <div className="space-y-1.5">
                <span className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                  Formato
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'feed4x5' as PostFormat, label: 'Feed 4:5', sub: '1080×1350', Icon: RectangleVertical },
                    { id: 'stories' as PostFormat, label: 'Stories / Status', sub: '9:16 + QR', Icon: Smartphone },
                    { id: 'square' as PostFormat, label: 'Quadrado 1:1', sub: '1080×1080', Icon: Square },
                  ]).map(({ id, label, sub, Icon }) => {
                    const active = format === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setFormat(id)}
                        className={`flex flex-col items-center justify-center px-2 py-2 rounded-xl border text-center transition ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : isDark
                            ? 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                            : 'bg-white text-slate-800 border-slate-300 hover:border-blue-400'
                        }`}
                      >
                        <Icon className="h-4 w-4 mb-0.5" />
                        <span className="text-[11px] font-bold leading-tight">{label}</span>
                        <span className={`text-[10px] ${active ? 'text-blue-100' : mutedText}`}>{sub}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tema visual */}
              <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <span className={`text-xs font-semibold ${mutedText}`}>Fundo:</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setThemeStyle('light')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                      themeStyle === 'light'
                        ? 'bg-white text-slate-900 border-blue-600 ring-2 ring-blue-500/30'
                        : isDark
                        ? 'bg-slate-900 text-slate-300 border-slate-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Claro da Marca
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeStyle('dark')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                      themeStyle === 'dark'
                        ? 'bg-slate-950 text-white border-slate-500 ring-2 ring-slate-500/40'
                        : isDark
                        ? 'bg-slate-900 text-slate-300 border-slate-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Escuro
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeStyle('segment')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border text-white transition ${
                      themeStyle === 'segment' ? 'ring-2 ring-offset-1 ring-blue-400 border-transparent' : 'opacity-85'
                    }`}
                    style={{ backgroundColor: seg.primary }}
                  >
                    {seg.label}
                  </button>
                </div>
              </div>

              {/* Selo */}
              <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <span className={`text-xs font-semibold ${mutedText}`}>Selo:</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {BADGE_OPTIONS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setCustomBadge(b)}
                      className={`text-[10px] px-2.5 py-1 rounded-lg font-bold transition ${
                        customBadge === b
                          ? 'text-white shadow-sm'
                          : isDark
                          ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                      }`}
                      style={customBadge === b ? { backgroundColor: seg.primary } : undefined}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              {/* Interruptores (incluindo WhatsApp opcional) */}
              <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t text-xs ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium">
                  <input
                    type="checkbox"
                    checked={showContact}
                    onChange={(e) => setShowContact(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  <span>Mostrar WhatsApp na arte</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium">
                  <input
                    type="checkbox"
                    checked={showPrice}
                    onChange={(e) => setShowPrice(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  <span>Preço</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium">
                  <input
                    type="checkbox"
                    checked={showSpecs}
                    onChange={(e) => setShowSpecs(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  <span>Detalhes</span>
                </label>
              </div>

              {/* Alternar fotos */}
              {images.length > 1 && (
                <div className={`pt-2 border-t flex items-center gap-2 overflow-x-auto pb-0.5 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                  <span className={`text-xs font-semibold whitespace-nowrap ${mutedText}`}>Foto:</span>
                  {images.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImageIndex(idx)}
                      className={`w-10 h-10 rounded-lg overflow-hidden shrink-0 border-2 transition ${
                        selectedImageIndex === idx ? 'border-blue-600 scale-105' : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* PREVIEW EM TEMPO REAL */}
            <div
              className={`flex justify-center p-3 rounded-2xl border ${
                isDark ? 'bg-black/40 border-slate-800' : 'bg-slate-200/70 border-slate-300'
              }`}
            >
              <div
                className={`relative rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between transition-all duration-200 ${previewSizeClass} ${
                  format === 'stories' ? 'px-3.5 py-6' : 'p-3.5'
                }`}
                style={{
                  background: previewBgStyle,
                  color: previewIsLight ? '#0f172a' : '#ffffff',
                }}
              >
                {/* Faixa superior */}
                <div
                  className="absolute top-0 left-0 right-0 h-1"
                  style={{
                    background: `linear-gradient(90deg, #0f46ea 0%, ${previewIsSegment ? '#ffffff' : seg.primary} 100%)`,
                  }}
                />

                {/* Topo */}
                <div className="flex items-center justify-between gap-2 z-10">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={BRAND_LOGO_SRC}
                      alt="3facil"
                      className="w-6 h-6 rounded-md object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-extrabold text-[11px] truncate leading-tight">{store.name}</div>
                      <div className={`text-[9px] truncate ${previewIsLight ? 'text-slate-600' : 'text-white/75'}`}>
                        {seg.label}{cityStateLabel ? ` • ${cityStateLabel}` : ''}
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-[8px] font-extrabold px-2 py-0.5 rounded-full text-white shrink-0"
                    style={{
                      backgroundColor: previewIsSegment ? 'rgba(255,255,255,0.22)' : seg.badgeBg,
                    }}
                  >
                    {customBadge}
                  </span>
                </div>

                {/* Foto */}
                <div
                  className={`relative my-2 flex-1 min-h-0 rounded-xl overflow-hidden border flex items-center justify-center ${
                    previewIsLight ? 'border-slate-200 bg-slate-100' : 'border-white/15 bg-slate-800/70'
                  }`}
                >
                  {currentImage ? (
                    <img
                      src={currentImage}
                      alt={item.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-400">
                      <SegmentIcon type={segmentType} className="h-8 w-8" />
                      <span className="text-[10px] font-semibold">{seg.label}</span>
                    </div>
                  )}
                  {showPrice && hasPromo && discountPct > 0 && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-black shadow">
                      -{discountPct}% OFF
                    </span>
                  )}
                </div>

                {/* Info inferior */}
                <div className="space-y-1 z-10">
                  <div
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[8px] font-extrabold"
                    style={{
                      backgroundColor: previewIsLight ? seg.lightTint : 'rgba(255,255,255,0.16)',
                      color: previewIsSegment ? '#ffffff' : seg.primary,
                    }}
                  >
                    <SegmentIcon type={segmentType} className="h-2.5 w-2.5" />
                    <span>{seg.label.toUpperCase()}</span>
                  </div>

                  <div className="font-extrabold text-[11px] leading-tight line-clamp-2">
                    {item.title}
                  </div>

                  {showPrice && (
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      {hasPromo && (
                        <span className={`text-[9px] line-through ${previewIsLight ? 'text-slate-500' : 'text-white/70'}`}>
                          {originalPriceLabel}
                        </span>
                      )}
                      <span
                        className="font-black text-sm leading-tight"
                        style={{
                          color: previewIsSegment ? '#fef08a' : previewIsLight ? '#047857' : '#34d399',
                        }}
                      >
                        {finalPriceLabel}
                      </span>
                    </div>
                  )}

                  {showSpecs && getSpecsList().length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {getSpecsList().slice(0, 3).map((sp, i) => (
                        <span
                          key={i}
                          className={`text-[8px] px-1.5 py-0.5 rounded font-semibold ${
                            previewIsLight ? 'bg-slate-200/80 text-slate-700' : 'bg-white/15 text-slate-100'
                          }`}
                        >
                          {sp}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Rodapé com QR no 9:16 */}
                  <div
                    className={`mt-1.5 pt-1.5 border-t flex items-center justify-between gap-2 ${
                      previewIsLight ? 'border-slate-200' : 'border-white/20'
                    }`}
                  >
                    <div className="min-w-0 leading-tight">
                      {showContact && formattedWhatsapp ? (
                        <div className="text-[9px] font-bold truncate">
                          WhatsApp: {formattedWhatsapp}
                        </div>
                      ) : spec.showQr ? (
                        <div className="text-[8px] font-bold truncate">
                          Aponte a câmera e veja a vitrine
                        </div>
                      ) : null}
                      <div
                        className="text-[9px] font-extrabold truncate"
                        style={{
                          color: previewIsSegment ? '#ffffff' : previewIsLight ? '#0f46ea' : '#60a5fa',
                        }}
                      >
                        {shortStoreUrl}
                      </div>
                    </div>

                    {spec.showQr && qrDataUrl && (
                      <div className="w-10 h-10 rounded-lg bg-white p-0.5 shrink-0 shadow border border-slate-200">
                        <img src={qrDataUrl} alt="QR Code da vitrine" className="w-full h-full object-contain" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Aviso de feedback */}
            {feedbackMsg && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                  isDark
                    ? 'bg-emerald-950/50 border-emerald-800 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {feedbackMsg}
              </div>
            )}

            {/* Botões principais: Compartilhar + Baixar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleNativeShare}
                disabled={isSharing || isGenerating}
                className="py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-50"
              >
                <Share2 className="h-4 w-4" />
                <span>{isSharing ? 'Preparando...' : 'Compartilhar'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadImage}
                disabled={isGenerating || isSharing}
                className={`py-3 px-4 rounded-2xl font-bold text-sm border flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-50 ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    : 'bg-white hover:bg-slate-100 text-slate-900 border-slate-300 shadow-sm'
                }`}
              >
                <Download className="h-4 w-4" />
                <span>{isGenerating ? 'Gerando PNG...' : 'Baixar imagem'}</span>
              </button>
            </div>
            <p className={`text-[11px] text-center ${mutedText}`}>
              No celular, toque em <strong>Compartilhar</strong> e escolha <strong>Status do WhatsApp</strong> ou <strong>Stories do Instagram</strong>.
            </p>

            {/* Fase 2: Vídeo curto animado (6s) opcional, sem biblioteca pesada */}
            {supportsVideo && (
              <div className={`p-3 rounded-2xl border space-y-2 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Film className="h-4 w-4 text-purple-500" />
                    <span>Vídeo animado para Reels & Status (6s)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateVideo}
                    disabled={videoProgress !== null}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-60"
                  >
                    {videoProgress !== null ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{videoProgress}%</span>
                      </>
                    ) : (
                      <span>{videoUrl ? 'Gerar novamente' : 'Gerar vídeo'}</span>
                    )}
                  </button>
                </div>

                {videoUrl && videoFile && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleShareVideo}
                      className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Compartilhar vídeo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDownload(videoUrl, videoFile.name)}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                        isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-800'
                      }`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar vídeo</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* COLUNA 2: LEGENDA PRONTA & ATALHOS */}
          <div className="lg:col-span-5 space-y-3 flex flex-col">
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
                Legenda pronta
              </span>
              <span className={`text-[11px] ${mutedText}`}>Editável</span>
            </div>

            <div className="relative">
              <textarea
                value={captionText}
                onChange={(e) => setCaptionText(e.target.value)}
                rows={13}
                className={`w-full p-3.5 pt-12 rounded-2xl border text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 font-sans resize-none ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 text-slate-200'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
                placeholder="Sua legenda pronta aparecerá aqui..."
              />

              <button
                type="button"
                onClick={handleCopyCaption}
                className={`absolute top-2.5 right-2.5 flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-sm ${
                  copiedCaption ? 'bg-emerald-600 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                {copiedCaption ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar legenda</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleOpenInstagram}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 transition ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-sm'
                }`}
              >
                <Instagram className="h-4 w-4 text-rose-500" />
                <span>Abrir Instagram</span>
                <ExternalLink className="h-3 w-3 opacity-60" />
              </button>

              <button
                type="button"
                onClick={handleShareWhatsAppText}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition shadow-sm"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Texto no WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
