import React from 'react';

export const INDONESIAN_BANK_LIST: string[] = [
  'BRI',
  'BNI',
  'BCA',
  'MANDIRI',
  'SUMSEL BABEL',
  'BSI (Bank Syariah Indonesia)',
  'BTPN',
  'SINARMAS',
  'MEGA',
  'CIMB NIAGA',
  'DANAMON',
  'PERMATA',
  'BTN',
  'OCBC NISP',
  'PANIN BANK',
  'MAYBANK INDONESIA',
  'BANK MUAMALAT',
  'KB BANK (BUKOPIN)',
  'SEABANK',
  'BANK JAGO',
  'BANK NEO COMMERCE (BNC)',
  'BLU BY BCA DIGITAL',
  'ALLO BANK',
  'JENIUS (SMBC / BTPN)',
  'BANK DKI',
  'BANK BJB',
  'BANK JATENG',
  'BANK JATIM',
  'BANK NAGARI',
  'BANK RIAU KEPRI SYARIAH',
  'BANK LAMPUNG',
  'BANK BENGKULU',
  'BANK JAMBI',
  'BANK SUMUT',
  'BANK ACEH SYARIAH',
  'BANK KALBAR',
  'BANK KALSEL',
  'BANK KALTENG',
  'BANK KALTIMTARA',
  'BANK SULSELBAR',
  'BANK SULTENG',
  'BANK SULTRA',
  'BANK SULUTGO',
  'BANK NTB SYARIAH',
  'BANK NTT',
  'BANK BALI (BPD BALI)',
  'BANK MALUKU MALUT',
  'BANK PAPUA',
  'BCA SYARIAH',
  'BTPN SYARIAH',
  'BANK ALADIN SYARIAH',
  'BANK MEGA SYARIAH',
  'BANK BJB SYARIAH',
  'BANK JAGO SYARIAH',
  'BANK MESTIKA DHARMA',
  'BANK INA PERDANA',
  'BANK MAYAPADA',
  'BANK NOBU',
  'BANK VICTORIA',
  'BANK SAHABAT SAMPOERNA',
  'BANK BUMI ARTA',
  'BANK GANESHA',
  'BANK MASPION',
  'KROM BANK INDONESIA',
  'SUPERBANK INDONESIA',
  'CITIBANK INDONESIA',
  'HSBC INDONESIA',
  'UOB INDONESIA',
  'DBS INDONESIA',
  'STANDARD CHARTERED',
  'SHINHAN BANK INDONESIA',
  'BANK WOORI SAUDARA',
  'HANA BANK (LINE BANK)',
  'IBK INDONESIA',
];

export interface EwalletItemInfo {
  id: string;
  name: string;
  bgHex: string;
  textHex: string;
  borderHex: string;
  shortMark: string;
  subtitle: string;
}

