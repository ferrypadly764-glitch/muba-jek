import React, {useEffect, useMemo, useState} from 'react';
import {onSnapshot} from 'firebase/firestore';
import {
  Building2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  Share2,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import {auth, handleFirestoreError, OperationType} from '../firebase';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';
import {
  driverDocRef as getDriverStoreDocRef,
  ensureDriverDbAuth,
} from '../services/driverStore';
import {
  docToDriverAccount,
  resolvePhotoSrcFromSecondFirestore,
} from '../services/firebaseService';
import {RegisteredDriverAccount} from '../types/muba';
import {
  copyPlainText,
  DRIVER_PAYMENT_PROVIDERS,
  DriverPaymentProviderMeta,
  launchCustomerPaymentDeepLink,
} from '../utils/driverPaymentCatalog';
import {LightboxPhotoData} from './FullscreenPhotoLightbox';

interface DriverPaymentInfoProps {
  driverId: string;
  paymentMethodLabel?: string;
  onZoomQris?: (photo: LightboxPhotoData) => void;
  fallbackDriverName?: string;
}

export const DriverPaymentInfo: React.FC<DriverPaymentInfoProps> = ({
  driverId,
  paymentMethodLabel,
  onZoomQris,
  fallbackDriverName,
}) => {
  const cleanDriverId = driverId.trim();
  const [driverDoc, setDriverDoc] = useState<RegisteredDriverAccount | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3800);
  };

  useEffect(() => {
    if (!cleanDriverId || !auth.currentUser) {
      setDriverDoc(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    void ensureDriverDbAuth().then(() => {
      if (cancelled) return;
      unsubscribe = onSnapshot(
        getDriverStoreDocRef(cleanDriverId),
        (snap) => {
          setIsLoading(false);
          if (snap.exists()) {
            setDriverDoc(
              docToDriverAccount(
                snap.id,
                snap.data() as Record<string, unknown>,
              ),
            );
          } else {
            setDriverDoc(null);
          }
        },
        (error) => {
          setIsLoading(false);
          try {
            handleFirestoreError(
              error,
              OperationType.GET,
              `drivers/${cleanDriverId}`,
            );
          } catch (err) {
            console.warn('[DRIVER_PAYMENT_INFO_SNAPSHOT]', err);
          }
        },
      );
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [cleanDriverId]);

  const resolvedQrisUrl = useResolvedPhotoUrl(driverDoc?.driverQrisImageUrl);
  const hasQris = Boolean(driverDoc?.driverQrisImageUrl?.trim());

  const filledEwallets = useMemo(() => {
    if (!driverDoc) return [];
    return DRIVER_PAYMENT_PROVIDERS.filter(
      (p) =>
        p.category === 'ewallet' &&
        Boolean(String(driverDoc[p.numberField] || '').trim()),
    );
  }, [driverDoc]);

  const filledBanks = useMemo(() => {
    if (!driverDoc) return [];
    return DRIVER_PAYMENT_PROVIDERS.filter(
      (p) =>
        p.category === 'bank' &&
        Boolean(String(driverDoc[p.numberField] || '').trim()),
    );
  }, [driverDoc]);

  const driverDisplayName =
    driverDoc?.fullName ||
    driverDoc?.nama ||
    fallbackDriverName ||
    'Driver MUBA';

  const handleCopyNumber = async (
    provider: DriverPaymentProviderMeta,
    num: string,
  ) => {
    const ok = await copyPlainText(num);
    if (ok) {
      setCopiedId(provider.id);
      showToast(
        `Nomor disalin (${num}), silakan paste di aplikasi E-wallet / M-Banking kamu`,
      );
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === provider.id ? null : prev));
      }, 2000);
    }
  };

  const handleDownloadQris = async () => {
    const rawUrl = driverDoc?.driverQrisImageUrl || '';
    if (!rawUrl) return;
    const targetUrl =
      (await resolvePhotoSrcFromSecondFirestore(rawUrl)) ||
      resolvedQrisUrl ||
      rawUrl;
    const ext = targetUrl.startsWith('data:image/png') ? 'png' : 'jpg';
    try {
      const res = await fetch(targetUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `QRIS-${driverDisplayName.replace(/\s+/g, '-')}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      const a = document.createElement('a');
      a.href = targetUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = `QRIS-Driver-MUBA.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  const handleShareQris = async () => {
    const rawUrl = driverDoc?.driverQrisImageUrl || '';
    if (!rawUrl) return;
    const targetUrl =
      (await resolvePhotoSrcFromSecondFirestore(rawUrl)) ||
      resolvedQrisUrl ||
      rawUrl;
    try {
      if (navigator.share) {
        const res = await fetch(targetUrl);
        const blob = await res.blob();
        const file = new File([blob], 'qris-driver-muba.jpg', {
          type: blob.type || 'image/jpeg',
        });
        if (!navigator.canShare || navigator.canShare({files: [file]})) {
          await navigator.share({
            title: `QRIS Driver ${driverDisplayName}`,
            text: `Pembayaran QRIS untuk Driver ${driverDisplayName}`,
            files: [file],
          });
          return;
        }
      }
      await handleDownloadQris();
      showToast('QRIS disimpan. Silakan bagikan dari galeri HP Anda.');
    } catch {
      // User cancelled share
    }
  };

  const renderProviderCard = (provider: DriverPaymentProviderMeta) => {
    if (!driverDoc) return null;
    const num = String(driverDoc[provider.numberField] || '').trim();
    const owner =
      String(driverDoc[provider.ownerField] || '').trim() || driverDisplayName;
    const isCopied = copiedId === provider.id;

    return (
      <div
        key={provider.id}
        className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-3.5 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            style={{
              backgroundColor: provider.bgHex,
              color: provider.textHex,
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-black tracking-wide"
          >
            {provider.label}
          </span>
          <span className="text-[11px] font-bold text-slate-600 truncate">
            a.n {owner}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2">
          <p className="text-sm sm:text-base font-display font-extrabold text-slate-900 tabular-nums select-all">
            {num}
          </p>
          <p className="text-[11px] font-semibold text-slate-600">
            Atas Nama: {owner}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyNumber(provider, num)}
            className="px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{isCopied ? 'DISALIN!' : 'Salin'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              void launchCustomerPaymentDeepLink(provider, num, showToast)
            }
            style={{
              backgroundColor: provider.bgHex,
              color: provider.textHex,
            }}
            className="flex-1 py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>
              {provider.category === 'bank'
                ? `${provider.openButtonText} (M-Banking)`
                : provider.openButtonText}
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label={`Pembayaran QRIS & Transfer Driver ${driverDisplayName}`}
      className="bg-white border-2 border-teal-500 rounded-3xl p-4 sm:p-5 shadow-md space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-teal-100">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
              Pembayaran QRIS &amp; Transfer - Driver {driverDisplayName}
            </h2>
            {paymentMethodLabel && (
              <p className="text-xs text-slate-600">
                Metode dipilih:{' '}
                <strong className="text-teal-700">{paymentMethodLabel}</strong>
              </p>
            )}
          </div>
        </div>
      </div>

      {toastMsg && (
        <div
          role="status"
          className="p-3 bg-teal-50 border border-teal-300 rounded-xl text-xs font-extrabold text-teal-900 flex items-center justify-between gap-2"
        >
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="p-1 rounded-lg hover:bg-teal-100 cursor-pointer shrink-0"
            aria-label="Tutup notifikasi pembayaran"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {!cleanDriverId ? (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs sm:text-sm font-bold text-amber-950 text-center">
          Driver belum mengisi nomor ini
        </div>
      ) : isLoading ? (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center gap-2 text-xs font-bold text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>Memuat data QRIS, E-wallet &amp; M-Banking driver...</span>
        </div>
      ) : !driverDoc ? (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-700 text-center">
          Driver belum mengisi nomor ini
        </div>
      ) : (
        <div className="space-y-4">
          {hasQris && (
            <div className="bg-teal-50/70 border-2 border-teal-300 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs font-extrabold">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QRIS DRIVER</span>
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                  Atas Nama:{' '}
                  <span className="text-teal-800">
                    {driverDoc.driverQrisOwnerName || driverDisplayName}
                  </span>
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    onZoomQris?.({
                      src:
                        resolvedQrisUrl || driverDoc.driverQrisImageUrl || '',
                      title: `QRIS Driver ${driverDoc.driverQrisOwnerName || driverDisplayName}`,
                      subtitle: `Atas Nama: ${driverDoc.driverQrisOwnerName || driverDisplayName}`,
                    })
                  }
                  className="bg-white border-2 border-teal-300 rounded-2xl p-2 hover:border-teal-600 transition-colors cursor-pointer"
                  title="Ketuk untuk memperbesar QRIS"
                >
                  <img
                    src={resolvedQrisUrl || driverDoc.driverQrisImageUrl}
                    alt={`QRIS ${driverDoc.driverQrisOwnerName || driverDisplayName}`}
                    referrerPolicy="no-referrer"
                    className="w-44 h-44 sm:w-48 sm:h-48 object-contain rounded-xl"
                  />
                </button>

                <div className="flex-1 w-full space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Scan QRIS di atas pakai DANA, OVO, GoPay, ShopeePay, LinkAja,
                    atau Mobile Banking (BCA, BRImo, BNI, Mandiri, BSI, Jago,
                    SeaBank, Blu). Pastikan penerima sesuai:
                    <strong className="block text-slate-900 mt-0.5">
                      Atas Nama:{' '}
                      {driverDoc.driverQrisOwnerName || driverDisplayName}
                    </strong>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDownloadQris()}
                      className="py-2.5 px-3 bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>DOWNLOAD QRIS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareQris()}
                      className="py-2.5 px-3 bg-white hover:bg-teal-50 border-2 border-teal-500 text-teal-800 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>BAGIKAN QRIS</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LIST E-WALLET */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 uppercase tracking-wide">
              <Smartphone className="w-4 h-4 text-teal-600" />
              <span>E-Wallet Driver</span>
            </div>
            {filledEwallets.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filledEwallets.map(renderProviderCard)}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600">
                Driver belum mengisi nomor ini
              </div>
            )}
          </div>

          {/* LIST MOBILE BANKING */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 uppercase tracking-wide">
              <Building2 className="w-4 h-4 text-teal-600" />
              <span>Mobile Banking Driver</span>
            </div>
            {filledBanks.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filledBanks.map(renderProviderCard)}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600">
                Driver belum mengisi nomor ini
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
