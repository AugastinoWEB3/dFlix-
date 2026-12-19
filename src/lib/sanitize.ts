import DOMPurify from 'dompurify';
import type { SubtitleTrack } from '../types';

const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Validates and normalizes media/navigation URLs.
 * Allows safe root-relative (/assets/..., /src/assets/...), relative (./assets/..., ./src/assets/...), and http(s) URLs.
 * Blocks javascript:, vbscript:, and untrusted data: schemes.
 */
export function safeUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 1000);
  }
  if ((trimmed.startsWith('./assets/') || trimmed.startsWith('./src/assets/')) && !trimmed.includes('..')) {
    return trimmed.slice(0, 1000);
  }
  try {
    const parsed = new URL(trimmed);
    if (ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) {
      return parsed.toString().slice(0, 1000);
    }
    return '';
  } catch {
    return '';
  }
}

const DEFAULT_MAX_AVATAR_DATA_URI_LENGTH = 350000;

function detectRasterMimeFromBase64(b64: string): string | null {
  if (b64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (b64.startsWith('/9j/')) return 'image/jpeg';
  if (b64.startsWith('R0lGOD')) return 'image/gif';
  if (b64.startsWith('UklGR')) return 'image/webp';
  return null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Validates profile avatar URLs, allowing safe raster image data URIs and http(s)/relative assets.
 * Never truncates a base64 data URI mid-stream (which would corrupt the image).
 * Explicitly blocks SVG, HTML, javascript:, vbscript:, and non-image data URIs.
 */
export function safeAvatarUrl(
  raw: string | undefined | null,
  maxDataUriLength = DEFAULT_MAX_AVATAR_DATA_URI_LENGTH
): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const dataUriMatch = trimmed.match(/^data:image\/(png|jpeg|jpg|webp|gif|avif|bmp|x-icon);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (dataUriMatch) {
    const mime = dataUriMatch[1].toLowerCase() === 'jpg' ? 'jpeg' : dataUriMatch[1].toLowerCase();
    const cleanedB64 = dataUriMatch[2].replace(/\s+/g, '');
    const normalized = `data:image/${mime};base64,${cleanedB64}`;
    return normalized.length <= maxDataUriLength ? normalized : '';
  }
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length >= 24 && compact.length <= maxDataUriLength && /^[A-Za-z0-9+/=]+$/.test(compact)) {
    const detectedMime = detectRasterMimeFromBase64(compact);
    if (detectedMime) {
      const normalized = `data:${detectedMime};base64,${compact}`;
      return normalized.length <= maxDataUriLength ? normalized : '';
    }
  }
  if (trimmed.startsWith('./') && !trimmed.includes('..') && !/^data:|^javascript:|^vbscript:/i.test(trimmed)) {
    return trimmed.slice(0, 1000);
  }
  return safeUrl(trimmed);
}

/**
 * Normalizes avatar values returned by the official Delta SDK (`listAvatarNickname` / `getDAppAcctInfo`),
 * supporting strings (URL, data URI, raw raster base64) and binary byte arrays (`Uint8Array` / `number[]`).
 */
export function normalizeDeltaAvatar(
  raw: unknown,
  maxDataUriLength = DEFAULT_MAX_AVATAR_DATA_URI_LENGTH
): string {
  if (typeof raw === 'string') {
    return safeAvatarUrl(raw, maxDataUriLength);
  }
  if (raw instanceof Uint8Array && raw.length > 0 && raw.length <= 262144) {
    try {
      const b64 = bytesToBase64(raw);
      return safeAvatarUrl(b64, maxDataUriLength);
    } catch {
      return '';
    }
  }
  if (Array.isArray(raw) && raw.length > 0 && raw.length <= 262144 && typeof raw[0] === 'number') {
    try {
      const bytes = Uint8Array.from(raw as number[]);
      const b64 = bytesToBase64(bytes);
      return safeAvatarUrl(b64, maxDataUriLength);
    } catch {
      return '';
    }
  }
  return '';
}

export function sanitizeHtml(dirty: string): string {
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [
      'h1', 'h2', 'h3', 'h4', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
      'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'figure', 'figcaption',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'div', 'span',
    ],
    ALLOWED_ATTR: [
      'href', 'target', 'rel', 'src', 'alt', 'title', 'width', 'style', 'class',
    ],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|\.?\/assets\/|\.?\/src\/assets\/)|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'style'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
  }).slice(0, 100000);
}

