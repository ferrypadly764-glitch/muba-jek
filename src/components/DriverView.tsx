import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpCircle,
  Banknote,
  BellRing,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  FileText,
  History,
  ImagePlus,
  Landmark,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Navigation,
  Power,
  QrCode,
  Receipt,
  Save,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Truck,
  Unlock,
  Upload,
  User,
  Utensils,
  Video,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreWriteQuotaTripped,
  OperationType,
} from '../firebase';
import {
  ADMIN_PAYMENT_METHODS,
  DRIVER_PACKAGE_CATALOG,
  getPackageOptionById,
  isDriverPackageUnlocked,
  isPriorityDriverActive,
  resolvePhotoSrcFromSecondFirestore,
  sanitizePatokanText,
  saveDriverEwalletFieldToFirestore,
  saveDriverQrisToFirestore,
} from '../services/firebaseService';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';
import {
  copyPlainText,
  DRIVER_PAYMENT_PROVIDERS,
  DriverPaymentProviderMeta,
  launchPaymentAppById,
} from '../utils/driverPaymentCatalog';
import {
  playNotificationSound,
  vibrate,
} from '../utils/notificationAlerts';
import {
  ActiveOrder,
  AdminPaymentMethodId,
  DriverFinanceProfile,
  DriverPackageId,
  DriverPackageOption,
  DriverProfile,
  DriverTopupProof,
  DriverWallet,
  DriverWalletRequest,
  LatLng,
  LocationPoint,
  OrderDispatchInfo,
  OrderStatus,
  PaymentNumbersSettings,
  RegisteredDriverAccount,
} from '../types/muba';
import {
  DELIVERY_STEPS_1_TO_9,
  getDeliveryStepNumber,
  recordOrderStepTime,
  resolveOrderStepTimes,
} from '../utils/deliverySteps';
import {
  isItemCustomerManual,
  isItemDriverEditable,
  isItemMenyusul,
  resolveItemPriceStatus,
} from '../utils/manualItemPricing';
import {
  AppInstallAndSharePanel,
  AppInstallSharePanelProps,
} from './AppInstallAndSharePanel';
import {
  EWALLET_CATALOG,
  EwalletBadgeLogo,
  INDONESIAN_BANK_LIST,
} from './FinancialLogoCatalog';
import {LiveDeliveryMap} from './LiveDeliveryMap';
import {MUBA_LOGO_SRC} from './MubaLogo';
import {NavigationActionButtons} from './NavigationActionButtons';
import {ResolvedPhotoImg} from './ResolvedPhotoImg';

type DriverSubTab = 'orders' | 'wallet' | 'history' | 'profile';

interface DriverViewProps {
  driver: DriverProfile;
  driverAccount?: RegisteredDriverAccount | null;
  driverFinanceProfile?: DriverFinanceProfile | null;
  driverWalletRequests?: DriverWalletRequest[];
  wallet: DriverWallet;
  driverHistory: ActiveOrder[];
  activeOrder: ActiveOrder | null;
  dispatchInfo?: OrderDispatchInfo | null;
  pendingPriorityNotice?: string | null;
  driverOrderError?: string | null;
  onClearDriverOrderError?: () => void;
  pickupLocation: LocationPoint;
  dropoffLocation: LocationPoint;
  routePath: LatLng[];
  routeDistanceKm: number;
  routeEtaMinutes: number;
  isCalculatingRoute?: boolean;
  routeError?: string | null;
  driverToWarungKm?: number | null;
  driverToCustomerKm?: number | null;
  gpsError?: string | null;
  unreadMessages: number;
  soundEnabled?: boolean;
  vibrateEnabled?: boolean;
  isTogglingOnline?: boolean;
  onToggleOnline: () => void;
  onAcceptOrder: () => void;
  onRejectOrder: () => void;
  onUpdateOrderStatus: (status: OrderStatus, orderId?: string) => Promise<void> | void;
  onUpdateOrderItemPrice?: (
    orderId: string,
    foodId: string,
    manualPrice: number,
  ) => Promise<void> | void;
  onWithdrawBalance: (
    amount: number,
    bankName: string,
    accountNumber: string,
  ) => void;
  onSubmitWalletRequest?: (params: {
    type: 'topup' | 'withdraw';
    amount: number;
    bankName: string;
    bankAccountNumber: string;
    bankAccountHolder: string;
    ewalletName: string;
    ewalletNumber: string;
    ewalletHolder: string;
  }) => Promise<void>;
  onUpdateDriverPhotos?: (files: {
    motorFile?: File | null;
    selfieFile?: File | null;
    simCFile?: File | null;
  }) => Promise<{failedKinds: string[]}>;
  onOpenReceipt: (order: ActiveOrder) => void;
  onOpenChat: () => void;
  onOpenVideoCall: () => void;
  onOpenFullscreenGps: () => void;
  onLogout?: () => void;
  welcomeMessage?: string | null;
  onDismissWelcome?: () => void;
  appInstallShareProps: AppInstallSharePanelProps;
  paymentNumbers?: PaymentNumbersSettings | null;
  driverTopupProofs?: DriverTopupProof[];
  onSubmitPackageTopupProof?: (params: {
    packageOption: DriverPackageOption;
    paymentMethod: AdminPaymentMethodId;
    targetNumberSnapshot: string;
    file: File;
  }) => Promise<void>;
  driverWaitingOrders?: ActiveOrder[];
  driverOngoingOrders?: ActiveOrder[];
  selectedPriorityOrderId?: string | null;
  onSelectPriorityOrder?: (orderId: string) => void;
  onAcceptSpecificOrder?: (orderId: string) => void;
  onRejectSpecificOrder?: (orderId: string) => void;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export const DriverView: React.FC<DriverViewProps> = ({
  driver,
  driverAccount,
  driverFinanceProfile = null,
  driverWalletRequests = [],
  wallet,
  driverHistory,
  activeOrder,
  dispatchInfo = null,
  pendingPriorityNotice = null,
  driverOrderError = null,
  onClearDriverOrderError,
  pickupLocation,
  dropoffLocation,
  routePath,
  routeDistanceKm,
  routeEtaMinutes,
  isCalculatingRoute = false,
  routeError = null,
  driverToWarungKm = null,
  driverToCustomerKm = null,
  gpsError = null,
  unreadMessages,
  soundEnabled = true,
  vibrateEnabled = true,
  isTogglingOnline = false,
  onToggleOnline,
  onAcceptOrder,
  onRejectOrder,
  onUpdateOrderStatus,
  onUpdateOrderItemPrice,
  onWithdrawBalance,
  onSubmitWalletRequest,
  onUpdateDriverPhotos,
  onOpenReceipt,
  onOpenChat,
  onOpenVideoCall,
  onOpenFullscreenGps,
  onLogout,
  welcomeMessage,
  onDismissWelcome,
  appInstallShareProps,
  paymentNumbers = null,
  driverTopupProofs = [],
  onSubmitPackageTopupProof,
  driverWaitingOrders = [],
  driverOngoingOrders = [],
  selectedPriorityOrderId = null,
  onSelectPriorityOrder,
  onAcceptSpecificOrder,
  onRejectSpecificOrder,
}) => {
  const [subTab, setSubTab] = useState<DriverSubTab>('orders');
  const [withdrawAmount, setWithdrawAmount] = useState('50000');
  const [bankName, setBankName] = useState(
    driverFinanceProfile?.bankName || 'BRI',
  );
  const [accountNumber, setAccountNumber] = useState(
    driverFinanceProfile?.bankAccountNumber || '',
  );
  const [accountHolder, setAccountHolder] = useState(
    driverFinanceProfile?.bankAccountHolder || '',
  );
  const [ewalletName, setEwalletName] = useState(
    driverFinanceProfile?.ewalletName || '',
  );
  const [ewalletNumber, setEwalletNumber] = useState(
    driverFinanceProfile?.ewalletNumber || '',
  );
  const [ewalletHolder, setEwalletHolder] = useState(
    driverFinanceProfile?.ewalletHolder || '',
  );
  const [topUpAmount, setTopUpAmount] = useState('50000');
  const [topUpFeedback, setTopUpFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isSubmittingTopUp, setIsSubmittingTopUp] = useState(false);
  const [isSubmittingWithdraw, setIsSubmittingWithdraw] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [driverPriceDrafts, setDriverPriceDrafts] = useState<
    Record<string, string>
  >({});
  const [driverPriceErrors, setDriverPriceErrors] = useState<
    Record<string, string | null>
  >({});
  const [savingPriceFoodId, setSavingPriceFoodId] = useState<string | null>(
    null,
  );
  const [updatingStep, setUpdatingStep] = useState<OrderStatus | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [reuploadMotorFile, setReuploadMotorFile] = useState<File | null>(null);
  const [reuploadSelfieFile, setReuploadSelfieFile] = useState<File | null>(
    null,
  );
  const [reuploadSimCFile, setReuploadSimCFile] = useState<File | null>(null);
  const [localMotorPreview, setLocalMotorPreview] = useState('');
  const [localSelfiePreview, setLocalSelfiePreview] = useState('');
  const [localSimCPreview, setLocalSimCPreview] = useState('');
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // --- STATE PAKET LANGGANAN + TOP UP DEEP LINK + UPLOAD BUKTI ---
  const [selectedPackageId, setSelectedPackageId] =
    useState<DriverPackageId>('GEMINI');
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<AdminPaymentMethodId>('DANA');
  const [copiedMethodFeedback, setCopiedMethodFeedback] =
    useState<AdminPaymentMethodId | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState('');
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const [proofFeedback, setProofFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showTopUpPackagesSection, setShowTopUpPackagesSection] =
    useState(true);
  const [deepLinkToast, setDeepLinkToast] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);
  const [proofModalPreview, setProofModalPreview] = useState<{
    title: string;
    url: string;
  } | null>(null);

  const resolvedHeaderDriverPhotoUrl = useResolvedPhotoUrl(driver.photoUrl);
  const resolvedSavedMotorUrl = useResolvedPhotoUrl(
    driverAccount?.motorPhotoUrl,
  );
  const resolvedSavedSelfieUrl = useResolvedPhotoUrl(
    driverAccount?.selfiePhotoUrl,
  );
  const resolvedSavedSimCUrl = useResolvedPhotoUrl(
    driverAccount?.simCPhotoUrl,
  );
  const resolvedSavedQrisUrl = useResolvedPhotoUrl(
    driverAccount?.driverQrisImageUrl,
  );