export const EWALLET_CATALOG: EwalletItemInfo[] = [
  {
    id: 'DANA',
    name: 'DANA',
    bgHex: '#118EEA',
    textHex: '#FFFFFF',
    borderHex: '#0D74C0',
    shortMark: 'DANA',
    subtitle: 'Dompet Digital Biru',
  },
  {
    id: 'OVO',
    name: 'OVO',
    bgHex: '#4C3494',
    textHex: '#FFFFFF',
    borderHex: '#3B2678',
    shortMark: 'OVO',
    subtitle: 'E-Wallet Ungu',
  },
  {
    id: 'GOPAY',
    name: 'GOPAY',
    bgHex: '#00AED6',
    textHex: '#FFFFFF',
    borderHex: '#008EB0',
    shortMark: 'GP',
    subtitle: 'Dompet Gojek',
  },
  {
    id: 'LINKAJA',
    name: 'LINKAJA',
    bgHex: '#E82529',
    textHex: '#FFFFFF',
    borderHex: '#B91C1F',
    shortMark: 'LA',
    subtitle: 'LinkAja Merah',
  },
  {
    id: 'KASPRO',
    name: 'KASPRO',
    bgHex: '#0D9488',
    textHex: '#FFFFFF',
    borderHex: '#0F766E',
    shortMark: 'KP',
    subtitle: 'KasPro Digital',
  },
  {
    id: 'SHOPEEPAY',
    name: 'SHOPEEPAY',
    bgHex: '#EE4D2D',
    textHex: '#FFFFFF',
    borderHex: '#C5371B',
    shortMark: 'SP',
    subtitle: 'ShopeePay Oranye',
  },
  {
    id: 'I.SAKU',
    name: 'I.SAKU',
    bgHex: '#005EB8',
    textHex: '#FFFFFF',
    borderHex: '#00468A',
    shortMark: 'iS',
    subtitle: 'Dompet Indomaret',
  },
  {
    id: 'SAKUKU',
    name: 'SAKUKU',
    bgHex: '#0066AE',
    textHex: '#FFFFFF',
    borderHex: '#004E85',
    shortMark: 'SK',
    subtitle: 'Sakuku BCA',
  },
  {
    id: 'ASTRAPAY',
    name: 'ASTRAPAY',
    bgHex: '#00529C',
    textHex: '#FFFFFF',
    borderHex: '#003D75',
    shortMark: 'AP',
    subtitle: 'AstraPay Digital',
  },
  {
    id: 'DOKU',
    name: 'DOKU',
    bgHex: '#D9232E',
    textHex: '#FFFFFF',
    borderHex: '#A61821',
    shortMark: 'DK',
    subtitle: 'DOKU Wallet',
  },
  {
    id: 'MOTIONPAY',
    name: 'MOTIONPAY',
    bgHex: '#1D4ED8',
    textHex: '#FFFFFF',
    borderHex: '#1E40AF',
    shortMark: 'MP',
    subtitle: 'MotionPay MNC',
  },
  {
    id: 'VIRGO',
    name: 'VIRGO',
    bgHex: '#16A34A',
    textHex: '#FFFFFF',
    borderHex: '#15803D',
    shortMark: 'VG',
    subtitle: 'Virgo E-Money',
  },
  {
    id: 'FLIP',
    name: 'FLIP',
    bgHex: '#FD6542',
    textHex: '#FFFFFF',
    borderHex: '#D84B2A',
    shortMark: 'FL',
    subtitle: 'Flip Transfer',
  },
  {
    id: 'PAYTREN',
    name: 'PAYTREN',
    bgHex: '#0284C7',
    textHex: '#FFFFFF',
    borderHex: '#0369A1',
    shortMark: 'PT',
    subtitle: 'PayTren Syariah',
  },
  {
    id: 'OCTO MOBILE',
    name: 'OCTO MOBILE',
    bgHex: '#790008',
    textHex: '#FFFFFF',
    borderHex: '#590006',
    shortMark: 'OM',
    subtitle: 'OCTO Mobile CIMB',
  },
  {
    id: 'TRUEMONEY',
    name: 'TRUEMONEY',
    bgHex: '#F97316',
    textHex: '#FFFFFF',
    borderHex: '#C2410C',
    shortMark: 'TM',
    subtitle: 'TrueMoney Indonesia',
  },
];

export function findEwalletInfo(name: string): EwalletItemInfo | undefined {
  const normalized = name.trim().toUpperCase();
  if (!normalized) return undefined;
  return EWALLET_CATALOG.find(
    (item) =>
      item.id.toUpperCase() === normalized ||
      item.name.toUpperCase() === normalized,
  );
}

interface EwalletBadgeLogoProps {
  name: string;
  size?: 'sm' | 'md';
}

export const EwalletBadgeLogo: React.FC<EwalletBadgeLogoProps> = ({
  name,
  size = 'md',
}) => {
  const info = findEwalletInfo(name);
  const bg = info?.bgHex ?? '#0F766E';
  const fg = info?.textHex ?? '#FFFFFF';
  const mark = info?.shortMark ?? (name.trim().slice(0, 2).toUpperCase() || 'EW');
  const boxClass =
    size === 'sm'
      ? 'w-7 h-7 text-[10px] rounded-lg'
      : 'w-9 h-9 text-xs rounded-xl';

  return (
    <span
      className={`${boxClass} inline-flex items-center justify-center font-black tracking-tight shrink-0 shadow-xs border border-black/10 select-none`}
      style={{backgroundColor: bg, color: fg}}
      aria-hidden="true"
    >
      {info?.id === 'OVO' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="3.2" />
        </svg>
      ) : info?.id === 'DANA' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <path
            d="M4 11c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M4 15.5c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.8"
          />
        </svg>
      ) : info?.id === 'GOPAY' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <rect
            x="4"
            y="6"
            width="16"
            height="12"
            rx="3.5"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <circle cx="15.5" cy="12" r="1.8" fill="currentColor" />
        </svg>
      ) : info?.id === 'SHOPEEPAY' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <path
            d="M6 9h12l-1 10H7L6 9Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M9 9a3 3 0 0 1 6 0"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      ) : info?.id === 'LINKAJA' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <path
            d="M8 7v10h4m4-10-4 10h5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : info?.id === 'KASPRO' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <path
            d="M7 6v12M16 6l-7 6 7 6"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <span>{mark}</span>
      )}
    </span>
  );
};
