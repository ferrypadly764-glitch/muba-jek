export type CustomerCheckoutPaymentMethod = 'cod' | 'qris_ewallet_driver';

export type DriverNumberFieldKey =
  | 'danaNumber'
  | 'ovoNumber'
  | 'gopayNumber'
  | 'shopeepayNumber'
  | 'linkajaNumber'
  | 'kasproNumber'
  | 'sakukuNumber'
  | 'dokuNumber'
  | 'isakuNumber'
  | 'jagoNumber'
  | 'brimoNumber'
  | 'bcaNumber'
  | 'seabankNumber'
  | 'bluNumber'
  | 'bniNumber'
  | 'mandiriNumber'
  | 'bsiNumber';

export type DriverOwnerFieldKey =
  | 'danaOwnerName'
  | 'ovoOwnerName'
  | 'gopayOwnerName'
  | 'shopeepayOwnerName'
  | 'linkajaOwnerName'
  | 'kasproOwnerName'
  | 'sakukuOwnerName'
  | 'dokuOwnerName'
  | 'isakuOwnerName'
  | 'jagoOwnerName'
  | 'brimoOwnerName'
  | 'bcaOwnerName'
  | 'seabankOwnerName'
  | 'bluOwnerName'
  | 'bniOwnerName'
  | 'mandiriOwnerName'
  | 'bsiOwnerName';

export type DriverUpdatedFieldKey =
  | 'danaUpdatedAt'
  | 'ovoUpdatedAt'
  | 'gopayUpdatedAt'
  | 'shopeepayUpdatedAt'
  | 'linkajaUpdatedAt'
  | 'kasproUpdatedAt'
  | 'sakukuUpdatedAt'
  | 'dokuUpdatedAt'
  | 'isakuUpdatedAt'
  | 'jagoUpdatedAt'
  | 'brimoUpdatedAt'
  | 'bcaUpdatedAt'
  | 'seabankUpdatedAt'
  | 'bluUpdatedAt'
  | 'bniUpdatedAt'
  | 'mandiriUpdatedAt'
  | 'bsiUpdatedAt';

export interface DriverPaymentProviderMeta {
  id: string;
  category: 'ewallet' | 'bank';
  columnNumber: number;
  label: string;
  shortLabel: string;
  saveButtonText: string;
  openButtonText: string;
  inputLabel: string;
  numberPlaceholder: string;
  ownerLabel: string;
  ownerPlaceholder: string;
  numberField: DriverNumberFieldKey;
  ownerField: DriverOwnerFieldKey;
  updatedField: DriverUpdatedFieldKey;
  bgHex: string;
  textHex: string;
  intentUrl?: string;
  httpsFallbackUrl: string;
  supportsDirectLaunch: boolean;
}

