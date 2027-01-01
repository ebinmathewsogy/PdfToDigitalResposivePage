import type { DeviceFormatId } from '@/src/types/document';

export interface DetectedDevice {
  formatId: DeviceFormatId;
  label: string;
}

const LABELS: Record<DeviceFormatId, string> = {
  phone: 'Phone',
  tablet: 'Tablet',
  laptop: 'Laptop',
  mac: 'Mac',
};

/**
 * Automatically detects whether the user is visiting from a Phone, Tablet, Mac, or Laptop.
 * Handles iPadOS reporting as Macintosh with touch points and falls back cleanly to viewport width.
 */
export function detectUserDevice(): DetectedDevice {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { formatId: 'laptop', label: LABELS.laptop };
  }

  const ua = navigator.userAgent || '';
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  const width = window.innerWidth || window.screen?.width || 1280;
  const minSide = Math.min(window.screen?.width || width, window.screen?.height || window.innerHeight || 720);

  // iPadOS 13+ reports Macintosh in UA but has multi-touch > 1
  const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isAndroidTablet = /Android/i.test(ua) && !/Mobile/i.test(ua);
  const isTabletUa = isIPad || isAndroidTablet || /Tablet|PlayBook|Silk/i.test(ua);

  const isPhoneUa =
    /iPhone|iPod|Windows Phone|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
    (/Android/i.test(ua) && /Mobile/i.test(ua));

  const isMac = /Mac/i.test(platform) || (/Macintosh|Mac OS X/i.test(ua) && !isIPad && !/iPhone|iPod/i.test(ua));

  if (isPhoneUa || (width < 640 && !isTabletUa)) {
    return { formatId: 'phone', label: LABELS.phone };
  }

  if (isTabletUa || (maxTouchPoints > 1 && width >= 640 && width <= 1024 && minSide >= 600)) {
    return { formatId: 'tablet', label: LABELS.tablet };
  }

  if (isMac) {
    return { formatId: 'mac', label: LABELS.mac };
  }

  return { formatId: 'laptop', label: LABELS.laptop };
}
