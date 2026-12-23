import net from 'net';
import { Request } from 'express';

const DEFAULT_TRUSTED_CIDRS = ['127.0.0.0/8', '::1/128', '172.16.0.0/12'];

export interface ParsedCidr {
  raw: string;
  address: string;
  prefix: number;
  family: 'ipv4' | 'ipv6';
}

/**
 * Normaliza endereços IP (remove colchetes, escopo IPv6 e prefixo ::ffff: de IPv4 mapeado).
 */
export function normalizeIp(raw: string): string {
  let value = (raw || '').trim();
  if (!value) return '';

  // Remove colchetes de IPv6 [::1]
  if (value.startsWith('[') && value.endsWith(']')) {
    value = value.slice(1, -1);
  }

  // Remove eventual sufixo de zona (%eth0)
  const zoneIdx = value.indexOf('%');
  if (zoneIdx !== -1) {
    value = value.slice(0, zoneIdx);
  }

  // Converte IPv4 mapeado em IPv6 (ex.: ::ffff:127.0.0.1 -> 127.0.0.1)
  if (value.toLowerCase().startsWith('::ffff:')) {
    const v4Candidate = value.slice(7);
    if (net.isIPv4(v4Candidate)) {
      return v4Candidate;
    }
  }

  return value;
}

export function isValidIp(value: string): boolean {
  return net.isIP(value) !== 0;
}

function parseCidrEntry(entry: string): ParsedCidr | null {
  const trimmed = entry.trim();
  if (!trimmed) return null;

  const slashIdx = trimmed.indexOf('/');
  if (slashIdx === -1) {
    const ip = normalizeIp(trimmed);
    const kind = net.isIP(ip);
    if (kind === 4) return { raw: `${ip}/32`, address: ip, prefix: 32, family: 'ipv4' };
    if (kind === 6) return { raw: `${ip}/128`, address: ip, prefix: 128, family: 'ipv6' };
    return null;
  }

  const addrPart = normalizeIp(trimmed.slice(0, slashIdx));
  const prefixRaw = trimmed.slice(slashIdx + 1).trim();
  if (!/^\d+$/.test(prefixRaw)) return null;

  const prefix = Number(prefixRaw);
  const kind = net.isIP(addrPart);
  if (kind === 4 && prefix >= 0 && prefix <= 32) {
    return { raw: `${addrPart}/${prefix}`, address: addrPart, prefix, family: 'ipv4' };
  }
  if (kind === 6 && prefix >= 0 && prefix <= 128) {
    return { raw: `${addrPart}/${prefix}`, address: addrPart, prefix, family: 'ipv6' };
  }
  return null;
}

export function getTrustedProxyCidrs(): string[] {
  const extraRaw = process.env.TRUSTED_PROXY_CIDRS || '';
  const extra = extraRaw
    .split(',')
    .map((s) => parseCidrEntry(s)?.raw || '')
    .filter(Boolean);

  return Array.from(new Set([...DEFAULT_TRUSTED_CIDRS, ...extra]));
}

/**
 * Lista compatível com Express `app.set('trust proxy', ...)`.
 */
export function getTrustedProxyList(): string[] {
  return ['loopback', '172.16.0.0/12', ...getTrustedProxyCidrs().filter((c) => !DEFAULT_TRUSTED_CIDRS.includes(c))];
}

function buildBlockList(): net.BlockList {
  const blockList = new net.BlockList();
  for (const cidr of getTrustedProxyCidrs()) {
    const parsed = parseCidrEntry(cidr);
    if (!parsed) continue;
    blockList.addSubnet(parsed.address, parsed.prefix, parsed.family);
  }
  return blockList;
}

export function isTrustedProxy(remoteAddress: string | undefined): boolean {
  const normalized = normalizeIp(remoteAddress || '');
  if (!normalized) return false;

  const kind = net.isIP(normalized);
  if (kind === 0) return false;

  const blockList = buildBlockList();
  return blockList.check(normalized, kind === 4 ? 'ipv4' : 'ipv6');
}

function readHeaderValue(req: Request, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  if (Array.isArray(raw)) {
    return String(raw[0] || '').trim();
  }
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * Resolve o IP real do cliente com segurança contra spoofing:
 * - Aceita CF-Connecting-IP SOMENTE quando `req.socket.remoteAddress` vem de proxy confiável
 *   (loopback, 172.16.0.0/12 da rede Docker ou TRUSTED_PROXY_CIDRS).
 * - Nunca confia em CF-Connecting-IP ou X-Forwarded-For vindos de fora dessas faixas.
 * - Caso contrário, usa diretamente o endereço do socket.
 */
export function getClientIp(req: Request): string {
  const socketIp = normalizeIp(req.socket?.remoteAddress || '');

  if (!isTrustedProxy(socketIp)) {
    return isValidIp(socketIp) ? socketIp : '0.0.0.0';
  }

  const cfConnectingIp = normalizeIp(readHeaderValue(req, 'cf-connecting-ip'));
  if (cfConnectingIp && isValidIp(cfConnectingIp)) {
    return cfConnectingIp;
  }

  return isValidIp(socketIp) ? socketIp : '0.0.0.0';
}

export interface ClientIpDiagnostics {
  resolvedIp: string;
  socketRemoteAddress: string;
  trustedProxy: boolean;
  trustedProxyCidrs: string[];
  headers: {
    'cf-connecting-ip': string | null;
    'x-forwarded-for': string | null;
  };
  note: string;
}

export function getClientIpDiagnostics(req: Request): ClientIpDiagnostics {
  const socketIp = normalizeIp(req.socket?.remoteAddress || '');
  const trusted = isTrustedProxy(socketIp);
  const cfHeader = readHeaderValue(req, 'cf-connecting-ip');
  const xffHeader = readHeaderValue(req, 'x-forwarded-for');
  const resolvedIp = getClientIp(req);

  let note = 'IP resolvido diretamente a partir da conexão.';
  if (!trusted && (cfHeader || xffHeader)) {
    note = 'Conexão fora das faixas de proxy confiável: cabeçalhos CF-Connecting-IP e X-Forwarded-For foram ignorados.';
  } else if (trusted && cfHeader && isValidIp(normalizeIp(cfHeader))) {
    note = 'Proxy confiável confirmado: IP resolvido via CF-Connecting-IP.';
  } else if (trusted && cfHeader) {
    note = 'Proxy confiável, mas CF-Connecting-IP inválido: usando endereço do socket.';
  } else if (trusted && xffHeader) {
    note = 'Proxy confiável, mas CF-Connecting-IP ausente: X-Forwarded-For ignorado e usando endereço do socket.';
  }

  return {
    resolvedIp,
    socketRemoteAddress: socketIp || 'unknown',
    trustedProxy: trusted,
    trustedProxyCidrs: getTrustedProxyCidrs(),
    headers: {
      'cf-connecting-ip': cfHeader || null,
      'x-forwarded-for': xffHeader || null,
    },
    note,
  };
}