export const DRIVER_PAYMENT_PROVIDERS: DriverPaymentProviderMeta[] = [
  {
    id: 'DANA',
    category: 'ewallet',
    columnNumber: 2,
    label: 'DANA',
    shortLabel: 'DANA',
    saveButtonText: 'SIMPAN NOMOR DANA',
    openButtonText: 'BUKA DANA',
    inputLabel: 'Ketik Nomor DANA Kamu Disini + Atas Nama Driver Itu Sendiri',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik DANA',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'danaNumber',
    ownerField: 'danaOwnerName',
    updatedField: 'danaUpdatedAt',
    bgHex: '#118EEA',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://link.dana.id#Intent;scheme=https;package=id.dana;S.browser_fallback_url=https://link.dana.id;end',
    httpsFallbackUrl: 'https://link.dana.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'OVO',
    category: 'ewallet',
    columnNumber: 3,
    label: 'OVO',
    shortLabel: 'OVO',
    saveButtonText: 'SIMPAN NOMOR OVO',
    openButtonText: 'BUKA OVO',
    inputLabel: 'Ketik Nomor OVO Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik OVO',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'ovoNumber',
    ownerField: 'ovoOwnerName',
    updatedField: 'ovoUpdatedAt',
    bgHex: '#4C3494',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;scheme=ovo;package=ovo.id;S.browser_fallback_url=https://www.ovo.id;end',
    httpsFallbackUrl: 'https://www.ovo.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'GOPAY',
    category: 'ewallet',
    columnNumber: 4,
    label: 'GoPay',
    shortLabel: 'GOPAY',
    saveButtonText: 'SIMPAN NOMOR GOPAY',
    openButtonText: 'BUKA GOPAY',
    inputLabel: 'Ketik Nomor GoPay Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik GoPay',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'gopayNumber',
    ownerField: 'gopayOwnerName',
    updatedField: 'gopayUpdatedAt',
    bgHex: '#00AED6',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;scheme=gojek;package=com.gojek.app;S.browser_fallback_url=https://www.gopay.co.id;end',
    httpsFallbackUrl: 'https://www.gopay.co.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'SHOPEEPAY',
    category: 'ewallet',
    columnNumber: 5,
    label: 'ShopeePay',
    shortLabel: 'SHOPEEPAY',
    saveButtonText: 'SIMPAN NOMOR SHOPEEPAY',
    openButtonText: 'BUKA SHOPEEPAY',
    inputLabel: 'Ketik Nomor ShopeePay Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik ShopeePay',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'shopeepayNumber',
    ownerField: 'shopeepayOwnerName',
    updatedField: 'shopeepayUpdatedAt',
    bgHex: '#EE4D2D',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;scheme=shopeeid;package=com.shopee.id;S.browser_fallback_url=https://shopee.co.id;end',
    httpsFallbackUrl: 'https://shopee.co.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'LINKAJA',
    category: 'ewallet',
    columnNumber: 6,
    label: 'LinkAja',
    shortLabel: 'LINKAJA',
    saveButtonText: 'SIMPAN NOMOR LINKAJA',
    openButtonText: 'BUKA LINKAJA',
    inputLabel: 'Ketik Nomor LinkAja Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik LinkAja',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'linkajaNumber',
    ownerField: 'linkajaOwnerName',
    updatedField: 'linkajaUpdatedAt',
    bgHex: '#E82529',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;scheme=linkaja;package=com.telkom.mwallet;S.browser_fallback_url=https://www.linkaja.id;end',
    httpsFallbackUrl: 'https://www.linkaja.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'KASPRO',
    category: 'ewallet',
    columnNumber: 7,
    label: 'KasPro',
    shortLabel: 'KASPRO',
    saveButtonText: 'SIMPAN NOMOR KASPRO',
    openButtonText: 'BUKA KASPRO',
    inputLabel: 'Ketik Nomor KasPro Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik KasPro',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'kasproNumber',
    ownerField: 'kasproOwnerName',
    updatedField: 'kasproUpdatedAt',
    bgHex: '#0D9488',
    textHex: '#FFFFFF',
    httpsFallbackUrl: 'https://www.kaspro.id',
    supportsDirectLaunch: false,
  },
  {
    id: 'SAKUKU',
    category: 'ewallet',
    columnNumber: 8,
    label: 'Sakuku',
    shortLabel: 'SAKUKU',
    saveButtonText: 'SIMPAN NOMOR SAKUKU',
    openButtonText: 'BUKA SAKUKU',
    inputLabel: 'Ketik Nomor Sakuku Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik Sakuku',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'sakukuNumber',
    ownerField: 'sakukuOwnerName',
    updatedField: 'sakukuUpdatedAt',
    bgHex: '#0066AE',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;package=com.bca.sakuku;S.browser_fallback_url=https://www.bca.co.id/id/Individu/produk/e-banking/Sakuku;end',
    httpsFallbackUrl: 'https://www.bca.co.id/id/Individu/produk/e-banking/Sakuku',
    supportsDirectLaunch: true,
  },
  {
    id: 'DOKU',
    category: 'ewallet',
    columnNumber: 9,
    label: 'DOKU Wallet',
    shortLabel: 'DOKU WALLET',
    saveButtonText: 'SIMPAN NOMOR DOKU WALLET',
    openButtonText: 'BUKA DOKU WALLET',
    inputLabel: 'Ketik Nomor DOKU Wallet Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik DOKU Wallet',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'dokuNumber',
    ownerField: 'dokuOwnerName',
    updatedField: 'dokuUpdatedAt',
    bgHex: '#D9232E',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;package=com.dokuwallet.android;S.browser_fallback_url=https://www.doku.com;end',
    httpsFallbackUrl: 'https://www.doku.com',
    supportsDirectLaunch: true,
  },
  {
    id: 'ISAKU',
    category: 'ewallet',
    columnNumber: 10,
    label: 'i.saku',
    shortLabel: 'I.SAKU',
    saveButtonText: 'SIMPAN NOMOR I.SAKU',
    openButtonText: 'BUKA I.SAKU',
    inputLabel: 'Ketik Nomor i.saku Kamu Disini + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 08xxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik i.saku',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'isakuNumber',
    ownerField: 'isakuOwnerName',
    updatedField: 'isakuUpdatedAt',
    bgHex: '#005EB8',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;package=com.indomaret.isaku;S.browser_fallback_url=https://www.i-saku.com;end',
    httpsFallbackUrl: 'https://www.i-saku.com',
    supportsDirectLaunch: true,
  },
  {
    id: 'JAGO',
    category: 'bank',
    columnNumber: 11,
    label: 'Jago',
    shortLabel: 'JAGO',
    saveButtonText: 'SIMPAN NOMOR JAGO',
    openButtonText: 'BUKA JAGO',
    inputLabel: 'Ketik Nomor Rekening / Kantong Jago + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 100xxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik Bank Jago',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'jagoNumber',
    ownerField: 'jagoOwnerName',
    updatedField: 'jagoUpdatedAt',
    bgHex: '#F59E0B',
    textHex: '#111827',
    intentUrl:
      'intent://#Intent;scheme=jago;package=com.jago;S.browser_fallback_url=https://www.jago.com;end',
    httpsFallbackUrl: 'https://www.jago.com',
    supportsDirectLaunch: true,
  },
  {
    id: 'BRIMO',
    category: 'bank',
    columnNumber: 12,
    label: 'BRImo / BRI',
    shortLabel: 'BRIMO / BRI',
    saveButtonText: 'SIMPAN NOMOR BRIMO / BRI',
    openButtonText: 'BUKA BRIMO',
    inputLabel: 'Ketik Nomor Rekening BRI / BRImo + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 0000xxxxxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik Rekening BRI',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'brimoNumber',
    ownerField: 'brimoOwnerName',
    updatedField: 'brimoUpdatedAt',
    bgHex: '#00529C',
    textHex: '#FFFFFF',
    intentUrl: 'brimo://',
    httpsFallbackUrl: 'https://ib.bri.co.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'BCA',
    category: 'bank',
    columnNumber: 13,
    label: 'BCA Mobile / BCA',
    shortLabel: 'BCA',
    saveButtonText: 'SIMPAN NOMOR BCA',
    openButtonText: 'BUKA BCA',
    inputLabel: 'Ketik Nomor Rekening BCA + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 1234567890',
    ownerLabel: 'Atas Nama Pemilik Rekening BCA',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'bcaNumber',
    ownerField: 'bcaOwnerName',
    updatedField: 'bcaUpdatedAt',
    bgHex: '#003D79',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;package=com.bca;S.browser_fallback_url=https://www.bca.co.id;end',
    httpsFallbackUrl: 'https://www.bca.co.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'SEABANK',
    category: 'bank',
    columnNumber: 14,
    label: 'SeaBank',
    shortLabel: 'SEABANK',
    saveButtonText: 'SIMPAN NOMOR SEABANK',
    openButtonText: 'BUKA SEABANK',
    inputLabel: 'Ketik Nomor Rekening SeaBank + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 901xxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik Rekening SeaBank',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'seabankNumber',
    ownerField: 'seabankOwnerName',
    updatedField: 'seabankUpdatedAt',
    bgHex: '#FF6B00',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;package=id.co.bankbkemobile.digitalbank;S.browser_fallback_url=https://www.seabank.co.id;end',
    httpsFallbackUrl: 'https://www.seabank.co.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'BLU',
    category: 'bank',
    columnNumber: 15,
    label: 'Blu BCA Digital',
    shortLabel: 'BLU BCA DIGITAL',
    saveButtonText: 'SIMPAN NOMOR BLU',
    openButtonText: 'BUKA BLU',
    inputLabel: 'Ketik Nomor Rekening Blu BCA Digital + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 000xxxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik Rekening Blu',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'bluNumber',
    ownerField: 'bluOwnerName',
    updatedField: 'bluUpdatedAt',
    bgHex: '#009B97',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;package=com.bcadigital.blu;S.browser_fallback_url=https://blubybcadigital.id;end',
    httpsFallbackUrl: 'https://blubybcadigital.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'BNI',
    category: 'bank',
    columnNumber: 16,
    label: 'BNI Mobile / BNI',
    shortLabel: 'BNI',
    saveButtonText: 'SIMPAN NOMOR BNI',
    openButtonText: 'BUKA BNI',
    inputLabel: 'Ketik Nomor Rekening BNI + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 0123456789',
    ownerLabel: 'Atas Nama Pemilik Rekening BNI',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'bniNumber',
    ownerField: 'bniOwnerName',
    updatedField: 'bniUpdatedAt',
    bgHex: '#F15A22',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;scheme=bnimobile;package=src.com.bni;S.browser_fallback_url=https://ibank.bni.co.id;end',
    httpsFallbackUrl: 'https://ibank.bni.co.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'MANDIRI',
    category: 'bank',
    columnNumber: 17,
    label: "Livin' by Mandiri",
    shortLabel: 'MANDIRI',
    saveButtonText: 'SIMPAN NOMOR MANDIRI',
    openButtonText: 'BUKA MANDIRI',
    inputLabel: 'Ketik Nomor Rekening Bank Mandiri + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 11200xxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik Rekening Mandiri',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'mandiriNumber',
    ownerField: 'mandiriOwnerName',
    updatedField: 'mandiriUpdatedAt',
    bgHex: '#003D79',
    textHex: '#FFCB05',
    intentUrl:
      'intent://#Intent;scheme=livin;package=id.bmri.livin;S.browser_fallback_url=https://www.bankmandiri.co.id;end',
    httpsFallbackUrl: 'https://www.bankmandiri.co.id',
    supportsDirectLaunch: true,
  },
  {
    id: 'BSI',
    category: 'bank',
    columnNumber: 18,
    label: 'BSI Mobile',
    shortLabel: 'BSI',
    saveButtonText: 'SIMPAN NOMOR BSI',
    openButtonText: 'BUKA BSI',
    inputLabel: 'Ketik Nomor Rekening BSI (Bank Syariah Indonesia) + Atas Nama Pemilik',
    numberPlaceholder: 'Contoh: 700xxxxxxxx',
    ownerLabel: 'Atas Nama Pemilik Rekening BSI',
    ownerPlaceholder: 'Contoh: Ahmad Santoso',
    numberField: 'bsiNumber',
    ownerField: 'bsiOwnerName',
    updatedField: 'bsiUpdatedAt',
    bgHex: '#00A39D',
    textHex: '#FFFFFF',
    intentUrl:
      'intent://#Intent;scheme=bsimobile;package=com.bsm.activity2;S.browser_fallback_url=https://www.bankbsi.co.id;end',
    httpsFallbackUrl: 'https://www.bankbsi.co.id',
    supportsDirectLaunch: true,
  },
];