  // --- STATE UPLOAD DATA TRANSAKSI PER-DRIVER (KOLOM 1 QRIS + KOLOM 2..15 E-WALLET/BANK) ---
  const [showDriverTxUploadSection, setShowDriverTxUploadSection] =
    useState(true);
  const [qrisFile, setQrisFile] = useState<File | null>(null);
  const [qrisPreviewUrl, setQrisPreviewUrl] = useState('');
  const [qrisOwnerName, setQrisOwnerName] = useState(
    driverAccount?.driverQrisOwnerName || '',
  );
  const [isSavingQris, setIsSavingQris] = useState(false);
  const [qrisFeedback, setQrisFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [providerDrafts, setProviderDrafts] = useState<
    Record<string, {number: string; ownerName: string}>
  >(() => {
    const initial: Record<string, {number: string; ownerName: string}> = {};
    DRIVER_PAYMENT_PROVIDERS.forEach((p) => {
      initial[p.id] = {
        number: String(driverAccount?.[p.numberField] || ''),
        ownerName: String(driverAccount?.[p.ownerField] || ''),
      };
    });
    return initial;
  });
  const dirtyProviderKeysRef = useRef<Set<string>>(new Set());
  const dirtyQrisOwnerRef = useRef(false);
  const [savingProviderId, setSavingProviderId] = useState<string | null>(null);
  const [copiedProviderId, setCopiedProviderId] = useState<string | null>(null);
  const [providerFeedback, setProviderFeedback] = useState<
    Record<string, {type: 'success' | 'error'; text: string}>
  >({});
  const [driverTxToast, setDriverTxToast] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const showDriverTxToast = (type: 'success' | 'error', text: string) => {
    setDriverTxToast({type, text});
    window.setTimeout(() => {
      setDriverTxToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const showDeepLinkToast = (type: 'info' | 'error', text: string) => {
    setDeepLinkToast({type, text});
    window.setTimeout(() => {
      setDeepLinkToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const isGoOnlineUnlocked = useMemo(
    () => isDriverPackageUnlocked(driverAccount, nowMs),
    [driverAccount, nowMs],
  );
  const isPriorityActive = useMemo(
    () => isPriorityDriverActive(driverAccount, nowMs),
    [driverAccount, nowMs],
  );
  const activePackageOption = useMemo(
    () => getPackageOptionById(driverAccount?.activePackage),
    [driverAccount?.activePackage],
  );
  const selectedPackageOption = useMemo(
    () =>
      DRIVER_PACKAGE_CATALOG.find((p) => p.id === selectedPackageId) ||
      DRIVER_PACKAGE_CATALOG[0],
    [selectedPackageId],
  );

  const packageRemainingLabel = useMemo(() => {
    if (!isGoOnlineUnlocked || !driverAccount?.packageExpiredAtMs) return '';
    const diffMs = Math.max(0, driverAccount.packageExpiredAtMs - nowMs);
    const totalSeconds = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (days > 0) {
      return `${days} Hari ${hours} Jam ${mins} Menit`;
    }
    return `${String(hours).padStart(2, '0')}j ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}d`;
  }, [isGoOnlineUnlocked, driverAccount?.packageExpiredAtMs, nowMs]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  useEffect(() => {
    return () => {
      if (localMotorPreview) URL.revokeObjectURL(localMotorPreview);
    };
  }, [localMotorPreview]);

  useEffect(() => {
    return () => {
      if (localSelfiePreview) URL.revokeObjectURL(localSelfiePreview);
    };
  }, [localSelfiePreview]);

  useEffect(() => {
    return () => {
      if (localSimCPreview) URL.revokeObjectURL(localSimCPreview);
    };
  }, [localSimCPreview]);

  useEffect(() => {
    return () => {
      if (qrisPreviewUrl) URL.revokeObjectURL(qrisPreviewUrl);
    };
  }, [qrisPreviewUrl]);

  useEffect(() => {
    if (!driverAccount) return;
    if (!dirtyQrisOwnerRef.current) {
      setQrisOwnerName(driverAccount.driverQrisOwnerName || '');
    }
    setProviderDrafts((prev) => {
      const next = {...prev};
      DRIVER_PAYMENT_PROVIDERS.forEach((p) => {
        if (!dirtyProviderKeysRef.current.has(p.id)) {
          next[p.id] = {
            number: String(driverAccount[p.numberField] || ''),
            ownerName: String(driverAccount[p.ownerField] || ''),
          };
        }
      });
      return next;
    });
  }, [driverAccount]);

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  const handleSaveManualPrice = async (orderId: string, foodId: string) => {
    const rawDraft = driverPriceDrafts[foodId] ?? '';
    const cleaned = Number(rawDraft.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(cleaned) || cleaned <= 0) {
      setDriverPriceErrors((prev) => ({
        ...prev,
        [foodId]: 'Isi harga dulu bro',
      }));
      return;
    }
    if (!onUpdateOrderItemPrice) return;
    setSavingPriceFoodId(foodId);
    setDriverPriceErrors((prev) => ({...prev, [foodId]: null}));
    try {
      await onUpdateOrderItemPrice(orderId, foodId, cleaned);
      setEditingFoodId((curr) => (curr === foodId ? null : curr));
      setDriverPriceDrafts((prev) => {
        const next = {...prev};
        delete next[foodId];
        return next;
      });
    } catch (err) {
      setDriverPriceErrors((prev) => ({
        ...prev,
        [foodId]:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan harga dari Driver ke Firestore. Coba lagi.',
      }));
    } finally {
      setSavingPriceFoodId(null);
    }
  };

  const displayPickup = activeOrder?.pickupLocation ?? pickupLocation;
  const displayDropoff = activeOrder?.dropoffLocation ?? dropoffLocation;

  const isWaitingDecision =
    driver.isOnline &&
    activeOrder &&
    activeOrder.status === OrderStatus.MENUNGGU_DRIVER;
  const isOngoingOrder =
    activeOrder &&
    activeOrder.driverAccepted &&
    activeOrder.status !== OrderStatus.DITOLAK;
  const hasActiveOrder = Boolean(
    activeOrder &&
      activeOrder.status !== OrderStatus.DITOLAK &&
      activeOrder.status !== OrderStatus.SELESAI,
  );

  useEffect(() => {
    if (
      activeOrder?.id &&
      activeOrder.status !== OrderStatus.MENUNGGU_DRIVER &&
      activeOrder.status !== OrderStatus.DITOLAK
    ) {
      recordOrderStepTime(
        activeOrder.id,
        activeOrder.status,
        activeOrder.updatedAtLabel,
      );
    }
  }, [activeOrder?.id, activeOrder?.status, activeOrder?.updatedAtLabel]);

  const handleStepClick = async (nextStatus: OrderStatus) => {
    if (!activeOrder || updatingStep) return;
    onClearDriverOrderError?.();
    setUpdatingStep(nextStatus);
    try {
      await onUpdateOrderStatus(nextStatus, activeOrder.id);
    } finally {
      setUpdatingStep(null);
    }
  };

  const driverMapContainerRef = useRef<HTMLDivElement | null>(null);
  const [liveOrderPatokan, setLiveOrderPatokan] = useState<{
    orderId: string;
    warung: string;
    alamat: string;
  } | null>(null);
  const [patokanAlertBanner, setPatokanAlertBanner] = useState<{
    orderId: string;
    warungBaru: string;
    alamatBaru: string;
  } | null>(null);
  const prevSeenPatokanRef = useRef<{
    orderId: string;
    warung: string;
    alamat: string;
  } | null>(null);

  // Listener Firestore Real-Time onSnapshot khusus patokan order aktif (dibersihkan saat unmount / order selesai)
  useEffect(() => {
    const orderId = activeOrder?.id || '';
    if (!orderId || !auth.currentUser) {
      setLiveOrderPatokan(null);
      prevSeenPatokanRef.current = null;
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'orders', orderId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const warung = data.patokanWarungDetail
          ? sanitizePatokanText(String(data.patokanWarungDetail))
          : '';
        const alamat = data.patokanAlamatPemesananDetail
          ? sanitizePatokanText(String(data.patokanAlamatPemesananDetail))
          : '';
        setLiveOrderPatokan({
          orderId,
          warung,
          alamat,
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `orders/${orderId}`);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [activeOrder?.id]);

  const resolvedPatokanWarung =
    liveOrderPatokan && liveOrderPatokan.orderId === activeOrder?.id
      ? liveOrderPatokan.warung
      : activeOrder?.patokanWarungDetail || '';
  const resolvedPatokanAlamat =
    liveOrderPatokan && liveOrderPatokan.orderId === activeOrder?.id
      ? liveOrderPatokan.alamat
      : activeOrder?.patokanAlamatPemesananDetail || '';

  // Deteksi update patokan real-time dalam 1-3 detik + suara & getar + banner kuning
  useEffect(() => {
    const orderId = activeOrder?.id || '';
    if (!orderId || activeOrder?.status === OrderStatus.SELESAI) {
      setPatokanAlertBanner(null);
      return;
    }

    const prev = prevSeenPatokanRef.current;
    const isSameOrder = prev?.orderId === orderId;
    const changedWarung =
      resolvedPatokanWarung &&
      (!isSameOrder || prev.warung !== resolvedPatokanWarung)
        ? resolvedPatokanWarung
        : '';
    const changedAlamat =
      resolvedPatokanAlamat &&
      (!isSameOrder || prev.alamat !== resolvedPatokanAlamat)
        ? resolvedPatokanAlamat
        : '';

    prevSeenPatokanRef.current = {
      orderId,
      warung: resolvedPatokanWarung,
      alamat: resolvedPatokanAlamat,
    };

    if (changedWarung || changedAlamat) {
      setPatokanAlertBanner({
        orderId,
        warungBaru: changedWarung,
        alamatBaru: changedAlamat,
      });
      playNotificationSound('driver_new_order', soundEnabled);
      vibrate([260, 120, 260], vibrateEnabled);
    }
  }, [
    activeOrder?.id,
    activeOrder?.status,
    resolvedPatokanWarung,
    resolvedPatokanAlamat,
    soundEnabled,
    vibrateEnabled,
  ]);

  const handleScrollToDriverMap = () => {
    setSubTab('orders');
    setPatokanAlertBanner(null);
    window.setTimeout(() => {
      driverMapContainerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 100);
  };

  const renderPatokanReadOnlyCard = () => (
    <div className="bg-yellow-50 border-2 border-yellow-400 rounded-2xl p-4 space-y-2.5 text-xs sm:text-sm">
      <div className="flex items-center gap-2 border-b border-yellow-300 pb-2">
        <span aria-hidden="true" className="text-base">
          📍
        </span>
        <p className="font-display font-extrabold text-yellow-950 tracking-wide">
          PATOKAN DARI CUSTOMER - MUBA DELIVERY FOOD
        </p>
      </div>

      <div className="space-y-1 bg-white/80 border border-yellow-300 rounded-xl p-2.5">
        <p className="text-[11px] font-extrabold text-yellow-900">
          1. Patokan Detail Nama Warung / Tempat Pemesanan:
        </p>
        <p
          className={`font-semibold leading-relaxed break-words ${
            resolvedPatokanWarung
              ? 'text-slate-900'
              : 'text-slate-500 italic'
          }`}
        >
          {resolvedPatokanWarung || 'Customer belum isi patokan'}
        </p>
      </div>

      <div className="space-y-1 bg-white/80 border border-yellow-300 rounded-xl p-2.5">
        <p className="text-[11px] font-extrabold text-yellow-900">
          2. Patokan Detail Titik Alamat Pemesanan:
        </p>
        <p
          className={`font-semibold leading-relaxed break-words ${
            resolvedPatokanAlamat
              ? 'text-slate-900'
              : 'text-slate-500 italic'
          }`}
        >
          {resolvedPatokanAlamat || 'Customer belum isi patokan'}
        </p>
      </div>
    </div>
  );

  useEffect(() => {
    if (!driverFinanceProfile) return;
    if (driverFinanceProfile.bankName) {
      setBankName(driverFinanceProfile.bankName);
    }
    if (driverFinanceProfile.bankAccountNumber) {
      setAccountNumber(driverFinanceProfile.bankAccountNumber);
    }
    if (driverFinanceProfile.bankAccountHolder) {
      setAccountHolder(driverFinanceProfile.bankAccountHolder);
    }
    if (driverFinanceProfile.ewalletName) {
      setEwalletName(driverFinanceProfile.ewalletName);
    }
    if (driverFinanceProfile.ewalletNumber) {
      setEwalletNumber(driverFinanceProfile.ewalletNumber);
    }
    if (driverFinanceProfile.ewalletHolder) {
      setEwalletHolder(driverFinanceProfile.ewalletHolder);
    }
  }, [driverFinanceProfile]);

  const activeTopUpBanners = useMemo(
    () =>
      driverWalletRequests.filter(
        (r) =>
          r.type === 'topup' &&
          r.status === 'approved' &&
          r.approvedAtMs > 0 &&
          nowMs < r.approvedAtMs + TWENTY_FOUR_HOURS_MS,
      ),
    [driverWalletRequests, nowMs],
  );

  const activeWithdrawBanners = useMemo(
    () =>
      driverWalletRequests.filter(
        (r) =>
          r.type === 'withdraw' &&
          r.status === 'approved' &&
          r.approvedAtMs > 0 &&
          nowMs < r.approvedAtMs + TWENTY_FOUR_HOURS_MS,
      ),
    [driverWalletRequests, nowMs],
  );

  const hasActive24hBanner =
    activeTopUpBanners.length > 0 || activeWithdrawBanners.length > 0;

  useEffect(() => {
    if (!hasActive24hBanner && !isGoOnlineUnlocked) return;
    const intervalMs = isGoOnlineUnlocked ? 1000 : 30000;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [hasActive24hBanner, isGoOnlineUnlocked]);

  const getAdminNumberForMethod = (method: AdminPaymentMethodId): string => {
    if (!paymentNumbers) return '';
    switch (method) {
      case 'DANA':
        return paymentNumbers.dana.trim();
      case 'OVO':
        return paymentNumbers.ovo.trim();
      case 'SHOPEEPAY':
        return paymentNumbers.shopeepay.trim();
      case 'KASPRO':
        return paymentNumbers.kaspro.trim();
      case 'BRI':
        return paymentNumbers.bri.trim();
      case 'BCA':
        return paymentNumbers.bca.trim();
      case 'MANDIRI':
        return paymentNumbers.mandiri.trim();
      case 'SUMSEL_BABEL':
        return paymentNumbers.sumselBabel.trim();
      case 'BNI':
        return paymentNumbers.bni.trim();
      case 'BSI':
        return paymentNumbers.bsi.trim();
      case 'JAGO':
        return paymentNumbers.jago.trim();
      default:
        return '';
    }
  };

  const handleCopyAdminNumber = async (method: AdminPaymentMethodId) => {
    const num = getAdminNumberForMethod(method);
    if (!num) return;
    try {
      await navigator.clipboard.writeText(num);
      setCopiedMethodFeedback(method);
      window.setTimeout(() => setCopiedMethodFeedback(null), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = num;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedMethodFeedback(method);
      window.setTimeout(() => setCopiedMethodFeedback(null), 2500);
    }
  };

  const logDriverDeepLinkClick = async (
    action:
      | 'click_dana_app'
      | 'click_jago_app'
      | 'click_brimo_app'
      | 'click_nav_pickup'
      | 'click_nav_dropoff'
      | 'click_kaspro_app',
    navProvider?: 'google_maps' | 'waze',
  ): Promise<boolean> => {
    const currentDriverId = (
      driverAccount?.uid ||
      auth.currentUser?.uid ||
      ''
    ).trim();
    if (!currentDriverId) {
      showDeepLinkToast('error', 'Login driver tidak ditemukan');
      return false;
    }
    if (isFirestoreWriteQuotaTripped()) return true;

    const currentOrderId = activeOrder?.id || null;
    try {
      await addDoc(collection(db, 'driver_deeplink_clicks'), {
        driverId: currentDriverId,
        orderId: currentOrderId,
        action,
        platform: (navigator.userAgent || 'unknown').slice(0, 500),
        createdAt: serverTimestamp(),
      });
      if (action === 'click_nav_pickup' || action === 'click_nav_dropoff') {
        await addDoc(collection(db, 'driver_activities'), {
          orderId: currentOrderId || 'driver_navigation',
          driverId: currentDriverId,
          driverName:
            driverAccount?.fullName ||
            driver.fullName ||
            driver.name ||
            'Driver',
          driverPhone: driverAccount?.phone || driver.phone || '',
          action:
            navProvider === 'waze' ? 'driver_open_waze' : 'driver_open_maps',
          paymentMethod:
            activeOrder?.paymentMethod || activeOrder?.metodeBayar || 'COD',
          distanceKm: Number(activeOrder?.distanceKm || routeDistanceKm || 0),
          deliveryFee: Number(activeOrder?.deliveryFeeEstimate || 0),
          totalAmount: Number(activeOrder?.totalEstimate || 0),
          pickupLat: Number(displayPickup.coords.lat || 0),
          pickupLng: Number(displayPickup.coords.lng || 0),
          dropoffLat: Number(displayDropoff.coords.lat || 0),
          dropoffLng: Number(displayDropoff.coords.lng || 0),
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error('[DRIVER_DEEPLINK_LOG_ERR]', err);
    }
    return true;
  };

  const handleOpenDriverPaymentApp = async (method: AdminPaymentMethodId) => {
    const meta = ADMIN_PAYMENT_METHODS.find((m) => m.id === method);
    const targetNum = getAdminNumberForMethod(method);
    if (method === 'DANA') {
      const ok = await logDriverDeepLinkClick('click_dana_app');
      if (!ok) return;
    } else if (method === 'JAGO') {
      const ok = await logDriverDeepLinkClick('click_jago_app');
      if (!ok) return;
    } else if (method === 'BRI') {
      const ok = await logDriverDeepLinkClick('click_brimo_app');
      if (!ok) return;
    } else if (method === 'KASPRO') {
      const ok = await logDriverDeepLinkClick('click_kaspro_app');
      if (!ok) return;
    }
    if (targetNum) {
      setCopiedMethodFeedback(method);
      window.setTimeout(() => setCopiedMethodFeedback(null), 2500);
    }
    await launchPaymentAppById(
      method,
      targetNum,
      (msg) => showDeepLinkToast('info', msg),
      meta?.deepLinkUrl,
    );
  };

  const handleQuickLaunchWalletApp = async (
    method: 'DANA' | 'JAGO' | 'BRI' | 'KASPRO',
  ) => {
    const actionMap = {
      DANA: 'click_dana_app',
      JAGO: 'click_jago_app',
      BRI: 'click_brimo_app',
      KASPRO: 'click_kaspro_app',
    } as const;
    const ok = await logDriverDeepLinkClick(actionMap[method]);
    if (!ok) return;
    const ownNum =
      method === 'DANA'
        ? driverAccount?.danaNumber || ''
        : method === 'JAGO'
          ? driverAccount?.jagoNumber || ''
          : method === 'BRI'
            ? driverAccount?.brimoNumber || ''
            : driverAccount?.kasproNumber || '';
    await launchPaymentAppById(
      method,
      ownNum,
      (msg) => showDeepLinkToast('info', msg),
    );
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setProofFeedback(null);
    if (!file) {
      setProofFile(null);
      setProofPreviewUrl('');
      return;
    }
    const lower = file.name.toLowerCase();
    if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
      setProofFile(null);
      setProofPreviewUrl('');
      setProofFeedback({
        type: 'error',
        text: 'File PDF tidak didukung. Silakan upload foto bukti transfer dalam format JPG atau PNG.',
      });
      return;
    }
    const validType =
      file.type === 'image/jpeg' ||
      file.type === 'image/jpg' ||
      file.type === 'image/png' ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png');
    if (!validType) {
      setProofFeedback({
        type: 'error',
        text: 'Format file tidak didukung. Gunakan foto JPG, JPEG, atau PNG.',
      });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setProofFeedback({
        type: 'error',
        text: 'Ukuran file maksimal 15 MB.',
      });
      return;
    }
    setProofFile(file);
    setProofPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmitPackageProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitPackageTopupProof || isUploadingProof) return;
    setProofFeedback(null);

    const targetNumber = getAdminNumberForMethod(selectedPaymentMethod);
    if (!targetNumber) {
      setProofFeedback({
        type: 'error',
        text: `Nomor tujuan ${selectedPaymentMethod} belum diatur oleh Admin Utama. Silakan pilih metode lain yang sudah tersedia atau hubungi Admin.`,
      });
      return;
    }
    if (!proofFile) {
      setProofFeedback({
        type: 'error',
        text: 'Silakan pilih foto bukti transfer (JPG, JPEG, atau PNG) terlebih dahulu.',
      });
      return;
    }

    setIsUploadingProof(true);
    try {
      await onSubmitPackageTopupProof({
        packageOption: selectedPackageOption,
        paymentMethod: selectedPaymentMethod,
        targetNumberSnapshot: targetNumber,
        file: proofFile,
      });
      setProofFile(null);
      setProofPreviewUrl('');
      setProofFeedback({
        type: 'success',
        text: `Foto bukti transfer ${selectedPackageOption.name} (${selectedPaymentMethod}) berhasil dikompres (<=200 KB) & dikirim ke Admin! Menunggu persetujuan Admin Utama.`,
      });
    } catch (err) {
      setProofFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal mengirim bukti pembayaran ke Admin.',
      });
    } finally {
      setIsUploadingProof(false);
    }
  };

  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitWalletRequest || isSubmittingTopUp) return;
    setTopUpFeedback(null);
    const numeric = Number(topUpAmount.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(numeric) || numeric < 10000) {
      setTopUpFeedback({
        type: 'error',
        text: 'Nominal Top Up minimal Rp 10.000.',
      });
      return;
    }
    const hasBank = Boolean(
      bankName.trim() && accountNumber.trim() && accountHolder.trim(),
    );
    const hasEw = Boolean(
      ewalletName.trim() && ewalletNumber.trim() && ewalletHolder.trim(),
    );
    if (!hasBank && !hasEw) {
      setTopUpFeedback({
        type: 'error',
        text: 'Lengkapi minimal salah satu data Rekening Bank atau E-Wallet terlebih dahulu.',
      });
      return;
    }

    setIsSubmittingTopUp(true);
    try {
      await onSubmitWalletRequest({
        type: 'topup',
        amount: numeric,
        bankName,
        bankAccountNumber: accountNumber,
        bankAccountHolder: accountHolder,
        ewalletName,
        ewalletNumber,
        ewalletHolder,
      });
      setTopUpFeedback({
        type: 'success',
        text: `Permintaan Top Up ${formatRupiah(numeric)} berhasil dikirim ke Halaman Admin (menunggu ACC Admin).`,
      });
    } catch (err) {
      setTopUpFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal mengirim permintaan Top Up.',
      });
    } finally {
      setIsSubmittingTopUp(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingWithdraw) return;
    setWithdrawSuccess(null);
    setWithdrawError(null);

    const numeric = Number(withdrawAmount.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(numeric) || numeric <= 0 || numeric > wallet.balance) {
      setWithdrawError('Nominal tarik tunai tidak valid atau melebihi saldo.');
      return;
    }

    const hasBank = Boolean(
      bankName.trim() && accountNumber.trim() && accountHolder.trim(),
    );
    const hasEw = Boolean(
      ewalletName.trim() && ewalletNumber.trim() && ewalletHolder.trim(),
    );
    if (!hasBank && !hasEw) {
      setWithdrawError(
        'Lengkapi minimal salah satu tujuan pencairan (Nama Bank + No. Rek + Atas Nama ATAU E-Wallet + Nomor + Atas Nama).',
      );
      return;
    }

    setIsSubmittingWithdraw(true);
    try {
      if (onSubmitWalletRequest) {
        await onSubmitWalletRequest({
          type: 'withdraw',
          amount: numeric,
          bankName,
          bankAccountNumber: accountNumber,
          bankAccountHolder: accountHolder,
          ewalletName,
          ewalletNumber,
          ewalletHolder,
        });
      } else {
        onWithdrawBalance(
          numeric,
          bankName || ewalletName,
          accountNumber || ewalletNumber,
        );
      }
      setWithdrawSuccess(
        `Permintaan tarik tunai ${formatRupiah(numeric)} berhasil dikirim ke Admin Utama (menunggu ACC).`,
      );
    } catch (err) {
      setWithdrawError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim permintaan tarik tunai.',
      );
    } finally {
      setIsSubmittingWithdraw(false);
    }
  };

  const handleReuploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateDriverPhotos || isUploadingPhotos) return;
    if (!reuploadMotorFile && !reuploadSelfieFile && !reuploadSimCFile) {
      setPhotoFeedback({
        type: 'error',
        text: 'Pilih minimal 1 foto baru untuk disimpan ringkas di data driver.',
      });
      return;
    }
    setIsUploadingPhotos(true);
    setPhotoFeedback(null);
    try {
      const {failedKinds} = await onUpdateDriverPhotos({
        motorFile: reuploadMotorFile,
        selfieFile: reuploadSelfieFile,
        simCFile: reuploadSimCFile,
      });
      if (failedKinds.length > 0) {
        setPhotoFeedback({
          type: 'error',
          text: `Foto (${failedKinds.join(', ')}) terlalu besar untuk disimpan ringkas; foto tetap tampil sebagai preview lokal di HP Anda.`,
        });
      } else {
        setReuploadMotorFile(null);
        setReuploadSelfieFile(null);
        setReuploadSimCFile(null);
        setLocalMotorPreview('');
        setLocalSelfiePreview('');
        setLocalSimCPreview('');
        setPhotoFeedback({
          type: 'success',
          text: 'Foto berhasil dikompres ringkas dan tersimpan di data driver!',
        });
      }
    } catch {
      setPhotoFeedback({
        type: 'error',
        text: 'Foto belum bisa disimpan ke Firestore, preview tetap tampil di HP Anda.',
      });
    } finally {
      setIsUploadingPhotos(false);
    }
  };

  const currentDriverOwnerUid = auth.currentUser?.uid || '';
  const activeDriverDocUid = (
    currentDriverOwnerUid ||
    driverAccount?.uid ||
    driver.id ||
    ''
  ).trim();
  const isDriverSelfOwner = Boolean(
    currentDriverOwnerUid &&
      activeDriverDocUid &&
      currentDriverOwnerUid === activeDriverDocUid,
  );

  const handleQrisFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setQrisFeedback(null);
    if (!file) {
      setQrisFile(null);
      setQrisPreviewUrl('');
      return;
    }
    const lower = file.name.toLowerCase();
    const isValidExt =
      file.type === 'image/jpeg' ||
      file.type === 'image/jpg' ||
      file.type === 'image/png' ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png');
    if (!isValidExt) {
      setQrisFeedback({
        type: 'error',
        text: 'Format foto QRIS harus JPG atau PNG.',
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setQrisFeedback({
        type: 'error',
        text: 'Ukuran foto QRIS maksimal 10 MB.',
      });
      return;
    }
    setQrisFile(file);
    setQrisPreviewUrl(URL.createObjectURL(file));
  };

  const handleSaveDriverQris = async () => {
    if (!isDriverSelfOwner) {
      setQrisFeedback({
        type: 'error',
        text: 'Hanya driver pemilik akun yang dapat mengedit data QRIS ini.',
      });
      return;
    }
    if (isSavingQris) return;
    setQrisFeedback(null);
    setIsSavingQris(true);
    try {
      const saved = await saveDriverQrisToFirestore({
        driverUid: activeDriverDocUid,
        ownerName: qrisOwnerName,
        file: qrisFile,
        existingQrisImageUrl: driverAccount?.driverQrisImageUrl,
      });
      dirtyQrisOwnerRef.current = false;
      setQrisFile(null);
      if (qrisPreviewUrl) {
        URL.revokeObjectURL(qrisPreviewUrl);
        setQrisPreviewUrl('');
      }
      setQrisOwnerName(saved.driverQrisOwnerName);
      setQrisFeedback({
        type: 'success',
        text: 'QRIS Berhasil Disimpan',
      });
      showDriverTxToast('success', 'QRIS Berhasil Disimpan');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan QRIS ke server.';
      setQrisFeedback({type: 'error', text: msg});
      showDriverTxToast('error', msg);
    } finally {
      setIsSavingQris(false);
    }
  };

  const handleDownloadDriverQris = async () => {
    const rawTargetUrl =
      qrisPreviewUrl ||
      resolvedSavedQrisUrl ||
      driverAccount?.driverQrisImageUrl ||
      '';
    if (!rawTargetUrl) {
      setQrisFeedback({
        type: 'error',
        text: 'Belum ada foto QRIS untuk didownload.',
      });
      return;
    }
    const targetUrl =
      (await resolvePhotoSrcFromSecondFirestore(rawTargetUrl)) || rawTargetUrl;
    const ext = targetUrl.startsWith('data:image/png') ? 'png' : 'jpg';
    try {
      const res = await fetch(targetUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `QRIS-Driver-${(driver.fullName || driver.name || 'MUBA').replace(/\s+/g, '-')}.${ext}`;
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

  const handleSaveDriverProviderColumn = async (
    provider: DriverPaymentProviderMeta,
  ) => {
    if (!isDriverSelfOwner) {
      setProviderFeedback((prev) => ({
        ...prev,
        [provider.id]: {
          type: 'error',
          text: 'Hanya driver pemilik akun yang dapat mengubah nomor ini.',
        },
      }));
      return;
    }
    if (savingProviderId) return;
    const draft = providerDrafts[provider.id] || {number: '', ownerName: ''};
    setSavingProviderId(provider.id);
    setProviderFeedback((prev) => {
      const copy = {...prev};
      delete copy[provider.id];
      return copy;
    });
    try {
      const saved = await saveDriverEwalletFieldToFirestore({
        driverUid: activeDriverDocUid,
        numberField: provider.numberField,
        ownerField: provider.ownerField,
        updatedField: provider.updatedField,
        accountNumber: draft.number,
        ownerName: draft.ownerName,
        providerLabel: provider.label,
      });
      dirtyProviderKeysRef.current.delete(provider.id);
      setProviderDrafts((prev) => ({
        ...prev,
        [provider.id]: {
          number: saved.accountNumber,
          ownerName: saved.ownerName,
        },
      }));
      const okMsg = `Nomor ${provider.label} Berhasil Disimpan`;
      setProviderFeedback((prev) => ({
        ...prev,
        [provider.id]: {type: 'success', text: okMsg},
      }));
      showDriverTxToast('success', okMsg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `Gagal menyimpan ${provider.label}.`;
      setProviderFeedback((prev) => ({
        ...prev,
        [provider.id]: {type: 'error', text: msg},
      }));
      showDriverTxToast('error', msg);
    } finally {
      setSavingProviderId(null);
    }
  };

  const handleCopyProviderDraftNumber = async (
    provider: DriverPaymentProviderMeta,
  ) => {
    const draft = providerDrafts[provider.id];
    const value =
      (draft?.number || '').trim() ||
      String(driverAccount?.[provider.numberField] || '').trim();
    if (!value) return;
    const copied = await copyPlainText(value);
    if (copied) {
      setCopiedProviderId(provider.id);
      window.setTimeout(() => {
        setCopiedProviderId((curr) => (curr === provider.id ? null : curr));
      }, 2200);
    }
  };

  return (
    <div className="space-y-6 pb-24 sm:pb-12">
      {/* 3 Tombol Layar Depan, Bagikan Public, & Sosial Media di Paling Atas */}
      <AppInstallAndSharePanel {...appInstallShareProps} />

      {/* NOTIFIKASI REAL-TIME PATOKAN BARU DARI CUSTOMER */}
      {patokanAlertBanner && activeOrder?.id === patokanAlertBanner.orderId && (
        <div
          role="status"
          className="w-full bg-yellow-100 border-2 border-yellow-500 rounded-2xl p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="text-xl shrink-0 mt-0.5">
              📍
            </span>
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-display font-extrabold text-yellow-950">
                UPDATE PATOKAN REAL-TIME DARI CUSTOMER
              </p>
              {patokanAlertBanner.warungBaru && (
                <p className="font-bold text-slate-900 break-words">
                  PATOKAN WARUNG BARU: {patokanAlertBanner.warungBaru}
                </p>
              )}
              {patokanAlertBanner.alamatBaru && (
                <p className="font-bold text-slate-900 break-words">
                  PATOKAN ALAMAT PEMESANAN BARU: {patokanAlertBanner.alamatBaru}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleScrollToDriverMap}
              className="px-3.5 py-2 bg-yellow-500 hover:bg-yellow-600 text-slate-950 font-display font-extrabold text-xs rounded-xl shadow-xs cursor-pointer"
            >
              LIHAT DI PETA
            </button>
            <button
              type="button"
              onClick={() => setPatokanAlertBanner(null)}
              aria-label="Tutup notifikasi patokan"
              className="p-2 text-yellow-900 hover:bg-yellow-200 rounded-xl cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* NOTIFIKASI PERSETUJUAN ADMIN DI PALING ATAS HALAMAN DRIVER (HILANG OTOMATIS 1x24 JAM) */}
      {activeTopUpBanners.map((req) => (
        <div
          key={`topup-banner-${req.id}`}
          role="status"
          className="w-full bg-emerald-600 text-white border-2 border-emerald-400 rounded-2xl p-4 sm:p-5 shadow-lg flex items-start gap-3.5"
        >
          <CheckCircle2 className="w-7 h-7 text-white shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-display text-sm sm:text-lg font-extrabold leading-snug">
              Selamat.! Top up saldo Muba Delivery Food kamu sekarang sudah di
              setujui oleh admin utama.
            </p>
            <p className="text-xs sm:text-sm text-emerald-50 font-semibold tabular-nums">
              Nominal masuk: {formatRupiah(req.amount)}
              {req.approvedAtLabel ? ` · Disetujui ${req.approvedAtLabel}` : ''}
            </p>
          </div>
        </div>
      ))}

      {activeWithdrawBanners.map((req) => (
        <div
          key={`withdraw-banner-${req.id}`}
          role="status"
          className="w-full bg-white border-4 border-emerald-500 rounded-3xl p-5 sm:p-6 shadow-xl flex items-start gap-4"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-md">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-2 flex-1">
            <p className="font-display text-base sm:text-xl font-extrabold text-slate-900 leading-relaxed">
              Transaksi online anda dalam melakukan aktivitas tarik tunai dari
              saldo Muba Delivery Food melalui pencairan no. Rek. Milik anda /
              no. E-wallet milik anda telah disetujui oleh admin utama, mohon
              untuk menunggu tahap pengiriman / transfer saldo ke rek. pribadi
              anda / no. e-wallet anda dalam waktu paling maksimal 1x24 jam.
            </p>
            <p className="text-xs font-bold text-emerald-700 tabular-nums">
              Nominal Pencairan: {formatRupiah(req.amount)}
              {req.approvedAtLabel ? ` · Disetujui: ${req.approvedAtLabel}` : ''}{' '}
              · Otomatis pindah ke riwayat bawah setelah 1x24 jam
            </p>
          </div>
        </div>
      ))}

      {welcomeMessage && (
        <div className="bg-teal-600 text-white rounded-2xl p-4 sm:p-5 shadow-md flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-white shrink-0 mt-0.5" />
            <div>
              <p className="font-display text-sm sm:text-base font-extrabold">
                {welcomeMessage}
              </p>
              <p className="text-xs text-teal-100 mt-0.5">
                Akun Driver Anda aktif dan login tersimpan otomatis via Firebase
                Authentication hingga Anda menekan tombol LOGOUT.
              </p>
            </div>
          </div>
          {onDismissWelcome && (
            <button
              type="button"
              onClick={onDismissWelcome}
              aria-label="Tutup notifikasi selamat datang"
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* ==================== PALING ATAS HALAMAN DRIVER: PAKET LANGGANAN + TOP UP DEEP LINK + UPLOAD BUKTI ==================== */}
      <section
        aria-label="Paket Langganan dan Top Up Driver"
        className="bg-white border-2 border-teal-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                isGoOnlineUnlocked
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {isGoOnlineUnlocked ? (
                <Unlock className="w-6 h-6" />
              ) : (
                <Lock className="w-6 h-6" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                PAKET LANGGANAN &amp; TOP UP SALDO DRIVER · MUBA DELIVERY FOOD
              </p>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                {isGoOnlineUnlocked && activePackageOption
                  ? `${activePackageOption.name} AKTIF (${packageRemainingLabel})`
                  : 'Pilih Paket & Top Up untuk Buka Kunci GO ONLINE'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isGoOnlineUnlocked
                  ? isPriorityActive
                    ? 'Mode PRIORITAS aktif: order baru Customer diprioritaskan ke Anda & bisa terima hingga 30 order sekaligus.'
                    : 'Tombol GO ONLINE / GO OFFLINE sudah terbuka berwarna hijau tosca dan siap menerima order Customer.'
                  : driverAccount?.packageStatus === 'pending'
                    ? 'Bukti pembayaran Anda sedang menunggu persetujuan Admin Utama. Tombol GO ONLINE terkunci sementara.'
                    : driverAccount?.packageStatus === 'rejected'
                      ? 'Bukti pembayaran ditolak Admin. Silakan upload ulang bukti transfer yang valid di bawah.'
                      : driverAccount?.packageStatus === 'expired'
                        ? 'Masa aktif paket Anda telah habis. Sistem mengunci tombol GO ONLINE hingga Top Up paket baru disetujui Admin.'
                        : 'Sistem mengunci tombol GO ONLINE / GO OFFLINE (abu-abu) sebelum pembayaran paket disetujui oleh Admin.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowTopUpPackagesSection((prev) => !prev)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>
              {showTopUpPackagesSection
                ? 'Sembunyikan Paket & Top Up'
                : 'Buka Menu Paket & Top Up'}
            </span>
            {showTopUpPackagesSection ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {showTopUpPackagesSection && (
          <div className="space-y-6">
            {/* 4 CARD PAKET LANGGANAN */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                  1. Pilih Paket Langganan Driver:
                </p>
                {isGoOnlineUnlocked && driverAccount?.packageExpiredAtMs ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1 rounded-xl tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-teal-600" />
                    <span>
                      Aktif s/d{' '}
                      {new Date(driverAccount.packageExpiredAtMs).toLocaleString(
                        'id-ID',
                        {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        },
                      )}
                    </span>
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {DRIVER_PACKAGE_CATALOG.map((pkg) => {
                  const isSelected = selectedPackageId === pkg.id;
                  const isCurrentlyActive =
                    isGoOnlineUnlocked && driverAccount?.activePackage === pkg.id;

                  const cardStyles =
                    pkg.id === 'GEMINI'
                      ? {
                          ring: isSelected
                            ? 'border-sky-600 bg-sky-50/70 ring-4 ring-sky-200'
                            : 'border-sky-200 bg-white hover:border-sky-400',
                          iconBg: 'bg-sky-600 text-white',
                          priceText: 'text-sky-700',
                          badgeBg: 'bg-sky-100 text-sky-900',
                        }
                      : pkg.id === 'HEMAT'
                        ? {
                            ring: isSelected
                              ? 'border-emerald-600 bg-emerald-50/70 ring-4 ring-emerald-200'
                              : 'border-emerald-200 bg-white hover:border-emerald-400',
                            iconBg: 'bg-emerald-600 text-white',
                            priceText: 'text-emerald-700',
                            badgeBg: 'bg-emerald-100 text-emerald-900',
                          }
                        : pkg.id === 'MUBA'
                          ? {
                              ring: isSelected
                                ? 'border-teal-700 bg-teal-50/80 ring-4 ring-teal-200'
                                : 'border-teal-200 bg-white hover:border-teal-500',
                              iconBg: 'bg-teal-700 text-white',
                              priceText: 'text-teal-800',
                              badgeBg: 'bg-teal-100 text-teal-900',
                            }
                          : {
                              ring: isSelected
                                ? 'border-amber-500 bg-amber-50/90 ring-4 ring-amber-200 shadow-md'
                                : 'border-amber-300 bg-amber-50/35 hover:border-amber-500',
                              iconBg:
                                'bg-gradient-to-br from-amber-500 to-orange-600 text-white',
                              priceText: 'text-amber-700',
                              badgeBg: 'bg-amber-500 text-white',
                            };

                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={`text-left rounded-2xl border-2 p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${cardStyles.ring}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${cardStyles.iconBg}`}
                          >
                            {pkg.id === 'GEMINI' ? (
                              <Sparkles className="w-5 h-5" />
                            ) : pkg.id === 'HEMAT' ? (
                              <Tag className="w-5 h-5" />
                            ) : pkg.id === 'MUBA' ? (
                              <ShieldCheck className="w-5 h-5" />
                            ) : (
                              <Crown className="w-5 h-5" />
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${cardStyles.badgeBg}`}
                            >
                              {pkg.durationLabel}
                            </span>
                            {isCurrentlyActive && (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-600 text-white">
                                AKTIF SAAT INI
                              </span>
                            )}
                          </div>
                        </div>

                        <div>
                          <h3 className="font-display text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                            <span>{pkg.name}</span>
                            {pkg.isPriority && (
                              <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                            )}
                          </h3>
                          <p
                            className={`font-display text-2xl font-black mt-0.5 tabular-nums ${cardStyles.priceText}`}
                          >
                            {formatRupiah(pkg.priceRp)}
                          </p>
                          <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                            {pkg.tagline}
                          </p>
                        </div>

                        <ul className="space-y-1 text-[11px] text-slate-700 pt-1 border-t border-slate-200/70">
                          {pkg.benefits.map((b) => (
                            <li key={b} className="flex items-start gap-1.5">
                              <Check className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div
                        className={`w-full py-2 px-3 rounded-xl text-center text-xs font-extrabold ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isSelected ? 'Paket Terpilih' : 'Pilih Paket Ini'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SISTEM PEMBAYARAN TOP UP KE ADMIN (DEEP LINK + SALIN NOMOR) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                    2. Metode Pembayaran Top Up ke Admin (Deep Link + Salin Nomor)
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Pilih metode transfer, salin nomor Admin di bawah, lalu buka
                    aplikasi pembayaran Anda.
                  </p>
                </div>
                <div className="px-3.5 py-2 bg-white border border-teal-300 rounded-xl text-right">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase">
                    Tagihan {selectedPackageOption.name}
                  </span>
                  <span className="font-display text-base sm:text-lg font-black text-teal-700 tabular-nums">
                    {formatRupiah(selectedPackageOption.priceRp)}
                  </span>
                </div>
              </div>

              {/* 11 Metode Pembayaran Admin */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {ADMIN_PAYMENT_METHODS.map((meta) => {
                  const active = selectedPaymentMethod === meta.id;
                  const num = getAdminNumberForMethod(meta.id);
                  return (
                    <button
                      key={meta.id}
                      type="button"
                      onClick={() => setSelectedPaymentMethod(meta.id)}
                      className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer space-y-1 ${
                        active
                          ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-teal-400'
                      }`}
                    >
                      <span className="block font-display text-sm font-extrabold">
                        {meta.label}
                      </span>
                      <span
                        className={`block text-[11px] truncate tabular-nums ${
                          active ? 'text-teal-100' : 'text-slate-500'
                        }`}
                      >
                        {num ? num : 'Belum diatur Admin'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Kotak Nomor Tujuan Besar (Read-Only) + 2 Tombol [SALIN NOMOR] & [BUKA APLIKASI] */}
              {(() => {
                const activeMeta =
                  ADMIN_PAYMENT_METHODS.find(
                    (m) => m.id === selectedPaymentMethod,
                  ) || ADMIN_PAYMENT_METHODS[0];
                const adminTargetNum = getAdminNumberForMethod(
                  selectedPaymentMethod,
                );
                const isCopied = copiedMethodFeedback === selectedPaymentMethod;

                return (
                  <div className="bg-white border-2 border-teal-300 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs font-extrabold uppercase tracking-wide text-teal-700">
                          {activeMeta.description}
                        </p>
                        {adminTargetNum ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              aria-label={`Nomor tujuan ${activeMeta.label}`}
                              className="font-display text-2xl sm:text-3xl font-black text-slate-900 tracking-wide select-all tabular-nums"
                            >
                              {adminTargetNum}
                            </p>
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold">
                              Hanya Salin (Read-Only)
                            </span>
                          </div>
                        ) : (
                          <p className="text-sm font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                            Nomor tujuan {activeMeta.label} belum diatur oleh Admin.
                            Silakan hubungi Admin Utama untuk mengatur nomor di
                            Halaman Admin.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        disabled={!adminTargetNum}
                        onClick={() =>
                          void handleCopyAdminNumber(selectedPaymentMethod)
                        }
                        className="py-3.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            <span>NOMOR TERSALIN!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>SALIN NOMOR</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleOpenDriverPaymentApp(activeMeta.id)
                        }
                        className="py-3.5 px-4 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>
                          {activeMeta.deepLinkUrl
                            ? `BUKA APLIKASI (${activeMeta.shortLabel})`
                            : `SALIN & TRANSFER (${activeMeta.shortLabel})`}
                        </span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      Jika tidak terbuka di Preview, coba di versi APK / Deploy,
                      atau buka manual aplikasi nya.
                    </p>
                  </div>
                );
              })()}

              {/* LANGKAH-LANGKAH TOP UP DI PALING BAWAH DEEP LINK */}
              <div className="bg-amber-50/80 border border-amber-300 rounded-2xl p-4 space-y-2 text-xs text-amber-950">
                <p className="font-display text-sm font-extrabold text-amber-950">
                  LANGKAH-LANGKAH TOP UP:
                </p>
                <ol className="list-decimal list-inside space-y-1 font-medium leading-relaxed">
                  <li>
                    Pilih <strong>Paket</strong> yang mau dibeli di atas (
                    <span className="font-bold">
                      GEMINI / HEMAT / MUBA / PRIORITAS
                    </span>
                    ).
                  </li>
                  <li>
                    Pilih metode pembayaran (
                    <span className="font-bold">DANA / BRI / KASPRO / JAGO</span>
                    ).
                  </li>
                  <li>
                    Pencet tombol <strong>SALIN NOMOR</strong> untuk menyalin
                    nomor tujuan Admin secara otomatis.
                  </li>
                  <li>
                    Pencet tombol <strong>BUKA APLIKASI</strong> untuk langsung
                    loncat ke aplikasi DANA / BRImo / KASPRO / Bank JAGO di HP
                    kamu.
                  </li>
                  <li>
                    Di aplikasi tersebut, masuk ke menu transfer / kirim uang,
                    lalu <strong>tempel (paste)</strong> nomor Admin yang sudah
                    disalin.
                  </li>
                  <li>
                    Transfer nominal uang sesuai persis harga paket yang kamu
                    pilih.
                  </li>
                  <li>
                    Setelah transaksi berhasil, simpan atau{' '}
                    <strong>screenshot bukti transfer</strong> (atau simpan file
                    PDF resi).
                  </li>
                  <li>
                    Kembali ke aplikasi <strong>MUBA DELIVERY FOOD</strong> di
                    halaman Driver ini.
                  </li>
                  <li>
                    Upload foto / file bukti pembayaran di kolom{' '}
                    <strong>Upload Bukti Pembayaran</strong> di bawah.
                  </li>
                  <li>
                    Tunggu persetujuan <strong>Admin Utama</strong> mengecek dan
                    menekan tombol <strong>SETUJUI</strong>.
                  </li>
                  <li>
                    Begitu disetujui Admin, tombol{' '}
                    <strong>GO ONLINE / GO OFFLINE</strong> langsung terbuka
                    berwarna hijau tosca dan siap menerima order!
                  </li>
                </ol>
              </div>
            </div>

            {/* 3. UPLOAD BUKTI PEMBAYARAN (JPG / JPEG / PNG / PDF -> FIREBASE STORAGE + FIRESTORE) */}
            <form
              onSubmit={(e) => void handleSubmitPackageProof(e)}
              className="bg-white border-2 border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                    3. Upload Foto Bukti Pembayaran (JPG, JPEG, atau PNG)
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Foto dikompres otomatis (&lt;= 200 KB) dan langsung masuk ke
                    Halaman Admin secara real-time.
                  </p>
                </div>
                <span className="text-xs font-extrabold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1 rounded-xl tabular-nums">
                  {selectedPackageOption.name} · {selectedPaymentMethod} ·{' '}
                  {formatRupiah(selectedPackageOption.priceRp)}
                </span>
              </div>

              {proofFeedback && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-bold border flex items-start gap-2 ${
                    proofFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  {proofFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{proofFeedback.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <label className="md:col-span-7 border-2 border-dashed border-teal-300 hover:border-teal-600 bg-teal-50/40 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-3 cursor-pointer transition-colors">
                  <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="text-center sm:text-left min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                      {proofFile
                        ? proofFile.name
                        : 'Ketuk untuk Pilih Foto Bukti Transfer'}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Khusus foto: .JPG, .JPEG, .PNG (dikompres otomatis &lt;= 200 KB)
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,.jpg,.jpeg,.png"
                    onChange={handleProofFileChange}
                    className="hidden"
                  />
                </label>

                <div className="md:col-span-5 flex flex-col gap-2">
                  {proofFile && (
                    <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2.5">
                      {proofPreviewUrl ? (
                        <img
                          src={proofPreviewUrl}
                          alt="Preview Bukti Pembayaran"
                          className="w-14 h-14 object-cover rounded-lg border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                          <FileText className="w-6 h-6" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {proofFile.name}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {(proofFile.size / 1024).toFixed(0)} KB
                        </p>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isUploadingProof || !proofFile}
                    className="w-full py-3.5 px-4 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-colors"
                  >
                    {isUploadingProof && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>
                      {isUploadingProof
                        ? 'MENGUNGGAH BUKTI KE SERVER...'
                        : 'KIRIM BUKTI PEMBAYARAN KE ADMIN'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Daftar Status Bukti Transfer Paket Driver Real-Time */}
              {driverTopupProofs.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-extrabold text-slate-800">
                    Riwayat Pengajuan Paket Langganan Anda ({driverTopupProofs.length})
                  </p>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {driverTopupProofs.map((prf) => {
                      const statusBadge =
                        prf.status === 'DISETUJUI'
                          ? {
                              label: 'DISETUJUI ADMIN',
                              cls: 'bg-emerald-600 text-white',
                            }
                          : prf.status === 'DITOLAK'
                            ? {
                                label: 'DITOLAK ADMIN',
                                cls: 'bg-rose-600 text-white',
                              }
                            : {
                                label: 'MENUNGGU PERSETUJUAN ADMIN',
                                cls: 'bg-amber-500 text-white',
                              };
                      return (
                        <div
                          key={prf.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <p className="font-extrabold text-slate-900">
                              {prf.packageName} ·{' '}
                              <span className="text-teal-700 tabular-nums">
                                {formatRupiah(prf.packagePrice)}
                              </span>{' '}
                              ({prf.paymentMethod})
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              Diunggah: {prf.createdAtLabel} · File:{' '}
                              {prf.proofFileName}
                            </p>
                            {prf.adminNote && (
                              <p className="text-[11px] font-bold text-rose-700">
                                Catatan Admin: {prf.adminNote}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {prf.proofMimeType === 'application/pdf' ||
                            prf.proofFileName.toLowerCase().endsWith('.pdf') ? (
                              <a
                                href={prf.proofUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-teal-500 text-[11px] font-bold text-slate-700"
                              >
                                Lihat Bukti
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setProofModalPreview({
                                    title: `Bukti Transfer ${prf.packageName} (${prf.createdAtLabel})`,
                                    url: prf.proofUrl,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-teal-500 text-[11px] font-bold text-slate-700 cursor-pointer"
                              >
                                Lihat Bukti
                              </button>
                            )}
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </form>
          </div>
        )}
      </section>

      {/* 1. Header Status Driver Online / Offline & Sub-Tab */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={MUBA_LOGO_SRC}
              alt="Logo Resmi MUBA DELIVERY FOOD"
              className="w-14 h-14 rounded-2xl object-contain border-2 border-teal-500 bg-white p-1 shrink-0 shadow-sm"
            />
            {resolvedHeaderDriverPhotoUrl ? (
              <img
                src={resolvedHeaderDriverPhotoUrl}
                alt={`Foto Driver ${driver.fullName || driver.name}`}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border-2 border-teal-500 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                {(driver.fullName || driver.name).slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-xs font-semibold text-teal-700">
                Halaman Driver Khusus MUBA DELIVERY FOOD
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                {driver.fullName || driver.name}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {driver.vehicleName || driver.vehicleLabel}
                {driver.vehicleColor ? ` (${driver.vehicleColor})` : ''} ·{' '}
                {driver.plateNumber} ·{' '}
                {driver.isOnline && driver.location.lat !== 0
                  ? `GPS Real: ${driver.location.lat.toFixed(5)}, ${driver.location.lng.toFixed(5)}${driver.accuracyMeters ? ` (±${driver.accuracyMeters} m)` : ''}`
                  : driver.location.lat !== 0
                    ? `Lokasi Terakhir: ${driver.location.lat.toFixed(5)}, ${driver.location.lng.toFixed(5)}`
                    : 'GPS Real: Menunggu Lokasi'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
            <button
              type="button"
              disabled={!isGoOnlineUnlocked || isTogglingOnline}
              onClick={() => {
                if (!isGoOnlineUnlocked || isTogglingOnline) return;
                onToggleOnline();
              }}
              aria-pressed={driver.isOnline}
              title={
                !isGoOnlineUnlocked
                  ? 'Menunggu Persetujuan Admin. Silakan pilih paket & upload bukti transfer untuk disetujui Admin.'
                  : isTogglingOnline
                    ? 'Menyimpan status ke Firestore...'
                    : driver.isOnline
                      ? 'Ketuk untuk GO OFFLINE'
                      : 'Ketuk untuk GO ONLINE'
              }
              className={`inline-flex items-center justify-center gap-3 px-7 py-4 rounded-2xl transition-all min-w-[245px] ${
                !isGoOnlineUnlocked || isTogglingOnline
                  ? 'bg-slate-300 text-slate-600 border-2 border-slate-400 cursor-not-allowed opacity-90'
                  : driver.isOnline
                    ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-xl shadow-teal-600/35 ring-4 ring-teal-200 cursor-pointer'
                    : 'bg-slate-700 hover:bg-teal-600 text-white border-2 border-slate-800 shadow-lg cursor-pointer'
              }`}
            >
              {isTogglingOnline ? (
                <Loader2 className="w-6 h-6 shrink-0 animate-spin" />
              ) : !isGoOnlineUnlocked ? (
                <Lock className="w-6 h-6 shrink-0" />
              ) : (
                <Power className="w-6 h-6 shrink-0" />
              )}
              <div className="text-left leading-tight">
                <span className="block font-display text-lg sm:text-xl font-black tracking-wide">
                  {isTogglingOnline
                    ? 'MENYIMPAN...'
                    : !isGoOnlineUnlocked
                      ? 'TERKUNCI (OFFLINE)'
                      : driver.isOnline
                        ? 'ONLINE'
                        : 'OFFLINE · GO ONLINE'}
                </span>
                <span className="block text-[11px] font-bold opacity-95">
                  {isTogglingOnline
                    ? 'Menyinkronkan status ke Firestore...'
                    : !isGoOnlineUnlocked
                      ? 'Menunggu Persetujuan Admin'
                      : driver.isOnline
                        ? 'Aktif Terima Order · Ketuk untuk OFFLINE'
                        : 'Paket Aktif · Ketuk untuk GO ONLINE'}
                </span>
              </div>
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>LOGOUT</span>
              </button>
            )}
          </div>
        </div>

        {driverOrderError && (
          <div className="p-3.5 bg-rose-50 border-2 border-rose-300 rounded-xl text-xs sm:text-sm font-extrabold text-rose-900 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{driverOrderError}</span>
            </span>
            {onClearDriverOrderError && (
              <button
                type="button"
                onClick={onClearDriverOrderError}
                className="p-1 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer shrink-0"
                aria-label="Tutup pesan order"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {gpsError && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-bold text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{gpsError}</span>
          </div>
        )}

        {driver.isOnline && driver.location.lat !== 0 && (
          <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-teal-900">
              <Navigation className="w-4 h-4 text-teal-600 animate-pulse" />
              <span>
                Lokasi GPS HP Anda aktif dikirim real-time ke Firestore setiap 10
                detik{driver.lastGpsAt ? ` (Terakhir ${driver.lastGpsAt})` : ''}.
              </span>
            </span>
            <div className="flex items-center gap-3 font-bold text-teal-800 tabular-nums">
              {driverToWarungKm !== null && (
                <span>Ke Resto: {driverToWarungKm} KM</span>
              )}
              {driverToCustomerKm !== null && (
                <span>Ke Customer: {driverToCustomerKm} KM</span>
              )}
            </div>
          </div>
        )}

        {/* Sub-Navigasi Driver: Orderan & Peta | Dompet Driver | Riwayat | Profil */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('orders')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'orders'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Orderan &amp; Peta</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('wallet')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'wallet'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Dompet Driver</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'history'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Riwayat ({driverHistory.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('profile')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'profile'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Profil</span>
            </button>
          </div>

          <span className="text-xs text-slate-500 tabular-nums">
            Saldo Dompet:{' '}
            <strong className="text-teal-700">
              {formatRupiah(wallet.balance)}
            </strong>{' '}
            · {wallet.totalDelivered} orderan diantar
          </span>
        </div>
      </section>

      {/* TAB PROFIL DRIVER & PREVIEW LOKAL / SIMPAN RINGKAS FOTO */}
      {subTab === 'profile' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <img
                src={MUBA_LOGO_SRC}
                alt="Logo Resmi MUBA DELIVERY FOOD"
                className="w-12 h-12 rounded-full object-contain border border-teal-500 bg-white p-0.5 shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-teal-700">
                  Profil Driver MUBA DELIVERY FOOD
                </p>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  {driverAccount?.fullName || driver.fullName || driver.name}
                </h2>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-700">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Status Driver</span>
                <span
                  className={`font-extrabold uppercase ${
                    driver.isOnline ? 'text-green-600' : 'text-slate-600'
                  }`}
                >
                  {driver.isOnline ? 'ONLINE (Siap Order)' : 'OFFLINE'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">No. HP / WA</span>
                <span className="font-bold tabular-nums">
                  {driverAccount?.phone || driver.phone || '-'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Email</span>
                <span className="font-bold">{driverAccount?.email || '-'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Tempat, Tgl Lahir</span>
                <span className="font-bold">
                  {driverAccount?.birthPlace || '-'},{' '}
                  {driverAccount?.birthDate || '-'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Motor &amp; Warna</span>
                <span className="font-bold">
                  {driverAccount?.vehicleName || driver.vehicleName || '-'} (
                  {driverAccount?.vehicleColor || driver.vehicleColor || '-'})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Plat Nomor</span>
                <span className="font-extrabold text-teal-700 tabular-nums">
                  {driverAccount?.plateNumber || driver.plateNumber}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Bank Tersimpan</span>
                <span className="font-bold text-right">
                  {driverFinanceProfile?.bankName
                    ? `${driverFinanceProfile.bankName} · ${driverFinanceProfile.bankAccountNumber} (${driverFinanceProfile.bankAccountHolder})`
                    : '-'}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">E-Wallet Tersimpan</span>
                <span className="font-bold text-right inline-flex items-center gap-1.5">
                  {driverFinanceProfile?.ewalletName && (
                    <EwalletBadgeLogo
                      name={driverFinanceProfile.ewalletName}
                      size="sm"
                    />
                  )}
                  <span>
                    {driverFinanceProfile?.ewalletName
                      ? `${driverFinanceProfile.ewalletName} · ${driverFinanceProfile.ewalletNumber} (${driverFinanceProfile.ewalletHolder})`
                      : '-'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleReuploadSubmit(e)}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
          >
            <div className="pb-3 border-b border-slate-100">
              <h2 className="font-display text-base font-bold text-slate-900">
                Foto Dokumen Driver (Preview Lokal &amp; Simpan Ringkas)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih foto motor, selfie, atau SIM C untuk preview di HP driver
                dan simpan ringkas di data driver (100% gratis tanpa Firebase
                Storage).
              </p>
            </div>

            {photoFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                  photoFeedback.type === 'success'
                    ? 'bg-teal-50 border-teal-200 text-teal-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {photoFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{photoFeedback.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Foto Motor */}
              <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 space-y-2.5">
                <p className="text-xs font-bold text-slate-900">
                  Foto Motor (Opsional)
                </p>
                {localMotorPreview || resolvedSavedMotorUrl ? (
                  <img
                    src={localMotorPreview || resolvedSavedMotorUrl}
                    alt="Preview Foto Motor"
                    referrerPolicy="no-referrer"
                    className="w-full h-28 object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full h-28 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center text-center p-2 text-[11px] font-medium text-slate-500">
                    Belum dipilih
                  </div>
                )}
                <label className="w-full py-2 px-3 bg-white border border-teal-300 hover:border-teal-600 rounded-xl text-xs font-bold text-teal-700 flex items-center justify-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>
                    {reuploadMotorFile
                      ? reuploadMotorFile.name.slice(0, 14)
                      : 'Pilih Foto Motor'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setReuploadMotorFile(file);
                      setLocalMotorPreview(
                        file ? URL.createObjectURL(file) : '',
                      );
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Foto Selfie */}
              <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 space-y-2.5">
                <p className="text-xs font-bold text-slate-900">
                  Foto Selfie (Opsional)
                </p>
                {localSelfiePreview || resolvedSavedSelfieUrl ? (
                  <img
                    src={localSelfiePreview || resolvedSavedSelfieUrl}
                    alt="Preview Foto Selfie"
                    referrerPolicy="no-referrer"
                    className="w-full h-28 object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full h-28 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center text-center p-2 text-[11px] font-medium text-slate-500">
                    Belum dipilih
                  </div>
                )}
                <label className="w-full py-2 px-3 bg-white border border-teal-300 hover:border-teal-600 rounded-xl text-xs font-bold text-teal-700 flex items-center justify-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>
                    {reuploadSelfieFile
                      ? reuploadSelfieFile.name.slice(0, 14)
                      : 'Pilih Foto Selfie'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setReuploadSelfieFile(file);
                      setLocalSelfiePreview(
                        file ? URL.createObjectURL(file) : '',
                      );
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Foto SIM C */}
              <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 space-y-2.5">
                <p className="text-xs font-bold text-slate-900">
                  Foto SIM C (Opsional)
                </p>
                {localSimCPreview || resolvedSavedSimCUrl ? (
                  <img
                    src={localSimCPreview || resolvedSavedSimCUrl}
                    alt="Preview Foto SIM C"
                    referrerPolicy="no-referrer"
                    className="w-full h-28 object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full h-28 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center text-center p-2 text-[11px] font-medium text-slate-400">
                    Belum dipilih
                  </div>
                )}
                <label className="w-full py-2 px-3 bg-white border border-slate-300 hover:border-teal-600 rounded-xl text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>
                    {reuploadSimCFile
                      ? reuploadSimCFile.name.slice(0, 14)
                      : 'Pilih Foto SIM C'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setReuploadSimCFile(file);
                      setLocalSimCPreview(
                        file ? URL.createObjectURL(file) : '',
                      );
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={isUploadingPhotos}
              className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white font-bold text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {isUploadingPhotos && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {isUploadingPhotos
                  ? 'Mengompres & Menyimpan Foto...'
                  : 'Simpan Foto ke Data Driver'}
              </span>
            </button>
          </form>
        </section>
      )}

      {/* TAB DOMPET DRIVER */}
      {subTab === 'wallet' && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Penghasilan Hari Ini
              </p>
              <p className="font-display text-2xl font-extrabold text-teal-700 mt-1 tabular-nums">
                {formatRupiah(wallet.todayEarnings)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Penghasilan Minggu Ini
              </p>
              <p className="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                {formatRupiah(wallet.weekEarnings)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Orderan Diantar
              </p>
              <p className="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                {wallet.totalDelivered} Order
              </p>
            </div>
          </div>

          <div className="bg-teal-600 text-white rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-teal-100">
                Saldo Dompet Driver Tersedia
              </p>
              <p className="font-display text-3xl font-extrabold mt-1 tabular-nums">
                {formatRupiah(wallet.balance)}
              </p>
              {wallet.lastWithdrawal && (
                <p className="text-xs text-teal-100 mt-2 tabular-nums">
                  Penarikan terakhir:{' '}
                  {formatRupiah(wallet.lastWithdrawal.amount)} (
                  {wallet.lastWithdrawal.timestamp})
                </p>
              )}
            </div>
            <div className="px-4 py-2.5 bg-white/15 rounded-xl text-xs font-semibold">
              Tersimpan Real-Time di Firestore
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                Buka Cepat Aplikasi Dompet &amp; Bank Driver
              </p>
              <span className="text-[11px] font-semibold text-slate-500">
                Klik logo untuk langsung membuka aplikasi
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => void handleQuickLaunchWalletApp('DANA')}
                className="p-3 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <EwalletBadgeLogo name="DANA" size="sm" />
                <div className="min-w-0">
                  <span className="block text-xs font-extrabold text-slate-900">
                    DANA
                  </span>
                  <span className="block text-[10px] text-sky-700 font-semibold truncate">
                    Buka Aplikasi
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleQuickLaunchWalletApp('JAGO')}
                className="p-3 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-amber-500 text-white font-display font-black text-[10px] flex items-center justify-center shrink-0">
                  JAGO
                </span>
                <div className="min-w-0">
                  <span className="block text-xs font-extrabold text-slate-900">
                    Bank Jago
                  </span>
                  <span className="block text-[10px] text-amber-800 font-semibold truncate">
                    Buka Aplikasi
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleQuickLaunchWalletApp('BRI')}
                className="p-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-blue-700 text-white font-display font-black text-[10px] flex items-center justify-center shrink-0">
                  BRI
                </span>
                <div className="min-w-0">
                  <span className="block text-xs font-extrabold text-slate-900">
                    BRImo
                  </span>
                  <span className="block text-[10px] text-blue-800 font-semibold truncate">
                    Buka Aplikasi
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleQuickLaunchWalletApp('KASPRO')}
                className="p-3 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <EwalletBadgeLogo name="KASPRO" size="sm" />
                <div className="min-w-0">
                  <span className="block text-xs font-extrabold text-slate-900">
                    KasPro
                  </span>
                  <span className="block text-[10px] text-teal-700 font-semibold truncate">
                    Cek Status
                  </span>
                </div>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 leading-snug">
              Jika tidak terbuka di Preview, coba di versi APK / Deploy, atau
              buka manual aplikasi nya.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* FORM TOP UP SALDO DRIVER */}
            <form
              onSubmit={(e) => void handleTopUpSubmit(e)}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <ArrowUpCircle className="w-5 h-5 text-teal-600" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Top Up Saldo Driver (Persetujuan Admin)
                </h2>
              </div>

              {topUpFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold border ${
                    topUpFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {topUpFeedback.text}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Pilih Cepat Nominal Top Up
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {[10000, 20000, 50000, 100000, 200000].map((nom) => (
                      <button
                        key={nom}
                        type="button"
                        onClick={() => setTopUpAmount(String(nom))}
                        className={`py-2 px-2 rounded-xl border font-extrabold tabular-nums transition-colors cursor-pointer ${
                          topUpAmount === String(nom)
                            ? 'bg-teal-600 text-white border-teal-700'
                            : 'bg-slate-50 hover:bg-teal-50 text-slate-800 border-slate-200'
                        }`}
                      >
                        {nom / 1000}rb
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nominal / Jumlah Top Up (Rp)
                  </label>
                  <input
                    type="number"
                    min={10000}
                    step={5000}
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 font-bold tabular-nums"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <p className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-teal-600" />
                    <span>Data Keuangan Terdaftar untuk Verifikasi Admin</span>
                  </p>
                  {bankName && accountNumber ? (
                    <p className="text-slate-700 tabular-nums">
                      Bank: <strong>{bankName}</strong> · {accountNumber} (a.n{' '}
                      {accountHolder || '-'})
                    </p>
                  ) : null}
                  {ewalletName && ewalletNumber ? (
                    <p className="text-slate-700 tabular-nums flex items-center gap-1.5">
                      <EwalletBadgeLogo name={ewalletName} size="sm" />
                      <span>
                        <strong>{ewalletName}</strong> · {ewalletNumber} (a.n{' '}
                        {ewalletHolder || '-'})
                      </span>
                    </p>
                  ) : null}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingTopUp}
                className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white font-bold text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {isSubmittingTopUp && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                <span>Ajukan Top Up ke Admin</span>
              </button>
            </form>

            {/* FORM TARIK TUNAI SALDO DRIVER */}
            <form
              onSubmit={(e) => void handleWithdrawSubmit(e)}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <ArrowDownToLine className="w-5 h-5 text-amber-600" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Tarik Tunai Saldo Driver
                </h2>
              </div>

              {withdrawSuccess && (
                <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs font-semibold text-teal-900">
                  {withdrawSuccess}
                </div>
              )}

              {withdrawError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800">
                  {withdrawError}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-teal-600" />
                      <span>Nama Bank</span>
                    </label>
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
                    >
                      <option value="">-- Pilih Bank (Opsional) --</option>
                      {INDONESIAN_BANK_LIST.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      No. Rekening Bank
                    </label>
                    <input
                      type="text"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="No. Rekening"
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Atas Nama Pemilik Rekening Bank
                  </label>
                  <input
                    type="text"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder="Nama pemilik rekening"
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-100">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5 text-teal-600" />
                      <span>E-Wallet (Opsional)</span>
                    </label>
                    <select
                      value={ewalletName}
                      onChange={(e) => setEwalletName(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
                    >
                      <option value="">-- Pilih E-Wallet --</option>
                      {EWALLET_CATALOG.map((ew) => (
                        <option key={ew.id} value={ew.name}>
                          {ew.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor E-Wallet
                    </label>
                    <input
                      type="tel"
                      value={ewalletNumber}
                      onChange={(e) => setEwalletNumber(e.target.value)}
                      placeholder="Contoh: 0812..."
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Atas Nama Pemilik E-Wallet
                  </label>
                  <input
                    type="text"
                    value={ewalletHolder}
                    onChange={(e) => setEwalletHolder(e.target.value)}
                    placeholder="Nama pemilik akun e-wallet"
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nominal Tarik Tunai (Maks {formatRupiah(wallet.balance)})
                  </label>
                  <input
                    type="number"
                    min={10000}
                    max={wallet.balance}
                    step={5000}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 font-bold tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  isSubmittingWithdraw ||
                  wallet.balance <= 0 ||
                  Number(withdrawAmount) <= 0 ||
                  Number(withdrawAmount) > wallet.balance
                }
                className="w-full py-3 px-4 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white font-bold text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {isSubmittingWithdraw && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                <span>Ajukan Tarik Tunai Sekarang</span>
              </button>
            </form>
          </div>
        </section>
      )}

      {/* TAB RIWAYAT PENGANTARAN DRIVER */}
      {subTab === 'history' && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Riwayat Orderan yang Sudah Diantar
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar pesanan MUBA DELIVERY FOOD yang telah diselesaikan oleh{' '}
              {driver.fullName || driver.name}
            </p>
          </div>

          {driverHistory.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Belum ada riwayat pengantaran selesai.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {driverHistory.map((order) => (
                <article
                  key={order.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <p className="text-xs font-bold text-teal-700 tabular-nums">
                        {order.id} · {order.dateLabel}, {order.createdAt}
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                        {order.customerName}
                      </h3>
                    </div>
                    {order.status === OrderStatus.DITOLAK ? (
                      <span className="text-xs font-bold text-rose-700 inline-flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Ditolak
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Selesai
                      </span>
                    )}
                  </div>

                  {order.status === OrderStatus.DITOLAK &&
                    (order.alasanTolak || order.rejectedReason) && (
                      <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                        Alasan penolakan:{' '}
                        {order.alasanTolak || order.rejectedReason}
                      </p>
                    )}

                  <div className="space-y-1.5 text-xs text-slate-600">
                    <p>
                      <strong className="text-slate-800">Ambil:</strong>{' '}
                      {order.pickupLocation.name}
                    </p>
                    <p>
                      <strong className="text-slate-800">Antar:</strong>{' '}
                      {order.dropoffLocation.name}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Jarak {order.distanceKm} KM · Ongkir:{' '}
                      <strong className="text-teal-700 tabular-nums">
                        {formatRupiah(order.deliveryFeeEstimate)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(order)}
                      className="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-teal-700 cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Lihat Nota</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB ORDERAN & PETA LIVE DRIVER */}
      {subTab === 'orders' && (
        <section className="space-y-4">
          {/* BAGIAN 1: UPLOAD DATA TRANSAKSI KAMU DISINI (15 KOLOM INDEPENDEN PER-DRIVER) */}
          <section
            aria-label="Upload Data Transaksi Driver"
            className="bg-white border-2 border-teal-300 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-teal-100">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <QrCode className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 uppercase">
                    UPLOAD DATA TRANSAKSI KAMU DISINI
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Isi <strong>QRIS atau minimal 1 nomor e-wallet / bank</strong>{' '}
                    milik Anda sendiri (boleh isi 1 kolom saja, 3 kolom, atau
                    semuanya sesuai aplikasi yang Anda punya). Data ini hanya
                    tampil ke Customer yang orderannya Anda terima.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDriverTxUploadSection((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {showDriverTxUploadSection ? 'Tutup Form' : 'Buka Form'}
                </span>
                {showDriverTxUploadSection ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

            {driverTxToast && (
              <div
                role="status"
                className={`p-3 rounded-xl text-xs font-extrabold border flex items-center justify-between gap-2 ${
                  driverTxToast.type === 'success'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-rose-50 border-rose-300 text-rose-800'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {driverTxToast.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{driverTxToast.text}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDriverTxToast(null)}
                  className="p-1 rounded-lg hover:bg-white/60 cursor-pointer"
                  aria-label="Tutup toast transaksi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {showDriverTxUploadSection && (
              <div className="space-y-4">
                {/* KOLOM 1 — UPLOAD FOTO QRIS */}
                <div className="bg-teal-50/70 border-2 border-teal-300 rounded-2xl p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-teal-700 text-white text-[11px] font-extrabold">
                        KOLOM 1 · QRIS DRIVER
                      </span>
                      <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 mt-1">
                        Upload Foto QRIS E-Wallet / QRIS Mobile Banking Kamu
                        Disini
                      </h3>
                    </div>
                    {driverAccount?.driverQrisImageUrl && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        QRIS Tersimpan
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-4 space-y-2">
                      {qrisPreviewUrl ||
                      resolvedSavedQrisUrl ||
                      driverAccount?.driverQrisImageUrl ? (
                        <div className="bg-white border-2 border-teal-200 rounded-2xl p-2 flex items-center justify-center">
                          <img
                            src={
                              qrisPreviewUrl ||
                              resolvedSavedQrisUrl ||
                              driverAccount?.driverQrisImageUrl
                            }
                            alt="Preview QRIS Driver"
                            referrerPolicy="no-referrer"
                            className="max-h-56 w-auto object-contain rounded-xl"
                          />
                        </div>
                      ) : (
                        <div className="h-44 rounded-2xl border-2 border-dashed border-teal-300 bg-white flex flex-col items-center justify-center p-4 text-center text-xs text-slate-500">
                          <QrCode className="w-8 h-8 text-teal-500 mb-1.5" />
                          <span>Belum ada foto QRIS (JPG / PNG)</span>
                        </div>
                      )}

                      <label className="w-full py-2.5 px-3 bg-white border-2 border-teal-400 hover:border-teal-600 rounded-xl text-xs font-extrabold text-teal-800 flex items-center justify-center gap-2 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>
                          {qrisFile
                            ? qrisFile.name.slice(0, 22)
                            : driverAccount?.driverQrisImageUrl
                              ? 'Ganti Foto QRIS (JPG/PNG)'
                              : 'Pilih Foto QRIS (JPG/PNG)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/jpg,image/png,.jpg,.jpeg,.png"
                          onChange={handleQrisFileChange}
                          disabled={!isDriverSelfOwner || isSavingQris}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="md:col-span-8 space-y-3">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-800 mb-1">
                          Ketik Atas Nama Pemilik QRIS Disini
                        </label>
                        <input
                          type="text"
                          value={qrisOwnerName}
                          maxLength={120}
                          disabled={!isDriverSelfOwner || isSavingQris}
                          onChange={(e) => {
                            dirtyQrisOwnerRef.current = true;
                            setQrisOwnerName(e.target.value);
                            setQrisFeedback(null);
                          }}
                          placeholder="Contoh: Ahmad Santoso"
                          className="w-full px-3.5 py-2.5 bg-white border border-teal-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>

                      {qrisFeedback && (
                        <div
                          className={`p-2.5 rounded-xl text-xs font-bold border ${
                            qrisFeedback.type === 'success'
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                              : 'bg-rose-50 border-rose-300 text-rose-800'
                          }`}
                        >
                          {qrisFeedback.text}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleDownloadDriverQris()}
                          disabled={
                            !(qrisPreviewUrl || driverAccount?.driverQrisImageUrl)
                          }
                          className="py-3 px-4 bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 border-2 border-teal-400 disabled:border-slate-200 text-teal-800 font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Download className="w-4 h-4" />
                          <span>DOWNLOAD QRIS</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveDriverQris()}
                          disabled={!isDriverSelfOwner || isSavingQris}
                          className="py-3 px-4 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed"
                        >
                          {isSavingQris ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Save className="w-4 h-4" />
                          )}
                          <span>
                            {isSavingQris ? 'MENYIMPAN QRIS...' : 'SIMPAN QRIS'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* KOLOM 2 s/d KOLOM 15 — 14 E-WALLET & BANK INDEPENDEN */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {DRIVER_PAYMENT_PROVIDERS.map((provider) => {
                    const draft = providerDrafts[provider.id] || {
                      number: '',
                      ownerName: '',
                    };
                    const savedNumber = String(
                      driverAccount?.[provider.numberField] || '',
                    ).trim();
                    const savedOwner = String(
                      driverAccount?.[provider.ownerField] || '',
                    ).trim();
                    const isSaved = Boolean(savedNumber);
                    const isSavingThis = savingProviderId === provider.id;
                    const isCopiedThis = copiedProviderId === provider.id;
                    const fb = providerFeedback[provider.id];

                    return (
                      <div
                        key={provider.id}
                        className={`rounded-2xl border-2 p-4 space-y-2.5 transition-colors ${
                          isSaved
                            ? 'bg-emerald-50/40 border-emerald-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              style={{
                                backgroundColor: provider.bgHex,
                                color: provider.textHex,
                              }}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-black tracking-wide"
                            >
                              {provider.shortLabel}
                            </span>
                            <span className="text-[11px] font-extrabold text-slate-500">
                              Kolom {provider.columnNumber}
                            </span>
                          </div>
                          {isSaved && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Tersimpan
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-bold text-slate-800">
                          {provider.inputLabel}
                        </p>

                        <div className="space-y-2">
                          <input
                            type="tel"
                            inputMode="numeric"
                            value={draft.number}
                            maxLength={40}
                            disabled={!isDriverSelfOwner || isSavingThis}
                            onChange={(e) => {
                              const digitsOnly = e.target.value.replace(
                                /\D/g,
                                '',
                              );
                              dirtyProviderKeysRef.current.add(provider.id);
                              setProviderDrafts((prev) => ({
                                ...prev,
                                [provider.id]: {
                                  number: digitsOnly,
                                  ownerName:
                                    prev[provider.id]?.ownerName ??
                                    savedOwner,
                                },
                              }));
                            }}
                            placeholder={provider.numberPlaceholder}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-bold tabular-nums text-slate-900 focus:outline-none focus:border-teal-600"
                          />
                          <input
                            type="text"
                            value={draft.ownerName}
                            maxLength={120}
                            disabled={!isDriverSelfOwner || isSavingThis}
                            onChange={(e) => {
                              const val = e.target.value;
                              dirtyProviderKeysRef.current.add(provider.id);
                              setProviderDrafts((prev) => ({
                                ...prev,
                                [provider.id]: {
                                  number:
                                    prev[provider.id]?.number ?? savedNumber,
                                  ownerName: val,
                                },
                              }));
                            }}
                            placeholder={`${provider.ownerLabel} (${provider.ownerPlaceholder})`}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-teal-600"
                          />
                        </div>

                        {fb && (
                          <p
                            className={`text-[11px] font-extrabold ${
                              fb.type === 'success'
                                ? 'text-emerald-700'
                                : 'text-rose-600'
                            }`}
                          >
                            {fb.text}
                          </p>
                        )}

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyProviderDraftNumber(provider)
                            }
                            disabled={!(draft.number.trim() || savedNumber)}
                            className="px-3 py-2 bg-white hover:bg-slate-100 disabled:bg-slate-100 disabled:text-slate-400 border border-slate-300 text-slate-700 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isCopiedThis ? 'DISALIN!' : 'SALIN'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleSaveDriverProviderColumn(provider)
                            }
                            disabled={!isDriverSelfOwner || isSavingThis}
                            className="flex-1 py-2 px-3 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                          >
                            {isSavingThis ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Save className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isSavingThis
                                ? 'MENYIMPAN...'
                                : provider.saveButtonText}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* PANEL MULTI-ORDER KHUSUS DRIVER PAKET PRIORITAS (MAKSIMAL 30 ORDER BERSAMAAN) */}
          {(driverOngoingOrders.length > 0 ||
            (driver.isOnline && driverWaitingOrders.length > 0)) && (
            <div
              className={`border-2 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 ${
                isPriorityActive
                  ? 'bg-amber-50 border-amber-400'
                  : 'bg-teal-50/70 border-teal-400'
              }`}
            >
              <div
                className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${
                  isPriorityActive ? 'border-amber-200' : 'border-teal-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isPriorityActive ? (
                    <Crown className="w-5 h-5 text-amber-600 shrink-0" />
                  ) : (
                    <ShoppingBag className="w-5 h-5 text-teal-700 shrink-0" />
                  )}
                  <div>
                    <h2
                      className={`font-display text-base sm:text-lg font-extrabold ${
                        isPriorityActive ? 'text-amber-950' : 'text-teal-950'
                      }`}
                    >
                      {isPriorityActive
                        ? 'PANEL ORDER PAKET PRIORITAS (Maksimal 30 Order Bersamaan)'
                        : 'DAFTAR ORDER MASUK & ORDER BERJALAN (Maksimal 3 Order)'}
                    </h2>
                    <p
                      className={`text-xs ${
                        isPriorityActive ? 'text-amber-900' : 'text-teal-900'
                      }`}
                    >
                      {isPriorityActive
                        ? 'Order baru Customer diprioritaskan ke Anda. Bebas pilih order mana yang ingin diterima atau sedang dijalankan.'
                        : 'Order masuk dari Customer ditampilkan real-time di bawah. Tekan TERIMA untuk mengambil order.'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-xl text-white text-xs font-extrabold tabular-nums ${
                    isPriorityActive ? 'bg-amber-500' : 'bg-teal-600'
                  }`}
                >
                  {driverOngoingOrders.length} Berjalan ·{' '}
                  {driverWaitingOrders.length} Masuk (Maks{' '}
                  {isPriorityActive ? 30 : 3})
                </span>
              </div>

              {driverOngoingOrders.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-slate-900">
                    Order Berjalan Anda ({driverOngoingOrders.length}/
                    {isPriorityActive ? 30 : 3}) — Ketuk untuk Kelola di Peta &amp;
                    Tracker:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {driverOngoingOrders
                      .slice(0, isPriorityActive ? 30 : 3)
                      .map((ord) => {
                        const isPicked =
                          (selectedPriorityOrderId || activeOrder?.id) ===
                          ord.id;
                        return (
                          <button
                            key={ord.id}
                            type="button"
                            onClick={() => onSelectPriorityOrder?.(ord.id)}
                            className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer space-y-1 ${
                              isPicked
                                ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                                : 'bg-white text-slate-800 border-amber-200 hover:border-teal-500'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold">
                              <span>{ord.id}</span>
                              <span>{ord.status}</span>
                            </div>
                            <p className="text-xs font-extrabold truncate">
                              {ord.customerName} · {ord.pickupLocation.name}
                            </p>
                            <p
                              className={`text-[11px] tabular-nums ${
                                isPicked ? 'text-teal-100' : 'text-slate-500'
                              }`}
                            >
                              {ord.distanceKm} KM · Ongkir{' '}
                              {formatRupiah(ord.deliveryFeeEstimate)}
                            </p>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {driver.isOnline && driverWaitingOrders.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-slate-900">
                    Order Masuk Siap Dipilih ({driverWaitingOrders.length}):
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                    {driverWaitingOrders.slice(0, 30).map((ord) => (
                      <article
                        key={ord.id}
                        className="bg-white border-2 border-teal-300 rounded-xl p-3.5 shadow-xs space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-extrabold text-teal-800">
                              {ord.id}
                              {ord.priorityOnly ? ' · JALUR PRIORITAS' : ''}
                            </p>
                            <p className="font-display text-sm font-extrabold text-slate-900">
                              {ord.customerName}
                            </p>
                          </div>
                          <span className="font-extrabold text-teal-700 tabular-nums shrink-0">
                            Ongkir {formatRupiah(ord.deliveryFeeEstimate)}
                          </span>
                        </div>
                        <p className="text-slate-700">
                          <strong>Warung:</strong> {ord.pickupLocation.name} ·{' '}
                          <strong>Jarak:</strong> {ord.distanceKm} KM
                        </p>
                        <p className="text-slate-600 truncate">
                          <strong>Tujuan:</strong> {ord.dropoffLocation.address}
                        </p>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              onAcceptSpecificOrder
                                ? onAcceptSpecificOrder(ord.id)
                                : onAcceptOrder()
                            }
                            className="py-2 px-3 bg-teal-600 hover:bg-teal-700 text-white font-extrabold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>TERIMA</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRejectSpecificOrder
                                ? onRejectSpecificOrder(ord.id)
                                : onRejectOrder()
                            }
                            className="py-2 px-3 bg-white border border-rose-300 hover:bg-rose-50 text-rose-700 font-extrabold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>TOLAK</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            {isOngoingOrder && activeOrder ? (
              <>
                {!driver.isOnline && (
                  <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 text-xs font-extrabold text-amber-950 flex items-center justify-between gap-3">
                    <span>
                      Kamu sedang OFFLINE (order baru tidak masuk). Selesaikan
                      order yang sedang berjalan ini.
                    </span>
                    {isGoOnlineUnlocked && (
                      <button
                        type="button"
                        disabled={isTogglingOnline}
                        onClick={onToggleOnline}
                        className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white rounded-xl text-[11px] font-extrabold shrink-0 cursor-pointer"
                      >
                        {isTogglingOnline ? 'MENYIMPAN...' : 'NYALAKAN ONLINE'}
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : null}

            {!driver.isOnline && !(isOngoingOrder && activeOrder) ? (
              <div className="bg-white border-2 border-slate-300 rounded-2xl p-6 text-center shadow-sm">
                <div
                  className={`w-14 h-14 rounded-2xl text-white flex items-center justify-center mx-auto mb-3 shadow-md ${
                    isGoOnlineUnlocked ? 'bg-teal-600' : 'bg-slate-400'
                  }`}
                >
                  {isGoOnlineUnlocked ? (
                    <Power className="w-7 h-7" />
                  ) : (
                    <Lock className="w-7 h-7" />
                  )}
                </div>
                <h2 className="font-display text-xl font-extrabold text-slate-900">
                  {!isGoOnlineUnlocked
                    ? 'Menunggu Persetujuan Admin'
                    : 'Kamu OFFLINE - Nyalakan untuk terima order'}
                </h2>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {!isGoOnlineUnlocked
                    ? 'Tombol GO ONLINE terkunci oleh sistem. Silakan pilih paket di atas, lakukan transfer ke nomor Admin, upload bukti pembayaran, dan tunggu ACC Admin.'
                    : 'Saat OFFLINE, Anda tidak menerima orderan baru dan tidak tampil di peta Customer. Paket Anda aktif — ketuk tombol di bawah untuk GO ONLINE.'}
                </p>
                {driver.location.lat !== 0 && (
                  <p className="mt-2.5 text-[11px] font-bold text-slate-700 bg-slate-100 rounded-xl px-3 py-1.5 inline-block tabular-nums">
                    Lokasi Terakhir: {driver.location.lat.toFixed(5)},{' '}
                    {driver.location.lng.toFixed(5)}
                  </p>
                )}
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={!isGoOnlineUnlocked || isTogglingOnline}
                    onClick={() => {
                      if (!isGoOnlineUnlocked || isTogglingOnline) return;
                      onToggleOnline();
                    }}
                    className={`w-full py-4 px-5 text-base font-display font-black rounded-2xl transition-colors flex items-center justify-center gap-2 ${
                      !isGoOnlineUnlocked || isTogglingOnline
                        ? 'bg-slate-300 text-slate-600 border-2 border-slate-400 cursor-not-allowed'
                        : 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer shadow-md'
                    }`}
                  >
                    {isTogglingOnline ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : !isGoOnlineUnlocked ? (
                      <Lock className="w-5 h-5" />
                    ) : (
                      <Power className="w-5 h-5" />
                    )}
                    <span>
                      {isTogglingOnline
                        ? 'MENYIMPAN STATUS...'
                        : !isGoOnlineUnlocked
                          ? 'Menunggu Persetujuan Admin'
                          : 'GO ONLINE SEKARANG'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled
                    className="px-5 py-2.5 bg-slate-100 text-slate-400 border border-slate-200 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <Video className="w-4 h-4" />
                    <span>Video Call Customer (Butuh Orderan Aktif)</span>
                  </button>
                </div>
              </div>
            ) : isWaitingDecision && activeOrder && !(isOngoingOrder && activeOrder) ? (
              <div className="bg-white border-2 border-teal-500 rounded-2xl p-5 shadow-md space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-extrabold text-teal-700">
                        ORDERAN MUBA DELIVERY FOOD BARU MASUK · {activeOrder.id}
                      </p>
                      {dispatchInfo && (
                        <span className="px-2 py-0.5 bg-teal-100 text-teal-900 rounded-md text-[10px] font-extrabold">
                          {dispatchInfo.priorityLabel}
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
                      Nama Customer: {activeOrder.customerName}
                    </h2>
                  </div>
                  <span className="text-xs font-bold text-slate-700 tabular-nums shrink-0">
                    {activeOrder.distanceKm} km · {activeOrder.etaMinutes} mnt
                  </span>
                </div>

                {dispatchInfo && (
                  <div className="p-3 bg-amber-50 border-2 border-amber-300 rounded-2xl text-xs font-extrabold text-amber-950 tabular-nums">
                    {dispatchInfo.notificationLine}
                  </div>
                )}

                <div className="space-y-3 bg-teal-50/50 border border-teal-200 rounded-2xl p-4 text-xs sm:text-sm">
                  <div className="flex items-start gap-2.5">
                    <User className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] font-bold text-slate-500">
                        Nama Customer
                      </p>
                      <p className="font-display font-extrabold text-slate-900 text-base">
                        {activeOrder.customerName}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-teal-100 pt-2.5 flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] font-bold text-slate-500">
                        Titik Lokasi Pemesanan Makanan dan Minuman
                      </p>
                      <p className="font-bold text-teal-900 mt-0.5">
                        {activeOrder.pickupLocation.name}
                      </p>
                      <p className="text-xs text-slate-600">
                        {activeOrder.pickupLocation.address}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-teal-100 pt-2.5 flex items-start gap-2.5">
                    <Utensils className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <div className="w-full">
                      <p className="text-[11px] font-bold text-slate-500 mb-1">
                        Nama Makanan dan Minuman
                      </p>
                      <ul className="space-y-2">
                        {activeOrder.items.map((item) => {
                          const isUnpriced = isItemMenyusul(item.food);
                          const isCustomerManual = isItemCustomerManual(
                            item.food,
                          );
                          const itemStatus = resolveItemPriceStatus(item.food);
                          return (
                            <li
                              key={item.food.id}
                              className="space-y-1.5 text-slate-800"
                            >
                              <div className="flex justify-between items-start gap-2">
                                <span>
                                  {isUnpriced
                                    ? `${item.food.name} - Harga Menyusul`
                                    : item.food.name}{' '}
                                  <strong className="tabular-nums text-teal-800">
                                    x{item.quantity}
                                  </strong>
                                  {item.notes ? ` (${item.notes})` : ''}
                                </span>
                                <span className="font-semibold tabular-nums shrink-0 text-right">
                                  {isUnpriced
                                    ? 'Harga Menyusul'
                                    : formatRupiah(
                                        item.food.price * item.quantity,
                                      )}
                                </span>
                              </div>
                              {isCustomerManual && (
                                <span className="inline-block px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded-md text-[10px] font-extrabold">
                                  Harga Manual Customer (Read-Only)
                                </span>
                              )}
                              {itemStatus === 'MANUAL_DRIVER' && (
                                <span className="inline-block px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md text-[10px] font-extrabold">
                                  Harga Diisi Driver
                                </span>
                              )}
                              {isUnpriced && (
                                <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                                  Harga menyusul - Terima order dulu untuk mengisi harga dari warung
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  <div className="border-t border-teal-100 pt-2.5 flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] font-bold text-slate-500">
                        Titik Lokasi Rumah Customer / Alamat Penghantaran
                      </p>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {activeOrder.dropoffLocation.address}
                      </p>
                      {activeOrder.dropoffLocation.landmark && (
                        <p className="text-xs text-teal-700 font-semibold mt-0.5">
                          Patokan: {activeOrder.dropoffLocation.landmark}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-teal-200 space-y-1.5 text-xs sm:text-sm">
                    <div className="flex justify-between text-slate-700">
                      <span>Jarak:</span>
                      <span className="font-extrabold text-slate-900 tabular-nums">
                        {activeOrder.distanceKm} KM
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>Ongkir (Otomatis Terkunci):</span>
                      <span className="font-extrabold text-teal-700 tabular-nums">
                        {formatRupiah(activeOrder.deliveryFeeEstimate)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>Harga Makanan:</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {activeOrder.items.some((i) => isItemMenyusul(i.food))
                          ? activeOrder.subtotal > 0
                            ? `${formatRupiah(activeOrder.subtotal)} (+ Harga Menyusul)`
                            : 'Menunggu harga dari Driver'
                          : formatRupiah(activeOrder.subtotal)}
                      </span>
                    </div>
                    {activeOrder.items.some((i) => isItemMenyusul(i.food)) && (
                      <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                        Total sementara belum termasuk item menyusul
                      </p>
                    )}
                    <div className="pt-1.5 border-t border-teal-200 flex justify-between text-sm font-extrabold text-slate-900">
                      <span>TOTAL BAYAR</span>
                      <span className="text-teal-700 tabular-nums">
                        {formatRupiah(activeOrder.totalEstimate)}
                        {activeOrder.items.some((i) => isItemMenyusul(i.food))
                          ? ' (Sementara)'
                          : ''}
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-teal-200 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-600">
                        Metode Bayar Customer:
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg font-extrabold ${
                          activeOrder.paymentMethod === 'qris_ewallet_driver'
                            ? 'bg-teal-600 text-white'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {activeOrder.paymentMethodLabel ||
                          activeOrder.metodeBayar ||
                          'Bayar Tunai (COD)'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* KARTU KHUSUS PATOKAN DARI CUSTOMER DI ATAS TOMBOL NAVIGASI */}
                {renderPatokanReadOnlyCard()}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onAcceptOrder}
                    className="py-3.5 px-4 bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-teal-600/20 transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>TERIMA ORDER</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRejectOrder}
                    className="py-3.5 px-4 bg-white border-2 border-rose-200 hover:bg-rose-50 text-rose-700 font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>TOLAK</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenChat}
                    disabled={!hasActiveOrder}
                    title="Terima order terlebih dahulu untuk membuka Chat Customer"
                    className="py-3.5 px-4 bg-teal-50 hover:bg-teal-100 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-teal-800 border-2 border-teal-300 font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-teal-600" />
                    <span>CHAT (TERIMA DULU)</span>
                  </button>
                </div>
              </div>
            ) : isOngoingOrder && activeOrder ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-bold text-teal-700">
                      Orderan MUBA DELIVERY FOOD Aktif · {activeOrder.id}
                    </p>
                    <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                      {activeOrder.customerName}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenChat}
                      className="relative p-2.5 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-xl border border-teal-200 cursor-pointer"
                      aria-label="Chat Customer"
                    >
                      <MessageSquare className="w-4 h-4" />
                      {unreadMessages > 0 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-teal-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {unreadMessages}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenVideoCall}
                      disabled={!hasActiveOrder}
                      title={
                        hasActiveOrder
                          ? 'Buka Video / Voice Call WebRTC dengan Customer'
                          : 'Video Call hanya aktif selama orderan berjalan'
                      }
                      className="p-2.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-xl cursor-pointer"
                      aria-label="Video Call Customer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3 bg-slate-50 rounded-xl p-3.5 text-xs">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">
                        Penjemputan Makanan
                      </p>
                      <p className="font-medium text-teal-800 mt-0.5">
                        {activeOrder.pickupLocation.name}
                      </p>
                      <p className="text-slate-600">
                        {activeOrder.pickupLocation.address}
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-slate-200 pt-2.5 flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-slate-900 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">
                        Pengantaran ke Customer
                      </p>
                      <p className="font-medium text-slate-800 mt-0.5">
                        {activeOrder.dropoffLocation.name}
                      </p>
                      <p className="text-slate-600">
                        {activeOrder.dropoffLocation.address}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-2.5 space-y-2">
                    <p className="font-bold text-slate-900">
                      Daftar Pesanan &amp; Rincian Ongkir Otomatis
                    </p>
                    <ul className="space-y-2">
                      {activeOrder.items.map((item) => {
                        const isUnpriced = isItemMenyusul(item.food);
                        const isCustomerManual = isItemCustomerManual(
                          item.food,
                        );
                        const canDriverEdit =
                          isItemDriverEditable(item.food) &&
                          activeOrder.status !== OrderStatus.SAMPAI &&
                          activeOrder.status !== OrderStatus.DITOLAK &&
                          activeOrder.status !== OrderStatus.SELESAI;
                        const itemStatus = resolveItemPriceStatus(item.food);
                        const isEditing =
                          isUnpriced || editingFoodId === item.food.id;
                        const isSavingThis = savingPriceFoodId === item.food.id;
                        const draftVal =
                          driverPriceDrafts[item.food.id] ??
                          (item.food.price > 0 ? String(item.food.price) : '');
                        const rowError = driverPriceErrors[item.food.id];

                        return (
                          <li
                            key={item.food.id}
                            className="space-y-1.5 text-slate-800"
                          >
                            <div className="flex justify-between items-start gap-2">
                              <span>
                                {item.quantity}x{' '}
                                {isUnpriced
                                  ? `${item.food.name} - Harga Menyusul`
                                  : item.food.name}
                              </span>
                              <span className="font-bold tabular-nums shrink-0">
                                {isUnpriced
                                  ? 'Menunggu Driver'
                                  : formatRupiah(
                                      item.food.price * item.quantity,
                                    )}
                              </span>
                            </div>

                            {isCustomerManual && (
                              <span className="inline-block px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded-md text-[10px] font-extrabold">
                                Harga Manual Customer (Terkunci · Read-Only)
                              </span>
                            )}

                            {itemStatus === 'MANUAL_DRIVER' && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-block px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md text-[10px] font-extrabold">
                                  Harga Diisi Driver
                                </span>
                                {canDriverEdit && onUpdateOrderItemPrice && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingFoodId(
                                        editingFoodId === item.food.id
                                          ? null
                                          : item.food.id,
                                      );
                                      setDriverPriceDrafts((prev) => ({
                                        ...prev,
                                        [item.food.id]:
                                          item.food.price > 0
                                            ? String(item.food.price)
                                            : '',
                                      }));
                                      setDriverPriceErrors((prev) => ({
                                        ...prev,
                                        [item.food.id]: null,
                                      }));
                                    }}
                                    className="px-2.5 py-0.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 text-[11px] font-extrabold rounded-md cursor-pointer"
                                  >
                                    {editingFoodId === item.food.id
                                      ? 'Tutup'
                                      : 'Ubah Harga Warung'}
                                  </button>
                                )}
                              </div>
                            )}

                            {canDriverEdit &&
                              isEditing &&
                              onUpdateOrderItemPrice && (
                                <div className="p-2.5 bg-amber-50/90 border border-amber-300 rounded-xl space-y-2">
                                  <p className="text-[11px] font-extrabold text-amber-950">
                                    {isUnpriced
                                      ? 'Harga menyusul - Silakan isi harga dari warung'
                                      : 'Ubah harga menu dari warung (Driver)'}
                                  </p>
                                  <div className="flex flex-col sm:flex-row gap-2">
                                    <input
                                      type="number"
                                      min={1}
                                      step={500}
                                      disabled={isSavingThis}
                                      value={draftVal}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setDriverPriceDrafts((prev) => ({
                                          ...prev,
                                          [item.food.id]: v,
                                        }));
                                        setDriverPriceErrors((prev) => ({
                                          ...prev,
                                          [item.food.id]: null,
                                        }));
                                      }}
                                      placeholder="Harga per porsi dari warung (Rp)"
                                      className="flex-1 px-2.5 py-1.5 bg-white border border-amber-400 rounded-lg text-xs font-bold tabular-nums focus:outline-none focus:border-teal-600"
                                    />
                                    <button
                                      type="button"
                                      disabled={isSavingThis}
                                      onClick={() =>
                                        void handleSaveManualPrice(
                                          activeOrder.id,
                                          item.food.id,
                                        )
                                      }
                                      className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-400 text-white text-xs font-extrabold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1 shrink-0"
                                    >
                                      {isSavingThis && (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      )}
                                      <span>SIMPAN HARGA DARI DRIVER</span>
                                    </button>
                                  </div>
                                  {rowError && (
                                    <p className="text-[11px] font-bold text-rose-600">
                                      {rowError}
                                    </p>
                                  )}
                                </div>
                              )}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="pt-2 border-t border-slate-200 space-y-1">
                      <div className="flex justify-between text-slate-700">
                        <span>Jarak:</span>
                        <span className="font-extrabold text-slate-900 tabular-nums">
                          {activeOrder.distanceKm} KM
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-700">
                        <span>Ongkir (Terkunci):</span>
                        <span className="font-extrabold text-teal-700 tabular-nums">
                          {formatRupiah(activeOrder.deliveryFeeEstimate)}
                        </span>
                      </div>
                      {activeOrder.items.some((i) => isItemMenyusul(i.food)) && (
                        <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                          Total sementara belum termasuk item menyusul
                        </p>
                      )}
                      <div className="flex justify-between font-extrabold text-slate-900 pt-1 border-t border-slate-200">
                        <span>TOTAL BAYAR:</span>
                        <span className="text-teal-700 tabular-nums">
                          {formatRupiah(activeOrder.totalEstimate)}
                          {activeOrder.items.some((i) => isItemMenyusul(i.food))
                            ? ' (Sementara)'
                            : ''}
                        </span>
                      </div>
                      <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-600">
                          Metode Bayar Customer:
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg font-extrabold ${
                            activeOrder.paymentMethod === 'qris_ewallet_driver'
                              ? 'bg-teal-600 text-white'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {activeOrder.paymentMethodLabel ||
                            activeOrder.metodeBayar ||
                            'Bayar Tunai (COD)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* KARTU KHUSUS PATOKAN DARI CUSTOMER DI ATAS TOMBOL NAVIGASI */}
                {renderPatokanReadOnlyCard()}

                {/* 2 TOMBOL NAVIGASI WAJIB UNTUK DRIVER */}
                <div
                  onClickCapture={(e) => {
                    const anchor = (e.target as HTMLElement | null)?.closest('a');
                    if (!anchor) return;
                    const href = anchor.getAttribute('href') || '';
                    if (href.includes('google.com/maps')) {
                      void logDriverDeepLinkClick(
                        'click_nav_dropoff',
                        'google_maps',
                      );
                    } else if (href.includes('waze.com')) {
                      void logDriverDeepLinkClick('click_nav_dropoff', 'waze');
                    }
                  }}
                >
                  <NavigationActionButtons
                    customerCoords={activeOrder.dropoffLocation.coords}
                    customerLabel={activeOrder.dropoffLocation.address}
                    onOpenInAppRoute={onOpenFullscreenGps}
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">
                    Alur Pengantaran Berurutan Real-Time MUBA DELIVERY FOOD
                  </p>

                  {dispatchInfo && (
                    <div className="p-2.5 bg-teal-50 border border-teal-200 rounded-xl text-[11px] font-extrabold text-teal-900 tabular-nums">
                      {dispatchInfo.notificationLine}
                    </div>
                  )}

                  {driverOrderError && (
                    <div className="p-3 bg-rose-50 border-2 border-rose-300 rounded-xl text-xs font-extrabold text-rose-900 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{driverOrderError}</span>
                      </span>
                      {onClearDriverOrderError && (
                        <button
                          type="button"
                          onClick={onClearDriverOrderError}
                          className="p-1 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer shrink-0"
                          aria-label="Tutup pesan error step"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {(() => {
                    const currentStepNum = getDeliveryStepNumber(activeOrder.status);
                    const stepTimes = resolveOrderStepTimes(activeOrder);
                    const stepIconMap: Record<
                      OrderStatus,
                      React.ComponentType<{className?: string}>
                    > = {
                      [OrderStatus.MENUNGGU_DRIVER]: Clock,
                      [OrderStatus.DIPESAN]: CheckCircle2,
                      [OrderStatus.MENUJU_RESTO]: Navigation,
                      [OrderStatus.SUDAH_DI_WARUNG]: Store,
                      [OrderStatus.SUDAH_AMBIL_PESANAN]: ShoppingBag,
                      [OrderStatus.DISIAPKAN]: Clock,
                      [OrderStatus.SEDANG_DI_JALAN]: Truck,
                      [OrderStatus.DIANTAR]: Navigation,
                      [OrderStatus.SAMPAI]: MapPin,
                      [OrderStatus.PEMBAYARAN_BERHASIL]: Banknote,
                      [OrderStatus.SELESAI]: CheckCircle2,
                      [OrderStatus.DITOLAK]: X,
                    };

                    return (
                      <div className="grid grid-cols-1 gap-2">
                        {DELIVERY_STEPS_1_TO_9.map((stepDef) => {
                          const isCompleted = currentStepNum >= stepDef.step;
                          const isNextStep = currentStepNum + 1 === stepDef.step;
                          const isSavingThis = updatingStep === stepDef.status;
                          const Icon = stepIconMap[stepDef.status];
                          const completedAt = stepTimes[stepDef.status];

                          if (isCompleted) {
                            return (
                              <div
                                key={stepDef.status}
                                className="w-full py-2.5 px-3.5 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800"
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                  <span className="truncate">
                                    {stepDef.driverButtonLabel} (Terkunci)
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-[11px] tabular-nums shrink-0 text-emerald-700">
                                  <Lock className="w-3 h-3" />
                                  <span>{completedAt || 'Selesai'}</span>
                                </span>
                              </div>
                            );
                          }

                          if (isNextStep) {
                            const isStep9 =
                              stepDef.status === OrderStatus.PEMBAYARAN_BERHASIL;
                            return (
                              <button
                                key={stepDef.status}
                                type="button"
                                disabled={updatingStep !== null}
                                onClick={() => void handleStepClick(stepDef.status)}
                                className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-70 disabled:cursor-wait ${
                                  isStep9
                                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                    : 'bg-teal-600 hover:bg-teal-700 text-white'
                                }`}
                              >
                                {isSavingThis ? (
                                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                                ) : (
                                  <Icon className="w-4 h-4 shrink-0" />
                                )}
                                <span>
                                  {isSavingThis
                                    ? `Menyimpan ${stepDef.driverButtonLabel}...`
                                    : stepDef.driverButtonLabel}
                                </span>
                              </button>
                            );
                          }

                          return (
                            <button
                              key={stepDef.status}
                              type="button"
                              disabled
                              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-between gap-2 bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <Icon className="w-4 h-4 shrink-0" />
                                <span className="truncate">
                                  {stepDef.driverButtonLabel}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold shrink-0">
                                <Lock className="w-3 h-3" />
                                <span>Menunggu Step {stepDef.step - 1}</span>
                              </span>
                            </button>
                          );
                        })}

                        {activeOrder.status === OrderStatus.PEMBAYARAN_BERHASIL ? (
                          <div className="p-3 bg-emerald-50 border-2 border-emerald-400 rounded-xl text-xs font-extrabold text-emerald-950 flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>
                              Pembayaran berhasil — Menunggu Customer menekan
                              tombol <strong>SELESAI</strong> di aplikasinya.
                            </span>
                          </div>
                        ) : (
                          <p className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                            Setelah menekan{' '}
                            <strong>9. PEMBAYARAN BERHASIL</strong>, tunggu
                            Customer menekan tombol <strong>SELESAI</strong> di
                            aplikasinya untuk menuntaskan pesanan &amp; membuka
                            order berikutnya.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="py-2.5 px-3 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-teal-600" />
                    <span>Chat Customer</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenVideoCall}
                    disabled={!hasActiveOrder}
                    className="py-2.5 px-3 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    <span>Video Call VC</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    Tidak ada order yang cocok - Menunggu order PRIORITAS dilepas / Kamu OFFLINE
                  </h2>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    GPS Real HP Anda sedang aktif mengirim lokasi ke Firestore
                    setiap 10 detik (batas jangkauan order maksimal 50 KM).
                    Order baru akan langsung masuk lengkap dengan suara &amp;
                    getar.
                  </p>
                </div>

                {pendingPriorityNotice && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-900 text-left">
                    {pendingPriorityNotice}
                  </div>
                )}

                <div className="pt-1 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled
                    className="px-5 py-2.5 bg-slate-100 text-slate-400 border border-slate-200 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <Video className="w-4 h-4" />
                    <span>Video Call Customer (Butuh Orderan Aktif)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div ref={driverMapContainerRef} className="lg:col-span-7 space-y-4">
            <LiveDeliveryMap
              pickupLocation={displayPickup}
              dropoffLocation={displayDropoff}
              routePath={routePath}
              routeDistanceKm={activeOrder?.distanceKm ?? routeDistanceKm}
              routeEtaMinutes={activeOrder?.etaMinutes ?? routeEtaMinutes}
              deliveryFeeEstimate={activeOrder?.deliveryFeeEstimate}
              isCalculatingRoute={isCalculatingRoute}
              routeError={routeError}
              isCustomerPinLocked={Boolean(activeOrder)}
              onOpenFullscreenGps={onOpenFullscreenGps}
            />
            <div
              onClickCapture={(e) => {
                const anchor = (e.target as HTMLElement | null)?.closest('a');
                if (!anchor) return;
                const href = anchor.getAttribute('href') || '';
                const navAction =
                  activeOrder?.status === OrderStatus.DIPESAN ||
                  activeOrder?.status === OrderStatus.MENUJU_RESTO
                    ? 'click_nav_pickup'
                    : 'click_nav_dropoff';
                if (href.includes('google.com/maps')) {
                  void logDriverDeepLinkClick(navAction, 'google_maps');
                } else if (href.includes('waze.com')) {
                  void logDriverDeepLinkClick(navAction, 'waze');
                }
              }}
            >
              <NavigationActionButtons
                customerCoords={displayDropoff.coords}
                customerLabel={displayDropoff.address}
                onOpenInAppRoute={onOpenFullscreenGps}
              />
            </div>
          </div>
        </div>
        </section>
      )}

      {/* POPUP BESAR ORDER BARU MASUK (Untuk Priority dengan >1 order atau order berjalan, gunakan panel di atas agar tidak menghalangi) */}
      {isWaitingDecision &&
        activeOrder &&
        !(
          isPriorityActive &&
          (driverOngoingOrders.length > 0 || driverWaitingOrders.length > 1)
        ) && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Order Baru Masuk"
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white border-4 border-teal-600 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="bg-teal-600 text-white px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 animate-bounce">
                  <BellRing className="w-6 h-6 text-white" />
                </div>
                <div>
                  <p className="text-xs font-extrabold tracking-wide text-teal-100">
                    TUT TUT TUT! ORDER BARU MASUK
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold">
                    Pesanan MUBA DELIVERY FOOD {activeOrder.id}
                  </h2>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="bg-teal-50/70 border border-teal-200 rounded-2xl p-4 space-y-2.5 text-xs sm:text-sm">
                <div>
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Nama Customer
                  </span>
                  <span className="font-display text-base font-extrabold text-slate-900">
                    {activeOrder.customerName}
                  </span>
                </div>
                <div className="border-t border-teal-100 pt-2">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Titik Lokasi Pemesanan Makanan &amp; Minuman
                  </span>
                  <span className="font-bold text-teal-900">
                    {activeOrder.pickupLocation.name}
                  </span>
                  <span className="block text-xs text-slate-600">
                    {activeOrder.pickupLocation.address}
                  </span>
                </div>
                <div className="border-t border-teal-100 pt-2">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Nama Makanan dan Minuman
                  </span>
                  <span className="font-semibold text-slate-900">
                    {activeOrder.items
                      .map((item) =>
                        isItemMenyusul(item.food)
                          ? `${item.food.name} - Harga Menyusul x${item.quantity}`
                          : `${item.food.name} x${item.quantity}`,
                      )
                      .join(', ')}
                  </span>
                </div>
                <div className="border-t border-teal-100 pt-2">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Titik Lokasi Rumah Customer / Alamat Penghantaran
                  </span>
                  <span className="font-bold text-slate-900">
                    {activeOrder.dropoffLocation.address}
                  </span>
                </div>
                <div className="border-t border-teal-200 pt-2 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500 block">Jarak</span>
                    <span className="font-extrabold text-slate-900 tabular-nums">
                      {activeOrder.distanceKm} KM
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Ongkir Otomatis</span>
                    <span className="font-extrabold text-teal-700 tabular-nums">
                      {formatRupiah(activeOrder.deliveryFeeEstimate)}
                    </span>
                  </div>
                </div>
                {dispatchInfo && (
                  <div className="border-t border-teal-200 pt-2 space-y-1">
                    <span className="inline-block px-2 py-0.5 bg-amber-100 text-amber-900 rounded text-[11px] font-extrabold">
                      {dispatchInfo.priorityLabel}
                    </span>
                    <p className="text-xs font-extrabold text-teal-900 tabular-nums">
                      {dispatchInfo.notificationLine}
                    </p>
                  </div>
                )}
              </div>

              {/* KARTU KHUSUS PATOKAN DARI CUSTOMER DI POPUP ORDER MASUK */}
              {renderPatokanReadOnlyCard()}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={onAcceptOrder}
                  className="py-3.5 px-4 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>TERIMA ORDER</span>
                </button>
                <button
                  type="button"
                  onClick={onRejectOrder}
                  className="py-3.5 px-4 bg-white border-2 border-rose-300 hover:bg-rose-50 text-rose-700 font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>TOLAK</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenChat}
                  disabled={!hasActiveOrder}
                  title="Terima order terlebih dahulu untuk membuka Chat Customer"
                  className="py-3.5 px-4 bg-teal-50 hover:bg-teal-100 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-teal-800 border-2 border-teal-400 font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>CHAT (TERIMA DULU)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RIWAYAT PERSETUJUAN ADMIN (TOP UP & TARIK TUNAI) DI PALING BAWAH HALAMAN DRIVER */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-teal-600 shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
              Riwayat Transaksi Top Up &amp; Tarik Tunai Admin
            </h2>
          </div>
          <span className="text-xs font-bold text-slate-500 tabular-nums">
            {driverWalletRequests.length} Riwayat Tersimpan di Firestore
          </span>
        </div>

        {driverWalletRequests.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">
            Belum ada riwayat pengajuan Top Up atau Tarik Tunai saldo driver.
          </p>
        ) : (
          <div className="space-y-3">
            {driverWalletRequests.map((req) => {
              const isApproved = req.status === 'approved';
              return (
                <article
                  key={req.id}
                  className={`p-4 rounded-2xl border space-y-2 text-xs ${
                    isApproved
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-900">
                      {req.type === 'topup'
                        ? 'TOP UP SALDO DRIVER'
                        : 'TARIK TUNAI SALDO DRIVER'}{' '}
                      ·{' '}
                      <span className="text-teal-700 tabular-nums">
                        {formatRupiah(req.amount)}
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-extrabold ${
                        isApproved
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isApproved && <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>
                        {isApproved
                          ? 'Disetujui Admin Utama'
                          : 'Menunggu Persetujuan Admin'}
                      </span>
                    </span>
                  </div>

                  <div className="text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                    {req.bankName && req.bankAccountNumber && (
                      <span className="tabular-nums">
                        Bank: <strong>{req.bankName}</strong> ·{' '}
                        {req.bankAccountNumber} (a.n{' '}
                        {req.bankAccountHolder || '-'})
                      </span>
                    )}
                    {req.ewalletName && req.ewalletNumber && (
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <EwalletBadgeLogo name={req.ewalletName} size="sm" />
                        <span>
                          <strong>{req.ewalletName}</strong> · {req.ewalletNumber}{' '}
                          (a.n {req.ewalletHolder || '-'})
                        </span>
                      </span>
                    )}
                  </div>

                  {isApproved && (
                    <p className="text-emerald-900 font-semibold leading-relaxed">
                      {req.type === 'topup'
                        ? 'Selamat.! Top up saldo Muba Delivery Food kamu sekarang sudah di setujui oleh admin utama.'
                        : 'Transaksi online anda dalam melakukan aktivitas tarik tunai dari saldo Muba Delivery Food melalui pencairan no. Rek. Milik anda / no. E-wallet milik anda telah disetujui oleh admin utama, mohon untuk menunggu tahap pengiriman / transfer saldo ke rek. pribadi anda / no. e-wallet anda dalam waktu paling maksimal 1x24 jam.'}
                    </p>
                  )}

                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Diajukan: {req.createdAtLabel || '-'}
                    {req.approvedAtLabel
                      ? ` · Disetujui Admin: ${req.approvedAtLabel}`
                      : ''}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>
      {deepLinkToast && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[999] max-w-sm w-[calc(100%-2rem)] px-4 py-3 rounded-2xl shadow-xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
            deepLinkToast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-400'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <span>{deepLinkToast.text}</span>
          <button
            type="button"
            onClick={() => setDeepLinkToast(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {proofModalPreview && (
        <div
          className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setProofModalPreview(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <p className="font-display text-sm font-bold text-slate-900 truncate">
                {proofModalPreview.title}
              </p>
              <button
                type="button"
                onClick={() => setProofModalPreview(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-xl cursor-pointer"
                aria-label="Tutup pratinjau bukti"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ResolvedPhotoImg
              src={proofModalPreview.url}
              alt={proofModalPreview.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
};
