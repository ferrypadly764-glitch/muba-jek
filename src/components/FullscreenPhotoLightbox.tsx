import React, {useCallback, useEffect, useRef, useState} from 'react';
import {RotateCcw, X, ZoomIn, ZoomOut} from 'lucide-react';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';

export interface LightboxPhotoData {
  src: string;
  title: string;
  subtitle?: string;
  price?: number;
  badge?: string;
  fallbackSrc?: string;
}

interface FullscreenPhotoLightboxProps {
  photo: LightboxPhotoData | null;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

const clamp = (val: number, min: number, max: number) =>
  Math.min(max, Math.max(min, val));

const DEFAULT_FALLBACK_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" fill="none">
    <rect width="320" height="320" rx="28" fill="#0F172A"/>
    <circle cx="160" cy="160" r="88" fill="#1E293B" stroke="#14B8A6" stroke-width="5"/>
    <circle cx="160" cy="160" r="56" fill="#0F766E" fill-opacity="0.3"/>
    <path d="M124 120v44M114 120v24c0 8 5 13 10 13s10-5 10-13v-24M188 120v82M188 120c14 0 22 14 22 30 0 14-8 22-22 22" stroke="#5EEAD4" stroke-width="7" stroke-linecap="round"/>
  </svg>`,
)}`;

export const FullscreenPhotoLightbox: React.FC<FullscreenPhotoLightboxProps> = ({
  photo,
  onClose,
}) => {
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({x: 0, y: 0});
  const [isAnimating, setIsAnimating] = useState(false);
  const [swipeDismissY, setSwipeDismissY] = useState(0);
  const [isDraggingMouse, setIsDraggingMouse] = useState(false);
  const [hasImgError, setHasImgError] = useState(false);
  const resolvedPhotoSrc = useResolvedPhotoUrl(photo?.src);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Refs untuk gesture 60fps tanpa stale closure
  const scaleRef = useRef(1);
  const translateRef = useRef({x: 0, y: 0});
  const swipeYRef = useRef(0);
  scaleRef.current = scale;
  translateRef.current = translate;
  swipeYRef.current = swipeDismissY;

  // Multi-touch pinch state
  const pinchStateRef = useRef<{
    active: boolean;
    startDist: number;
    startScale: number;
    startTranslate: {x: number; y: number};
    startMidOffset: {x: number; y: number};
  }>({
    active: false,
    startDist: 0,
    startScale: 1,
    startTranslate: {x: 0, y: 0},
    startMidOffset: {x: 0, y: 0},
  });

  // Single-touch pan / swipe-down / double-tap state
  const touchPanRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTime: number;
    startTranslate: {x: number; y: number};
    moved: boolean;
    mode: 'none' | 'pan' | 'swipe-dismiss';
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    startTranslate: {x: 0, y: 0},
    moved: false,
    mode: 'none',
  });

  const lastTapRef = useRef<{time: number; x: number; y: number}>({
    time: 0,
    x: 0,
    y: 0,
  });

  const lastTouchEndedAtRef = useRef(0);

  // Mouse pan ref (desktop)
  const mousePanRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTranslate: {x: number; y: number};
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startTranslate: {x: 0, y: 0},
  });

  // History Back button integration
  const pushedHistoryIdRef = useRef<string | null>(null);

  const clampTranslate = useCallback(
    (nextX: number, nextY: number, targetScale: number) => {
      if (targetScale <= 1.01) return {x: 0, y: 0};
      const stage = stageRef.current;
      const img = imgRef.current;
      if (!stage) return {x: nextX, y: nextY};

      const stageW = stage.clientWidth;
      const stageH = stage.clientHeight;
      const baseW = img && img.clientWidth > 0 ? img.clientWidth : stageW;
      const baseH = img && img.clientHeight > 0 ? img.clientHeight : stageH;

      const scaledW = baseW * targetScale;
      const scaledH = baseH * targetScale;

      const maxX = Math.max(0, (scaledW - stageW) / 2 + 24);
      const maxY = Math.max(0, (scaledH - stageH) / 2 + 24);

      return {
        x: clamp(nextX, -maxX, maxX),
        y: clamp(nextY, -maxY, maxY),
      };
    },
    [],
  );

  // Reset state saat foto berubah / dibuka
  useEffect(() => {
    setScale(1);
    setTranslate({x: 0, y: 0});
    setIsAnimating(false);
    setSwipeDismissY(0);
    setHasImgError(false);
    pinchStateRef.current.active = false;
    touchPanRef.current.active = false;
  }, [photo]);

  // Tombol Back HP & tombol Escape keyboard
  useEffect(() => {
    if (!photo) {
      pushedHistoryIdRef.current = null;
      return;
    }

    const savedWinX = window.scrollX;
    const savedWinY = window.scrollY;
    const prevScrollRestoration =
      'scrollRestoration' in window.history
        ? window.history.scrollRestoration
        : null;

    if ('scrollRestoration' in window.history) {
      try {
        window.history.scrollRestoration = 'manual';
      } catch {
        // ignore
      }
    }

    const stateId = `muba-lightbox-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    pushedHistoryIdRef.current = stateId;

    try {
      window.history.pushState(
        {...(window.history.state || {}), mubaPhotoLightboxId: stateId},
        '',
      );
    } catch {
      pushedHistoryIdRef.current = null;
    }

    const restoreScrollIfMoved = () => {
      if (window.scrollY !== savedWinY || window.scrollX !== savedWinX) {
        window.scrollTo(savedWinX, savedWinY);
      }
    };

    const handlePopState = () => {
      if (pushedHistoryIdRef.current) {
        pushedHistoryIdRef.current = null;
        onCloseRef.current();
        window.requestAnimationFrame(restoreScrollIfMoved);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pushedHistoryIdRef.current) {
          const id = pushedHistoryIdRef.current;
          pushedHistoryIdRef.current = null;
          try {
            if (window.history.state?.mubaPhotoLightboxId === id) {
              window.history.back();
            }
          } catch {
            // ignore
          }
        }
        onCloseRef.current();
        window.requestAnimationFrame(restoreScrollIfMoved);
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
      if (prevScrollRestoration && 'scrollRestoration' in window.history) {
        try {
          window.history.scrollRestoration = prevScrollRestoration;
        } catch {
          // ignore
        }
      }
    };
  }, [photo]);

  const requestClose = useCallback(() => {
    const activeId = pushedHistoryIdRef.current;
    pushedHistoryIdRef.current = null;

    if (activeId) {
      try {
        if (window.history.state?.mubaPhotoLightboxId === activeId) {
          window.history.back();
        }
      } catch {
        // ignore sandbox history restriction
      }
    }
    onCloseRef.current();
  }, []);

  const zoomToPoint = useCallback(
    (targetScale: number, clientX: number, clientY: number, animate = true) => {
      const stage = stageRef.current;
      const clampedScale = clamp(targetScale, MIN_SCALE, MAX_SCALE);

      if (clampedScale <= 1.02) {
        setIsAnimating(animate);
        setScale(1);
        setTranslate({x: 0, y: 0});
        return;
      }

      if (!stage) {
        setIsAnimating(animate);
        setScale(clampedScale);
        setTranslate({x: 0, y: 0});
        return;
      }

      const rect = stage.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const tapOffsetX = clientX - centerX;
      const tapOffsetY = clientY - centerY;

      const curScale = scaleRef.current;
      const curT = translateRef.current;
      const ratio = clampedScale / curScale;

      const rawX = tapOffsetX - (tapOffsetX - curT.x) * ratio;
      const rawY = tapOffsetY - (tapOffsetY - curT.y) * ratio;

      setIsAnimating(animate);
      setScale(clampedScale);
      setTranslate(clampTranslate(rawX, rawY, clampedScale));
    },
    [clampTranslate],
  );

  const handleResetZoom = useCallback(() => {
    setIsAnimating(true);
    setScale(1);
    setTranslate({x: 0, y: 0});
  }, []);

  const handleZoomStep = useCallback(
    (delta: number) => {
      const stage = stageRef.current;
      const rect = stage?.getBoundingClientRect();
      const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      zoomToPoint(scaleRef.current + delta, cx, cy, true);
    },
    [zoomToPoint],
  );

  // Touch handlers (Android & iPhone)
  const getTouchDistance = (t1: React.Touch, t2: React.Touch) => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const getTouchMidOffset = (t1: React.Touch, t2: React.Touch) => {
    const stage = stageRef.current;
    const rect = stage?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    return {
      x: (t1.clientX + t2.clientX) / 2 - cx,
      y: (t1.clientY + t2.clientY) / 2 - cy,
    };
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      touchPanRef.current.active = false;
      setSwipeDismissY(0);
      setIsAnimating(false);

      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const midOffset = getTouchMidOffset(e.touches[0], e.touches[1]);

      pinchStateRef.current = {
        active: true,
        startDist: Math.max(dist, 1),
        startScale: scaleRef.current,
        startTranslate: {...translateRef.current},
        startMidOffset: midOffset,
      };
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      setIsAnimating(false);
      pinchStateRef.current.active = false;
      touchPanRef.current = {
        active: true,
        startX: t.clientX,
        startY: t.clientY,
        startTime: Date.now(),
        startTranslate: {...translateRef.current},
        moved: false,
        mode: scaleRef.current > 1.05 ? 'pan' : 'none',
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStateRef.current.active) {
      e.preventDefault();
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const midOffset = getTouchMidOffset(e.touches[0], e.touches[1]);
      const ps = pinchStateRef.current;

      const rawScale = ps.startScale * (dist / ps.startDist);
      const nextScale = clamp(rawScale, 0.85, MAX_SCALE);
      const ratio = nextScale / ps.startScale;

      const rawX =
        midOffset.x - (ps.startMidOffset.x - ps.startTranslate.x) * ratio;
      const rawY =
        midOffset.y - (ps.startMidOffset.y - ps.startTranslate.y) * ratio;

      setScale(nextScale);
      if (nextScale <= 1) {
        setTranslate({x: rawX * 0.35, y: rawY * 0.35});
      } else {
        setTranslate(clampTranslate(rawX, rawY, nextScale));
      }
      return;
    }

    if (e.touches.length === 1 && touchPanRef.current.active) {
      const t = e.touches[0];
      const tp = touchPanRef.current;
      const dx = t.clientX - tp.startX;
      const dy = t.clientY - tp.startY;

      if (Math.hypot(dx, dy) > 8) {
        tp.moved = true;
      }

      if (scaleRef.current > 1.05) {
        e.preventDefault();
        tp.mode = 'pan';
        const nextT = clampTranslate(
          tp.startTranslate.x + dx,
          tp.startTranslate.y + dy,
          scaleRef.current,
        );
        setTranslate(nextT);
      } else {
        // Mode 1x: cek swipe ke bawah untuk tutup
        if (tp.mode === 'none' && Math.hypot(dx, dy) > 10) {
          if (dy > 0 && Math.abs(dy) >= Math.abs(dx) * 0.85) {
            tp.mode = 'swipe-dismiss';
          }
        }
        if (tp.mode === 'swipe-dismiss') {
          e.preventDefault();
          setSwipeDismissY(Math.max(0, dy));
        }
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchEndedAtRef.current = Date.now();

    // Selesai pinch 2 jari -> tinggal 1 atau 0 jari
    if (pinchStateRef.current.active && e.touches.length < 2) {
      pinchStateRef.current.active = false;
      if (scaleRef.current < 1.06) {
        setIsAnimating(true);
        setScale(1);
        setTranslate({x: 0, y: 0});
      } else {
        setIsAnimating(true);
        const clamped = clampTranslate(
          translateRef.current.x,
          translateRef.current.y,
          scaleRef.current,
        );
        setTranslate(clamped);
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];
        touchPanRef.current = {
          active: true,
          startX: t.clientX,
          startY: t.clientY,
          startTime: Date.now(),
          startTranslate: {...translateRef.current},
          moved: true,
          mode: scaleRef.current > 1.05 ? 'pan' : 'none',
        };
      }
      return;
    }

    if (e.touches.length === 0 && touchPanRef.current.active) {
      const tp = touchPanRef.current;
      tp.active = false;

      // Cek swipe ke bawah untuk menutup
      if (tp.mode === 'swipe-dismiss') {
        const elapsed = Math.max(1, Date.now() - tp.startTime);
        const velocity = swipeYRef.current / elapsed;
        if (
          swipeYRef.current > 95 ||
          (velocity > 0.45 && swipeYRef.current > 45)
        ) {
          requestClose();
          return;
        }
        setIsAnimating(true);
        setSwipeDismissY(0);
        return;
      }

      // Cek Double-Tap (ketuk cepat 2x) untuk Zoom In / Zoom Out
      if (!tp.moved && Date.now() - tp.startTime < 280) {
        const now = Date.now();
        const dt = now - lastTapRef.current.time;
        const dist = Math.hypot(
          tp.startX - lastTapRef.current.x,
          tp.startY - lastTapRef.current.y,
        );

        if (dt > 0 && dt < 320 && dist < 44) {
          lastTapRef.current = {time: 0, x: 0, y: 0};
          if (scaleRef.current > 1.05) {
            handleResetZoom();
          } else {
            zoomToPoint(DOUBLE_TAP_SCALE, tp.startX, tp.startY, true);
          }
        } else {
          lastTapRef.current = {time: now, x: tp.startX, y: tp.startY};
        }
      }
    }
  };

  // Mouse handlers (desktop / laptop)
  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Hindari double-trigger segera setelah touch event
    if (Date.now() - lastTouchEndedAtRef.current < 450) return;
    if (scaleRef.current > 1.05) {
      handleResetZoom();
    } else {
      zoomToPoint(DOUBLE_TAP_SCALE, e.clientX, e.clientY, true);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    zoomToPoint(scaleRef.current + delta, e.clientX, e.clientY, false);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchEndedAtRef.current < 450) return;
    if (e.button !== 0 || scaleRef.current <= 1.05) return;
    e.preventDefault();
    setIsAnimating(false);
    setIsDraggingMouse(true);
    mousePanRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startTranslate: {...translateRef.current},
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!mousePanRef.current.active) return;
    const dx = e.clientX - mousePanRef.current.startX;
    const dy = e.clientY - mousePanRef.current.startY;
    setTranslate(
      clampTranslate(
        mousePanRef.current.startTranslate.x + dx,
        mousePanRef.current.startTranslate.y + dy,
        scaleRef.current,
      ),
    );
  };

  const handleMouseUp = () => {
    if (mousePanRef.current.active) {
      mousePanRef.current.active = false;
      setIsDraggingMouse(false);
    }
  };

  if (!photo) return null;

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  const resolvedSrc = hasImgError
    ? photo.fallbackSrc || DEFAULT_FALLBACK_SVG
    : resolvedPhotoSrc || photo.fallbackSrc || DEFAULT_FALLBACK_SVG;

  const backdropAlpha =
    swipeDismissY > 0 ? Math.max(0.25, 1 - swipeDismissY / 340) : 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tampilan foto layar penuh: ${photo.title}`}
      style={{backgroundColor: `rgba(0, 0, 0, ${backdropAlpha})`}}
      className="fixed inset-0 z-[100] w-screen h-[100dvh] flex flex-col overflow-hidden select-none overscroll-none"
    >
      {/* Header Atas Fullscreen: Petunjuk + Tombol X Kanan Atas */}
      <div className="absolute top-0 inset-x-0 z-20 px-4 pt-4 pb-6 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-start justify-between gap-3 pointer-events-none">
        <div className="min-w-0 space-y-1 pointer-events-auto">
          {photo.badge && (
            <span className="inline-block px-2.5 py-0.5 rounded-lg bg-teal-600/90 text-white text-[11px] font-extrabold tracking-wide uppercase">
              {photo.badge}
            </span>
          )}
          <p className="text-[11px] sm:text-xs font-medium text-white/80">
            Cubitan 2 jari / ketuk 2x untuk zoom · Geser ke bawah untuk tutup
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            requestClose();
          }}
          aria-label="Tutup foto layar penuh"
          className="pointer-events-auto w-11 h-11 rounded-full bg-black/70 hover:bg-black/90 active:scale-95 border border-white/30 text-white flex items-center justify-center shadow-lg cursor-pointer shrink-0 transition-transform"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Stage Interaktif Pinch / Double-Tap / Pan / Swipe Down */}
      <div
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{touchAction: 'none'}}
        className={`flex-1 w-full h-full flex items-center justify-center overflow-hidden ${
          scale > 1.05
            ? isDraggingMouse
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : 'cursor-zoom-in'
        }`}
      >
        <div
          style={{
            transform: `translate3d(${translate.x}px, ${translate.y + swipeDismissY}px, 0) scale(${scale})`,
            transition: isAnimating
              ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'none',
            willChange: 'transform',
          }}
          className="w-full h-full flex items-center justify-center p-2 sm:p-6"
        >
          <img
            ref={imgRef}
            src={resolvedSrc}
            alt={photo.title}
            draggable={false}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => {
              if (!hasImgError) setHasImgError(true);
            }}
            className="max-w-full max-h-full w-auto h-auto object-contain select-none pointer-events-none shadow-2xl"
          />
        </div>
      </div>

      {/* Bar Bawah Fullscreen: Nama Menu, Harga, & Kontrol Zoom Halus */}
      <div className="absolute bottom-0 inset-x-0 z-20 px-4 sm:px-6 pt-10 pb-5 bg-gradient-to-t from-black via-black/85 to-transparent flex flex-col sm:flex-row sm:items-end justify-between gap-3 pointer-events-none">
        <div className="min-w-0 space-y-1">
          <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white leading-snug drop-shadow">
            {photo.title}
          </h2>
          {photo.subtitle && (
            <p className="text-xs sm:text-sm text-slate-300 line-clamp-2">
              {photo.subtitle}
            </p>
          )}
          {typeof photo.price === 'number' && (
            <p className="font-display text-lg sm:text-xl font-extrabold text-teal-300 tabular-nums pt-0.5">
              {photo.price > 0 ? formatRupiah(photo.price) : 'Harga Menyusul'}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 pointer-events-auto shrink-0 self-start sm:self-end">
          <button
            type="button"
            onClick={() => handleZoomStep(-0.5)}
            disabled={scale <= 1.02}
            aria-label="Perkecil foto"
            className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 text-white flex items-center justify-center cursor-pointer border border-white/20"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="min-w-[54px] text-center text-xs font-extrabold text-white bg-white/15 border border-white/20 rounded-xl px-2.5 py-2 tabular-nums">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomStep(0.5)}
            disabled={scale >= MAX_SCALE - 0.05}
            aria-label="Perbesar foto"
            className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 text-white flex items-center justify-center cursor-pointer border border-white/20"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {scale > 1.05 && (
            <button
              type="button"
              onClick={handleResetZoom}
              className="h-10 px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