export async function copyPlainText(value: string): Promise<boolean> {
  const clean = value.trim();
  if (!clean) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(clean);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = clean;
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

export async function launchCustomerPaymentDeepLink(
  provider: DriverPaymentProviderMeta,
  accountNumber: string,
  onFeedback: (msg: string) => void,
): Promise<void> {
  const cleanNumber = accountNumber.trim();
  if (cleanNumber) {
    await copyPlainText(cleanNumber);
  }

  const fallbackToast = cleanNumber
    ? `Nomor disalin (${cleanNumber}), silakan paste di aplikasi E-wallet / M-Banking kamu`
    : 'Nomor disalin, silakan paste di aplikasi E-wallet / M-Banking kamu';

  if (!provider.supportsDirectLaunch) {
    onFeedback(fallbackToast);
    return;
  }

  let appOpened = false;
  const onHide = () => {
    if (document.hidden) appOpened = true;
  };
  const onBlur = () => {
    appOpened = true;
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('blur', onBlur);

  if (provider.id === 'BRIMO') {
    try {
      const a = document.createElement('a');
      a.href = 'brimo://';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // handled by fallback timer
    }
    window.setTimeout(() => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', onBlur);
      if (!appOpened) {
        onFeedback(fallbackToast);
      }
    }, 2000);
    return;
  }

  if (provider.id === 'DANA') {
    try {
      window.location.href =
        'intent://link.dana.id#Intent;scheme=https;package=id.dana;S.browser_fallback_url=https://link.dana.id;end';
    } catch {
      // handled by fallback timer
    }
    window.setTimeout(() => {
      if (!appOpened) {
        try {
          window.location.href = 'https://link.dana.id';
        } catch {
          // ignore
        }
      }
    }, 800);
    window.setTimeout(() => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', onBlur);
      if (!appOpened) {
        onFeedback(fallbackToast);
      }
    }, 2400);
    return;
  }

  if (provider.intentUrl) {
    try {
      window.location.href = provider.intentUrl;
    } catch {
      // handled by fallback timer
    }
  }

  window.setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('blur', onBlur);
    if (!appOpened) {
      onFeedback(fallbackToast);
    }
  }, 2000);
}