export function clampString(val: string, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export function toSlug(val: string): string {
  const cleaned = (val ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
  return cleaned || 'item';
}

export function isValidFirestoreId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function parseSubtitleTracks(raw: string[]): SubtitleTrack[] {
  return (raw || [])
    .map((entry) => {
      const parts = entry.split('::');
      if (parts.length >= 3) {
        return {
          lang: parts[0].trim() || 'en',
          label: parts[1].trim() || 'English',
          url: safeUrl(parts.slice(2).join('::')),
        };
      }
      const label = entry.trim();
      return label ? { lang: label.toLowerCase().slice(0, 5), label, url: '' } : null;
    })
    .filter((t): t is SubtitleTrack => t !== null);
}

export function formatSubtitleEntry(track: SubtitleTrack): string {
  return `${track.lang.trim().slice(0, 12)}::${track.label.trim().slice(0, 60)}::${safeUrl(track.url)}`.slice(0, 1180);
}

export function parseGalleryImages(raw: string[]): { url: string; caption: string }[] {
  return (raw || [])
    .map((entry) => {
      const idx = entry.indexOf('::');
      if (idx === -1) {
        const url = safeUrl(entry);
        return url ? { url, caption: '' } : null;
      }
      const url = safeUrl(entry.slice(0, idx));
      const caption = entry.slice(idx + 2).trim();
      return url ? { url, caption } : null;
    })
    .filter((item): item is { url: string; caption: string } => item !== null);
}

export function parseDurationToSeconds(label: string): number {
  const clean = (label || '').trim().toLowerCase();
  if (!clean) return 0;
  let total = 0;
  const hMatch = clean.match(/(\d+)\s*h/);
  const mMatch = clean.match(/(\d+)\s*m/);
  const sMatch = clean.match(/(\d+)\s*s/);
  if (hMatch || mMatch || sMatch) {
    if (hMatch) total += parseInt(hMatch[1], 10) * 3600;
    if (mMatch) total += parseInt(mMatch[1], 10) * 60;
    if (sMatch) total += parseInt(sMatch[1], 10);
    return Math.min(86400, total);
  }
  const colonParts = clean.split(':').map((n) => parseInt(n, 10));
  if (colonParts.every((n) => !Number.isNaN(n))) {
    if (colonParts.length === 3) {
      return Math.min(86400, colonParts[0] * 3600 + colonParts[1] * 60 + colonParts[2]);
    }
    if (colonParts.length === 2) {
      return Math.min(86400, colonParts[0] * 60 + colonParts[1]);
    }
  }
  const mins = parseInt(clean, 10);
  if (!Number.isNaN(mins)) return Math.min(86400, mins * 60);
  return 0;
}

export function formatSecondsClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function estimateReadTime(html: string): number {
  const text = (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const words = text ? text.split(' ').length : 0;
  return Math.max(1, Math.min(180, Math.ceil(words / 210)));
}

export function formatCompactNumber(num: number): string {
  const n = Math.max(0, Math.round(num || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function getTodayKeys(): { dateKey: string; monthKey: string; yearKey: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return {
    dateKey: `${y}-${m}-${d}`,
    monthKey: `${y}-${m}`,
    yearKey: String(y),
  };
}

export function detectDeviceCategory(): 'desktop' | 'mobile' | 'tablet' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function getYouTubeEmbedUrl(url: string): string | null {
  const safe = safeUrl(url);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    let videoId: string | null = null;

    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com')
    ) {
      if (parsed.pathname === '/watch' || parsed.searchParams.has('v')) {
        videoId = parsed.searchParams.get('v');
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live')) {
          videoId = parts[1];
        }
      }
    }

    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return null;
    }

    const params = new URLSearchParams();
    params.set('rel', '0');
    params.set('fs', '0');
    params.set('playsinline', '1');
    const start = parsed.searchParams.get('start') || parsed.searchParams.get('t');
    if (start && /^\d+$/.test(start)) {
      params.set('start', start);
    }

    return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
  } catch {
    return null;
  }
}
