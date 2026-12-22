import React, {useCallback, useState} from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export interface AppInstallSharePanelProps {
  canonicalUrl: string;
  publicShareUrl?: string;
  socialShareUrl?: string;
  promoText: string;
  publicShareCount: number;
  socialShareCount: number;
  pwaInstallCount: number;
  isPwaRecordedInFirestore: boolean;
  onRecordEvent: (
    eventType: 'pwa_install' | 'public_share' | 'social_share',
    channel: string,
  ) => void;
}

type ActiveModalKind = 'install_guide' | 'public_share' | 'social_share' | null;

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const AppInstallAndSharePanel: React.FC<AppInstallSharePanelProps> = ({
  canonicalUrl,
  publicShareUrl,
  socialShareUrl,
  promoText,
  publicShareCount,
  socialShareCount,
  pwaInstallCount,
  isPwaRecordedInFirestore,
  onRecordEvent,
}) => {
  const effectivePublicUrl = publicShareUrl || canonicalUrl;
  const effectiveSocialUrl = socialShareUrl || canonicalUrl;
  const [activeModal, setActiveModal] = useState<ActiveModalKind>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleInstalledHookEvent = useCallback(
    (channel: string) => {
      onRecordEvent('pwa_install', channel);
      setStatusFeedback('MUBA DELIVERY FOOD berhasil ditambahkan ke layar depan!');
    },
    [onRecordEvent],
  );

  const {isInstalled, canPromptNative, isIOS, isInIframe, promptInstall} =
    usePWAInstall(handleInstalledHookEvent);

  const effectivelyInstalled = isInstalled || isPwaRecordedInFirestore;
  const hasWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyWithFeedback = async (
    text: string,
    key: string,
    eventType: 'public_share' | 'social_share',
    channel: string,
    feedbackMsg: string,
  ) => {
    const ok = await copyTextToClipboard(text);
    onRecordEvent(eventType, channel);
    if (ok) {
      setCopiedKey(key);
      setStatusFeedback(feedbackMsg);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2500);
    } else {
      setStatusFeedback(
        'Silakan tekan dan tahan kotak teks di atas untuk menyalin secara manual.',
      );
    }
  };

  const handleInstallButtonClick = async () => {
    setStatusFeedback(null);
    if (canPromptNative) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onRecordEvent('pwa_install', 'android_chrome_prompt');
        setStatusFeedback(
          'MUBA DELIVERY FOOD sedang ditambahkan ke layar depan HP Anda!',
        );
        return;
      }
      if (outcome === 'dismissed') {
        setStatusFeedback(
          'Pemasangan dibatalkan. Tekan tombol hijau lagi kapan saja untuk install.',
        );
        return;
      }
    }
    setActiveModal('install_guide');
  };

  const handleNativeWebShare = async () => {
    if (!hasWebShare) return;
    try {
      await navigator.share({
        title: 'MUBA DELIVERY FOOD',
        text: promoText,
        url: effectivePublicUrl,
      });
      onRecordEvent('public_share', 'web_share_api');
      setStatusFeedback('Link resmi MUBA DELIVERY FOOD berhasil dibagikan!');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      await handleCopyWithFeedback(
        effectivePublicUrl,
        'public-url',
        'public_share',
        'copy_link_fallback',
        'Link resmi MUBA DELIVERY FOOD disalin ke clipboard!',
      );
    }
  };

  const encodedPromoText = encodeURIComponent(promoText);
  const encodedSocialUrl = encodeURIComponent(effectiveSocialUrl);
  const whatsappHref = `https://wa.me/?text=${encodedPromoText}`;
  const twitterHref = `https://twitter.com/intent/tweet?text=${encodedPromoText}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodedSocialUrl}`;

  return (
    <>
      <section
        aria-label="Pasang dan Bagikan Aplikasi MUBA DELIVERY FOOD"
        className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-2.5"
      >
        {/* 1. TOMBOL TAMBAHKAN KE LAYAR DEPAN (PALING ATAS) */}
        {effectivelyInstalled ? (
          <button
            type="button"
            onClick={() => setActiveModal('install_guide')}
            className="w-full min-h-[54px] px-4 py-3 rounded-xl bg-emerald-50 border-2 border-emerald-500 text-emerald-800 hover:bg-emerald-100 transition-colors flex items-center justify-between gap-3 cursor-pointer shadow-xs"
          >
            <div className="flex items-center gap-3 text-left min-w-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-extrabold tracking-tight truncate">
                  Sudah Terinstall
                </p>
                <p className="text-[11px] font-semibold text-emerald-700 truncate">
                  MUBA DELIVERY FOOD tersimpan di layar depan HP Anda
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold shrink-0">
              AKTIF
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleInstallButtonClick()}
            className="w-full min-h-[56px] px-4 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-md transition-colors flex items-center justify-center gap-3 cursor-pointer"
          >
            <Smartphone className="w-6 h-6 shrink-0" />
            <span className="font-display text-sm sm:text-base font-extrabold tracking-wide uppercase">
              TAMBAHKAN KE LAYAR DEPAN
            </span>
          </button>
        )}

        {/* 2. TOMBOL BAGIKAN LINK KE PUBLIC (TEPAT DI BAWAH TOMBOL 1) */}
        <button
          type="button"
          onClick={() => {
            setStatusFeedback(null);
            setActiveModal('public_share');
          }}
          className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white shadow-xs transition-colors flex items-center justify-between gap-3 cursor-pointer"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-5 h-5 shrink-0" />
            <span className="font-display text-xs sm:text-sm font-extrabold tracking-wide uppercase truncate">
              BAGIKAN LINK KE PUBLIC
            </span>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white/20 text-[11px] font-bold shrink-0 tabular-nums">
            {publicShareCount > 0 ? `${publicShareCount}x` : 'Buka'}
          </span>
        </button>

        {/* 3. TOMBOL BAGIKAN LINK KE SOSIAL MEDIA (TEPAT DI BAWAH TOMBOL 2) */}
        <button
          type="button"
          onClick={() => {
            setStatusFeedback(null);
            setActiveModal('social_share');
          }}
          className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white shadow-xs transition-colors flex items-center justify-between gap-3 cursor-pointer"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-5 h-5 shrink-0" />
            <span className="font-display text-xs sm:text-sm font-extrabold tracking-wide uppercase truncate">
              BAGIKAN LINK KE SOSIAL MEDIA
            </span>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-bold shrink-0 tabular-nums">
            {socialShareCount > 0 ? `${socialShareCount}x` : 'Promo'}
          </span>
        </button>

        {statusFeedback && activeModal === null && (
          <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusFeedback}</span>
          </p>
        )}
      </section>

      {/* MODAL PANDUAN / STATUS INSTALL LAYAR DEPAN */}
      {activeModal === 'install_guide' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tambahkan MUBA DELIVERY FOOD ke Layar Depan"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    {effectivelyInstalled
                      ? 'MUBA DELIVERY FOOD Sudah Terinstall'
                      : 'Tambahkan ke Layar Depan'}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {pwaInstallCount > 0
                      ? `Tercatat ${pwaInstallCount} pemasangan aplikasi`
                      : 'Simpan aplikasi langsung di layar utama HP'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Tutup modal pasang aplikasi"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {effectivelyInstalled ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2 text-sm text-emerald-900">
                <p className="font-bold">
                  Aplikasi MUBA DELIVERY FOOD sudah terpasang di perangkat Anda.
                </p>
                <p className="text-xs text-emerald-800">
                  Setiap pembaruan dari Admin akan otomatis tersinkronisasi saat
                  aplikasi dibuka kembali tanpa perlu install ulang.
                </p>
              </div>
            ) : isIOS ? (
              <div className="space-y-3">
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-950 font-medium">
                  Di iPhone / iPad (Safari iOS), Apple mewajibkan penambahan ke
                  layar depan dilakukan lewat menu Share Safari:
                </div>
                <ol className="space-y-2.5 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Tekan tombol <strong>Share</strong> (ikon kotak dengan
                      panah ke atas) di bagian bawah Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      Gulir ke bawah lalu pilih{' '}
                      <strong>Tambahkan ke Layar Depan</strong> (Add to Home
                      Screen).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      Tekan <strong>Tambah</strong> (Add) di pojok kanan atas
                      Safari.
                    </span>
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => {
                    onRecordEvent('pwa_install', 'ios_safari_guide');
                    setStatusFeedback(
                      'Status terinstall disimpan. Ikon MUBA DELIVERY FOOD ada di layar depan iPhone Anda!',
                    );
                    setActiveModal(null);
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer"
                >
                  Saya Sudah Tambahkan ke Layar Depan
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs sm:text-sm text-slate-700">
                  {isInIframe ? (
                    <p>
                      Anda sedang membuka aplikasi di dalam pratinjau tersemat.
                      Untuk memunculkan prompt install PWA asli di layar depan
                      Android Chrome, buka aplikasi langsung di tab browser
                      utama:
                    </p>
                  ) : (
                    <p>
                      Jika dialog install otomatis belum muncul, tekan menu titik
                      tiga (⋮) di pojok kanan atas Chrome lalu pilih{' '}
                      <strong>Tambahkan ke Layar utama / Install aplikasi</strong>
                      .
                    </p>
                  )}
                </div>

                <a
                  href={effectivePublicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Buka Aplikasi di Tab Browser Utama</span>
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* MODAL BAGIKAN LINK KE PUBLIC */}
      {activeModal === 'public_share' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bagikan Link ke Public"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <Globe className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    Bagikan Link ke Public
                  </h2>
                  <p className="text-xs text-slate-600">
                    Satu link tetap — siapa saja bisa langsung buka tanpa login
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Tutup modal bagikan link public"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1">
              <p className="text-[11px] font-bold text-slate-500 uppercase">
                Link Resmi MUBA DELIVERY FOOD
              </p>
              <p className="text-xs sm:text-sm font-mono font-semibold text-slate-900 break-all select-all">
                {effectivePublicUrl}
              </p>
            </div>

            <div className="space-y-2.5">
              {hasWebShare && (
                <button
                  type="button"
                  onClick={() => void handleNativeWebShare()}
                  className="w-full py-3.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Bagikan ke Semua Aplikasi / Chrome / Browser</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  void handleCopyWithFeedback(
                    effectivePublicUrl,
                    'public-url',
                    'public_share',
                    'copy_link',
                    'Link resmi MUBA DELIVERY FOOD berhasil disalin!',
                  )
                }
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedKey === 'public-url' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>Link Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Salin Link</span>
                  </>
                )}
              </button>
            </div>

            {statusFeedback && (
              <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {statusFeedback}
              </p>
            )}
          </div>
        </div>
      )}

      {/* MODAL BAGIKAN LINK KE SOSIAL MEDIA */}
      {activeModal === 'social_share' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bagikan Link ke Sosial Media"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Share2 className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    Bagikan ke Sosial Media
                  </h2>
                  <p className="text-xs text-slate-600">
                    Teks promosi &amp; link resmi otomatis terisi siap posting
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Tutup modal bagikan ke sosial media"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
              <p className="text-[11px] font-bold text-slate-500 uppercase">
                Teks Promosi Otomatis
              </p>
              <p className="text-xs sm:text-sm font-medium text-slate-900 whitespace-pre-wrap break-words select-all">
                {promoText}
              </p>
              <button
                type="button"
                onClick={() =>
                  void handleCopyWithFeedback(
                    promoText,
                    'social-promo',
                    'social_share',
                    'copy_promo',
                    'Teks promo + link MUBA DELIVERY FOOD berhasil disalin!',
                  )
                }
                className="w-full py-2.5 px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'social-promo' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Teks Promo &amp; Link Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Teks Promo + Link</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {/* WhatsApp Official Share Link */}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  onRecordEvent('social_share', 'whatsapp');
                  setStatusFeedback(
                    'Membuka WhatsApp dengan teks promosi MUBA DELIVERY FOOD.',
                  );
                }}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-between"
              >
                <span>Bagikan ke WhatsApp</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>

              {/* Twitter / X Official Share Link */}
              <a
                href={twitterHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  onRecordEvent('social_share', 'twitter_x');
                  setStatusFeedback(
                    'Membuka Twitter / X dengan teks promosi & link resmi.',
                  );
                }}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-between"
              >
                <span>Bagikan ke Twitter / X</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>

              {/* Facebook: Copy Promo + Open Official Sharer */}
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void copyTextToClipboard(promoText);
                  onRecordEvent('social_share', 'facebook');
                  setStatusFeedback(
                    'Link & teks promo disalin — tempel (Paste) jika ingin menambahkan caption di Facebook!',
                  );
                }}
                className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-between"
              >
                <span>Facebook (Salin Teks + Buka Share)</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>

              {/* Instagram: Copy Promo + Open Instagram */}
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void copyTextToClipboard(promoText);
                  onRecordEvent('social_share', 'instagram');
                  setStatusFeedback(
                    'Teks promo & link sudah disalin — tinggal tempel (Paste) di Story, Bio, atau DM Instagram!',
                  );
                }}
                className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-between"
              >
                <span>Instagram (Salin Link + Buka Aplikasi)</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>

              {/* TikTok: Copy Promo + Open TikTok */}
              <a
                href="https://www.tiktok.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void copyTextToClipboard(promoText);
                  onRecordEvent('social_share', 'tiktok');
                  setStatusFeedback(
                    'Teks promo & link sudah disalin — tinggal tempel (Paste) di caption atau bio TikTok!',
                  );
                }}
                className="w-full py-3 px-4 rounded-xl bg-slate-700 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-between"
              >
                <span>TikTok (Salin Link + Buka Aplikasi)</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>

            {statusFeedback && (
              <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {statusFeedback}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
};