const ADMIN_METHOD_TO_PROVIDER_ID: Record<string, string> = {
  BRI: 'BRIMO',
};

export async function launchPaymentAppById(
  methodId: string,
  accountNumber: string,
  onFeedback: (msg: string) => void,
  fallbackCustomUrl?: string,
): Promise<void> {
  const mappedId = ADMIN_METHOD_TO_PROVIDER_ID[methodId] || methodId;
  const provider = DRIVER_PAYMENT_PROVIDERS.find((p) => p.id === mappedId);
  if (provider) {
    await launchCustomerPaymentDeepLink(provider, accountNumber, onFeedback);
    return;
  }

  const cleanNumber = accountNumber.trim();
  if (cleanNumber) {
    await copyPlainText(cleanNumber);
  }
  const fallbackToast = cleanNumber
    ? `Nomor disalin (${cleanNumber}), silakan paste di aplikasi E-wallet / M-Banking kamu`
    : 'Nomor disalin, silakan paste di aplikasi E-wallet / M-Banking kamu';

  if (fallbackCustomUrl) {
    let appOpened = false;
    const onHide = () => {
      if (document.hidden) appOpened = true;
    };
    const onBlur = () => {
      appOpened = true;
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('blur', onBlur);
    try {
      const a = document.createElement('a');
      a.href = fallbackCustomUrl;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // handled by fallback timer
    }
    window.setTimeout(() => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', onBlur);
      if (!appOpened) {
        onFeedback(fallbackToast);
      }
    }, 2000);
    return;
  }

  onFeedback(fallbackToast);
}

