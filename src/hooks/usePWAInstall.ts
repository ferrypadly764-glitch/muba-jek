import {useCallback, useEffect, useState} from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

// Module-level store so `beforeinstallprompt` is preserved across Customer/Driver role switches
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalInstalledFlag = false;
const promptListeners = new Set<() => void>();

function notifyPromptListeners(): void {
  for (const listener of promptListeners) {
    listener();
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & {standalone?: boolean};
  const standaloneQuery = window.matchMedia?.(
    '(display-mode: standalone)',
  )?.matches;
  return (
    Boolean(standaloneQuery) ||
    nav.standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isAppleMobile = /iphone|ipad|ipod/i.test(ua);
  const isIPadOSDesktopUA =
    window.navigator.platform === 'MacIntel' &&
    window.navigator.maxTouchPoints > 1;
  return isAppleMobile || isIPadOSDesktopUA;
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

let listenersAttached = false;

function ensureGlobalPwaListeners(): void {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  if (detectStandalone()) {
    globalInstalledFlag = true;
  }

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    globalDeferredPrompt = event as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    globalInstalledFlag = true;
    globalDeferredPrompt = null;
    notifyPromptListeners();
  });
}

export function usePWAInstall(onInstalledCallback?: (channel: string) => void) {
  ensureGlobalPwaListeners();

  const [, setVersion] = useState(0);
  const [isIOS] = useState<boolean>(() => detectIOS());
  const [isInIframe] = useState<boolean>(() => detectInIframe());

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    promptListeners.add(bump);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = () => {
      if (detectStandalone()) {
        globalInstalledFlag = true;
        globalDeferredPrompt = null;
        bump();
      }
    };
    mq?.addEventListener?.('change', onDisplayChange);

    const onInstalled = () => {
      onInstalledCallback?.('android_appinstalled');
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      promptListeners.delete(bump);
      mq?.removeEventListener?.('change', onDisplayChange);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [onInstalledCallback]);

  const isStandalone = detectStandalone();
  const isInstalled = globalInstalledFlag || isStandalone;
  const canPromptNative = Boolean(globalDeferredPrompt) && !isInstalled;

  const promptInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    const promptEvent = globalDeferredPrompt;
    if (!promptEvent) {
      return 'unavailable';
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      globalDeferredPrompt = null;
      if (choice.outcome === 'accepted') {
        globalInstalledFlag = true;
        notifyPromptListeners();
        return 'accepted';
      }
      notifyPromptListeners();
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, []);

  return {
    isInstalled,
    isStandalone,
    canPromptNative,
    isIOS,
    isInIframe,
    promptInstall,
  };
}