export const GUIDE_BOOK_COVER_TITLE =
  'BACA BUKU PANDUAN & PERINGATAN DARI MUBA DELIVERY FOOD SEBELUM ORDER';

export const GUIDE_BOOK_DEFAULT_CONTENT_TEXT = `SELAMAT DATANG DI APLIKASI MUBA DELIVERY FOOD

PANDUAN PEMBAYARAN & PERINGATAN KEAMANAN:

1. Pilihan Metode Pembayaran:
- COD (Bayar Tunai): Bayar tunai langsung ke driver saat orderan tiba di rumah kamu.
- QRIS / E-Wallet Driver: Bayar via QRIS atau nomor e-wallet / bank (DANA, OVO, GoPay, ShopeePay, LinkAja, KasPro, Jago, BRI, BCA, SeaBank, Blu, dll) milik driver yang menerima orderan kamu.

2. PERINGATAN PENTING:
- Data QRIS dan nomor e-wallet yang muncul adalah milik DRIVER yang sedang mengantar pesanan kamu saat itu (bukan milik orang lain / bukan nomor acak).
- SELALU CEK NAMA PEMILIK REKENING / QRIS sebelum transfer. Pastikan nama pemilik sama dengan nama driver pengantar kamu.
- Jangan transfer ke nomor lain yang dikirim lewat chat pribadi yang berbeda dari data resmi di aplikasi.
- Simpan bukti transfer kamu sampai pesanan selesai diterima.
- Setelah pilih metode bayar di bawah ini, WAJIB klik SIMPAN terlebih dahulu sebelum tekan PESAN SEKARANG.

Terima kasih telah menggunakan MUBA Delivery Food. Semoga pesanan cepat sampai dan berkah selalu!`;

export const GUIDE_BOOK_DEFAULT_COVER_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 220" fill="none">
    <rect x="14" y="10" width="152" height="200" rx="16" fill="#0F766E"/>
    <rect x="14" y="10" width="24" height="200" rx="8" fill="#115E59"/>
    <rect x="44" y="24" width="108" height="172" rx="10" fill="#14B8A6" stroke="#99F6E4" stroke-width="2.5"/>
    <circle cx="98" cy="78" r="28" fill="#FFFFFF" fill-opacity="0.96"/>
    <path d="M84 78c0-7.7 6.3-14 14-14s14 6.3 14 14v12H84V78Z" fill="#0D9488"/>
    <path d="M98 60v6M82 95h32" stroke="#0F766E" stroke-width="4" stroke-linecap="round"/>
    <rect x="60" y="122" width="76" height="8" rx="4" fill="#CCFBF1"/>
    <rect x="68" y="138" width="60" height="6" rx="3" fill="#99F6E4"/>
    <rect x="74" y="152" width="48" height="6" rx="3" fill="#99F6E4"/>
  </svg>`,
)}`;
