import React, {useEffect, useMemo, useRef, useState} from 'react';
import {doc, onSnapshot} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  BookOpen,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  History,
  Loader2,
  Lock,
  Mail,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageSquare,
  Minus,
  Navigation,
  Phone,
  Plus,
  QrCode,
  Receipt,
  RotateCcw,
  Save,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  User,
  Utensils,
  Video,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AMOEBA_OFFICIAL_INFO,
  AMOEBA_VENUE_GALLERY,
  DIGITAL_MENU_CHAPTERS,
  MENU_BOOK_FILTERS,
} from '../data/digitalMenuBookData';
import {
  INFINITY_CHAPTERS,
  INFINITY_MENU_FILTERS,
  INFINITY_OFFICIAL_INFO,
} from '../data/infinityMenuData';
import {VERIFIED_AMOEBA_WARUNG, VERIFIED_INFINITY_WARUNG} from '../data/menuData';
import {auth, db, handleFirestoreError, OperationType} from '../firebase';
import {calculateLockedDeliveryFee} from '../utils/deliveryPricing';
import {
  calculateOrderAndCartTotals,
  isItemCustomerEditable,
  isItemMenyusul,
  resolveItemPriceStatus,
} from '../utils/manualItemPricing';
import {
  CustomerCheckoutPaymentMethod,
  GUIDE_BOOK_COVER_TITLE,
  GUIDE_BOOK_DEFAULT_CONTENT_TEXT,
  GUIDE_BOOK_DEFAULT_COVER_URL,
} from '../utils/driverPaymentCatalog';
import {
  ActiveOrder,
  CartItem,
  DriverProfile,
  FoodCategory,
  FoodItem,
  GuideBookContent,
  ItemPriceStatus,
  LatLng,
  LocationPoint,
  MenuBookFilter,
  MenuBookRestoFilter,
  OrderStatus,
  PublicDriverLocationDoc,
  WarungInfo,
} from '../types/muba';
import {
  AppInstallAndSharePanel,
  AppInstallSharePanelProps,
} from './AppInstallAndSharePanel';
import {CustomerTrackingFullScreen} from './CustomerTrackingFullScreen';
import {DigitalMenuBookModal} from './DigitalMenuBookModal';
import {DriverPaymentInfo} from './DriverPaymentInfo';
import {
  FullscreenPhotoLightbox,
  LightboxPhotoData,
} from './FullscreenPhotoLightbox';
import {LiveDeliveryMap} from './LiveDeliveryMap';
import {MenuDetailModal} from './MenuDetailModal';
import {MUBA_LOGO_SRC} from './MubaLogo';
import {OrderTrackingCard} from './OrderTrackingCard';
import {
  geocodeManualAddressOnServer,
  reverseGeocodeAndSnapOnServer,
  snapCoordsToRoadOnServer,
} from '../services/geoService';
import {
  enqueuePendingPatokanSync,
  ensureDefaultGuideBookInFirestore,
  MAX_PATOKAN_LENGTH,
  PATOKAN_ALAMAT_DRAFT_KEY,
  PATOKAN_WARUNG_DRAFT_KEY,
  sanitizePatokanInputLive,
  sanitizePatokanText,
  updateOrderPatokanInFirestore,
} from '../services/firebaseService';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';

export type CustomerSubTab = 'order' | 'history';

interface CustomerViewProps {
  activeSubTab: CustomerSubTab;
  onChangeSubTab: (tab: CustomerSubTab) => void;
  warungs: WarungInfo[];
  menuItems: FoodItem[];
  pickupLocation: LocationPoint;
  dropoffLocation: LocationPoint;
  driver: DriverProfile;
  hasAnyOnlineDriver: boolean;
  onlineDrivers?: PublicDriverLocationDoc[];
  driverToWarungKm: number | null;
  driverToCustomerKm: number | null;
  cart: CartItem[];
  activeOrder: ActiveOrder | null;
  hasActiveOrder: boolean;
  customerHistory: ActiveOrder[];
  routePath: LatLng[];
  routeDistanceKm: number;
  routeEtaMinutes: number;
  serverDeliveryFeeEstimate: number;
  isCalculatingRoute: boolean;
  routeError: string | null;
  isDropoffPinLocked: boolean;
  dropoffFixUsedCount: number;
  isDropoffPinPermanentlyLocked: boolean;
  unreadMessages: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  onChangeCustomerName: (name: string) => void;
  onChangeCustomerPhone: (phone: string) => void;
  onChangeCustomerEmail?: (email: string) => void;
  onSaveCustomerProfile: () => void;
  onCompleteOrderByCustomer: (orderId: string) => void;
  onChangePickup: (loc: LocationPoint) => void;
  onChangeDropoff: (loc: LocationPoint) => void;
  onLockDropoffPin: (loc: LocationPoint) => void;
  onRequestFixDropoffOnce: () => void;
  onAddToCart: (food: FoodItem, notes?: string) => void;
  onSelectMenuFromBook: (food: FoodItem) => void;
  onUpdateCartItemNotes: (foodId: string, notes: string) => void;
  onUpdateCartItemPrice: (
    foodId: string,
    manualPrice: number,
    nextStatus?: ItemPriceStatus,
  ) => void;
  onUpdateOrderItemPrice: (
    orderId: string,
    foodId: string,
    manualPrice: number,
  ) => Promise<void> | void;
  onUpdateQuantity: (foodId: string, delta: number) => void;
  onRemoveFromCart: (foodId: string) => void;
  onClearCart: () => void;
  onPlaceOrder: () => void;
  onReorderFromHistory: (order: ActiveOrder) => void;
  onOpenReceipt: (order: ActiveOrder) => void;
  onSubmitRating: (orderId: string, stars: number, review: string) => void;
  onOpenChat: () => void;
  onOpenVideoCall: () => void;
  onOpenFullscreenGps: () => void;
  onResetOrder: () => void;
  savedPickups: LocationPoint[];
  savedFoodAddresses: LocationPoint[];
  savedAddresses: LocationPoint[];
  onSaveLocationPoint: (
    kind: 'pickup' | 'food' | 'dropoff',
    point: LocationPoint,
  ) => void;
  onDeleteLocationPoint: (
    kind: 'pickup' | 'food' | 'dropoff',
    point: LocationPoint,
  ) => void;
  patokanWarungDraft: string;
  patokanAlamatDraft: string;
  onChangePatokanWarungDraft: (value: string) => void;
  onChangePatokanAlamatDraft: (value: string) => void;
  selectedCheckoutPaymentMethod?: CustomerCheckoutPaymentMethod | null;
  savedCheckoutPaymentMethod?: CustomerCheckoutPaymentMethod | null;
  onSelectCheckoutPaymentMethod?: (
    method: CustomerCheckoutPaymentMethod,
  ) => void;
  onSaveCheckoutPaymentMethod?: (
    method: CustomerCheckoutPaymentMethod,
  ) => void;
  stepBanner?: {
    orderId: string;
    stepNumber: number;
    title: string;
    message: string;
    timeLabel: string;
  } | null;
  onDismissStepBanner?: () => void;
  appInstallShareProps: AppInstallSharePanelProps;
}

const DEFAULT_CUSTOM_FOOD_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none">
    <rect width="160" height="160" rx="24" fill="#F0FDFA"/>
    <circle cx="80" cy="84" r="46" fill="#FFFFFF" stroke="#0D9488" stroke-width="4"/>
    <circle cx="80" cy="84" r="32" fill="#CCFBF1"/>
    <path d="M58 58v26M52 58v16c0 4 3 7 6 7s6-3 6-7V58M98 58v52M98 58c7 0 11 7 11 16 0 7-4 12-11 12" stroke="#0F766E" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
)}`;

export const CustomerView: React.FC<CustomerViewProps> = ({
  activeSubTab,
  onChangeSubTab,
  warungs,
  menuItems,
  pickupLocation,
  dropoffLocation,
  driver,
  hasAnyOnlineDriver,
  onlineDrivers = [],
  driverToWarungKm,
  driverToCustomerKm,
  cart,
  activeOrder,
  hasActiveOrder,
  customerHistory,
  routePath,
  routeDistanceKm,
  routeEtaMinutes,
  serverDeliveryFeeEstimate,
  isCalculatingRoute,
  routeError,
  isDropoffPinLocked,
  dropoffFixUsedCount,
  isDropoffPinPermanentlyLocked,
  unreadMessages,
  customerName,
  customerPhone,
  customerEmail,
  onChangeCustomerName,
  onChangeCustomerPhone,
  onChangeCustomerEmail,
  onSaveCustomerProfile,
  onCompleteOrderByCustomer,
  onChangePickup,
  onChangeDropoff,
  onLockDropoffPin,
  onRequestFixDropoffOnce,
  onAddToCart,
  onSelectMenuFromBook,
  onUpdateCartItemNotes,
  onUpdateCartItemPrice,
  onUpdateOrderItemPrice,
  onUpdateQuantity,
  onRemoveFromCart,
  onClearCart,
  onPlaceOrder,
  onReorderFromHistory,
  onOpenReceipt,
  onSubmitRating,
  onOpenChat,
  onOpenVideoCall,
  onOpenFullscreenGps,
  onResetOrder,
  savedPickups,
  savedFoodAddresses,
  savedAddresses,
  onSaveLocationPoint,
  onDeleteLocationPoint,
  patokanWarungDraft,
  patokanAlamatDraft,
  onChangePatokanWarungDraft,
  onChangePatokanAlamatDraft,
  selectedCheckoutPaymentMethod = null,
  savedCheckoutPaymentMethod = null,
  onSelectCheckoutPaymentMethod,
  onSaveCheckoutPaymentMethod,
  stepBanner = null,
  onDismissStepBanner,
  appInstallShareProps,
}) => {
  const [showWarungPicker, setShowWarungPicker] = useState(false);
  const [savedPickupMsg, setSavedPickupMsg] = useState<string | null>(null);

  const [foodQuery, setFoodQuery] = useState('');
  const [foodAddressInput, setFoodAddressInput] = useState('');
  const [foodAddressCoords, setFoodAddressCoords] = useState<LatLng | null>(
    null,
  );
  const [savedFoodAddressMsg, setSavedFoodAddressMsg] = useState<string | null>(
    null,
  );
  const [isMenuBookOpen, setIsMenuBookOpen] = useState(false);
  const [isTrackingFullScreenOpen, setIsTrackingFullScreenOpen] =
    useState(false);
  const handleOpenCustomerTracking = () => {
    if (activeOrder) {
      setIsTrackingFullScreenOpen(true);
    } else {
      onOpenFullscreenGps();
    }
  };
  const [inlineSelectedResto, setInlineSelectedResto] = useState<Exclude<
    MenuBookRestoFilter,
    'Semua Resto'
  > | null>(null);
  const [inlineBookSearch, setInlineBookSearch] = useState('');
  const [inlineBookFilter, setInlineBookFilter] =
    useState<MenuBookFilter>('Semua');
  const [bookSelectedBanner, setBookSelectedBanner] = useState<string | null>(
    null,
  );
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [foodValidationMsg, setFoodValidationMsg] = useState<string | null>(
    null,
  );
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [gpsErrorAlert, setGpsErrorAlert] = useState<string | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [isGeocodingManual, setIsGeocodingManual] = useState(false);
  const [savedAddressMsg, setSavedAddressMsg] = useState<string | null>(null);
  const [mapFocusInfo, setMapFocusInfo] = useState<
    'pickup' | 'dropoff' | null
  >(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<LightboxPhotoData | null>(
    null,
  );
  const [detailItem, setDetailItem] = useState<FoodItem | null>(null);
  const [ratingDrafts, setRatingDrafts] = useState<
    Record<string, {stars: number; review: string}>
  >({});

  const [customerNameError, setCustomerNameError] = useState<string | null>(
    null,
  );
  const [showDriverPhonePanel, setShowDriverPhonePanel] = useState(false);
  const [editingCartPriceId, setEditingCartPriceId] = useState<string | null>(
    null,
  );
  const [manualCartPriceInput, setManualCartPriceInput] = useState('');
  const [manualPriceError, setManualPriceError] = useState<string | null>(null);
  const [kolom1PriceInput, setKolom1PriceInput] = useState('');
  const [kolom1Error, setKolom1Error] = useState<string | null>(null);
  const [kolom1StatusMsg, setKolom1StatusMsg] = useState<string | null>(null);
  const [kolom2Error, setKolom2Error] = useState<string | null>(null);
  const [kolom2StatusMsg, setKolom2StatusMsg] = useState<string | null>(null);
  const [selectedCustomCartId, setSelectedCustomCartId] = useState<
    string | null
  >(null);

  // State terpisah untuk FITUR 1 (Patokan Warung) & FITUR 2 (Patokan Alamat Pemesanan)
  const [patokanWarungInput, setPatokanWarungInput] = useState<string>(
    () => patokanWarungDraft || '',
  );
  const [patokanWarungError, setPatokanWarungError] = useState<string | null>(
    null,
  );
  const [patokanWarungStatus, setPatokanWarungStatus] = useState<{
    type: 'success' | 'pending';
    text: string;
  } | null>(null);
  const [isSavingPatokanWarung, setIsSavingPatokanWarung] = useState(false);

  const [patokanAlamatInput, setPatokanAlamatInput] = useState<string>(
    () => patokanAlamatDraft || '',
  );
  const [patokanAlamatError, setPatokanAlamatError] = useState<string | null>(
    null,
  );
  const [patokanAlamatStatus, setPatokanAlamatStatus] = useState<{
    type: 'success' | 'pending';
    text: string;
  } | null>(null);
  const [isSavingPatokanAlamat, setIsSavingPatokanAlamat] = useState(false);
  const syncedPatokanOrderIdRef = useRef<string | null>(null);

  const customerNameInputRef = useRef<HTMLInputElement | null>(null);
  const customerNameSectionRef = useRef<HTMLElement | null>(null);
  const dropoffAddressInputRef = useRef<HTMLInputElement | null>(null);
  const pickupAddressInputRef = useRef<HTMLInputElement | null>(null);
  const patokanWarungTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const patokanAlamatTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const foodInputRef = useRef<HTMLInputElement | null>(null);
  const foodAddressInputRef = useRef<HTMLInputElement | null>(null);
  const foodSectionRef = useRef<HTMLElement | null>(null);
  const cartListRef = useRef<HTMLDivElement | null>(null);
  const mapSectionRef = useRef<HTMLElement | null>(null);
  const inlineBookScrollRef = useRef<HTMLDivElement | null>(null);
  const inlineChapterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const paymentCheckoutSectionRef = useRef<HTMLElement | null>(null);

  // --- BAGIAN 2 & 3 STATE: PREVIEW DRIVER ONLINE + BUKU PANDUAN + PILIHAN METODE BAYAR ---
  const [selectedPreviewDriverId, setSelectedPreviewDriverId] =
    useState<string>('');
  const [guideBook, setGuideBook] = useState<GuideBookContent>({
    id: 'guide_book',
    title: GUIDE_BOOK_COVER_TITLE,
    coverImageUrl: GUIDE_BOOK_DEFAULT_COVER_URL,
    contentText: GUIDE_BOOK_DEFAULT_CONTENT_TEXT,
  });
  const [isGuideBookOpen, setIsGuideBookOpen] = useState(false);
  const [checkoutPaymentToast, setCheckoutPaymentToast] = useState<
    string | null
  >(null);
  const [checkoutPaymentWarning, setCheckoutPaymentWarning] = useState<
    string | null
  >(null);

  const activeOnlineDrivers = useMemo(
    () => onlineDrivers.filter((d) => d.isOnline),
    [onlineDrivers],
  );

  useEffect(() => {
    if (activeOnlineDrivers.length === 0) {
      setSelectedPreviewDriverId('');
      return;
    }
    const stillOnline = activeOnlineDrivers.some(
      (d) => d.uid === selectedPreviewDriverId,
    );
    if (!stillOnline) {
      setSelectedPreviewDriverId(activeOnlineDrivers[0].uid);
    }
  }, [activeOnlineDrivers, selectedPreviewDriverId]);

  const resolvedPreviewDriver = useMemo(
    () =>
      activeOnlineDrivers.find((d) => d.uid === selectedPreviewDriverId) ||
      activeOnlineDrivers[0] ||
      null,
    [activeOnlineDrivers, selectedPreviewDriverId],
  );

  const assignedDriverUidForOrder = (
    activeOrder?.driverAccepted &&
    activeOrder.status !== OrderStatus.DITOLAK
      ? activeOrder.driverUid || activeOrder.driverId || ''
      : ''
  ).trim();

  useEffect(() => {
    let active = true;
    void ensureDefaultGuideBookInFirestore().then((book) => {
      if (active) setGuideBook(book);
    });
    if (!auth.currentUser) return () => {
      active = false;
    };

    const bookRef = doc(db, 'app_content', 'guide_book');
    const unsubscribe = onSnapshot(
      bookRef,
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data() as Record<string, unknown>;
        setGuideBook({
          id: 'guide_book',
          title: String(d.title || GUIDE_BOOK_COVER_TITLE),
          coverImageUrl: String(
            d.coverImageUrl || GUIDE_BOOK_DEFAULT_COVER_URL,
          ),
          contentText: String(
            d.contentText || GUIDE_BOOK_DEFAULT_CONTENT_TEXT,
          ),
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'app_content/guide_book');
        } catch (err) {
          console.warn('[GUIDE_BOOK_SNAPSHOT]', err);
        }
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const resolvedActiveOrderDriverPhotoUrl = useResolvedPhotoUrl(
    activeOrder?.driverPhotoUrl,
  );

  const liveWaitingOrOngoingOrder = useMemo(() => {
    if (
      !activeOrder ||
      activeOrder.status === OrderStatus.SELESAI ||
      activeOrder.status === OrderStatus.DITOLAK
    ) {
      return null;
    }
    return activeOrder;
  }, [activeOrder]);

  const isPatokanLockedByDriver = Boolean(
    liveWaitingOrOngoingOrder &&
      (liveWaitingOrOngoingOrder.driverAccepted ||
        liveWaitingOrOngoingOrder.status !== OrderStatus.MENUNGGU_DRIVER),
  );

  React.useEffect(() => {
    if (!liveWaitingOrOngoingOrder) {
      syncedPatokanOrderIdRef.current = null;
      return;
    }
    if (syncedPatokanOrderIdRef.current !== liveWaitingOrOngoingOrder.id) {
      syncedPatokanOrderIdRef.current = liveWaitingOrOngoingOrder.id;
      if (liveWaitingOrOngoingOrder.patokanWarungDetail) {
        setPatokanWarungInput(liveWaitingOrOngoingOrder.patokanWarungDetail);
      }
      if (liveWaitingOrOngoingOrder.patokanAlamatPemesananDetail) {
        setPatokanAlamatInput(
          liveWaitingOrOngoingOrder.patokanAlamatPemesananDetail,
        );
      }
    }
  }, [liveWaitingOrOngoingOrder]);

  const warungMap = useMemo(() => {
    const dict: Record<string, WarungInfo> = {};
    for (const w of warungs) {
      dict[w.id] = w;
    }
    return dict;
  }, [warungs]);

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  // Gunakan menu terverifikasi dari Firestore untuk pencarian autocomplete
  const searchableCatalog = useMemo(() => {
    const seen = new Set<string>();
    const combined: FoodItem[] = [];
    for (const item of menuItems) {
      const key = `${item.name.toLowerCase()}__${item.restaurantName.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(item);
      }
    }
    return combined;
  }, [menuItems]);

  // Saran otomatis / Autocomplete dari daftar menu yang sudah tertera
  const autocompleteMatches = useMemo(() => {
    const q = foodQuery.trim().toLowerCase();
    if (!q) return menuItems.slice(0, 7);
    return searchableCatalog.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.restaurantName.toLowerCase().includes(q),
    );
  }, [foodQuery, menuItems, searchableCatalog]);

  const hasExactCatalogMatch = useMemo(() => {
    const q = foodQuery.trim().toLowerCase();
    if (!q) return false;
    return searchableCatalog.some((m) => m.name.toLowerCase() === q);
  }, [foodQuery, searchableCatalog]);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Hitung subtotal & ongkir otomatis terkunci dari server Geoapify: 5000 + (Math.max(1, JarakKM) - 1) * 2000
  const rawDeliveryFeeEstimate =
    serverDeliveryFeeEstimate > 0
      ? serverDeliveryFeeEstimate
      : calculateLockedDeliveryFee(routeDistanceKm);
  const cartTotals = useMemo(
    () => calculateOrderAndCartTotals(cart, rawDeliveryFeeEstimate),
    [cart, rawDeliveryFeeEstimate],
  );
  const hasUnpricedItems = cartTotals.hasMenyusulItems;
  const subtotal = cartTotals.subtotal;
  const deliveryFeeEstimate = cartTotals.deliveryFeeEstimate;
  const totalEstimate =
    totalItems > 0 ? cartTotals.totalEstimate : deliveryFeeEstimate;

  const customCartItems = useMemo(
    () => cart.filter((ci) => Boolean(ci.food.isCustom)),
    [cart],
  );

  const activeCustomCartTarget = useMemo(() => {
    if (foodQuery.trim().length > 0) return null;
    if (selectedCustomCartId) {
      const found = customCartItems.find(
        (ci) => ci.food.id === selectedCustomCartId,
      );
      if (found) return found;
    }
    return customCartItems[customCartItems.length - 1] ?? null;
  }, [foodQuery, selectedCustomCartId, customCartItems]);

  const activeTargetPriceStatus = activeCustomCartTarget
    ? activeCustomCartTarget.food.priceStatus
    : undefined;

  const isKolom1DisabledByExclusivity =
    activeTargetPriceStatus === 'MENYUSUL' ||
    activeTargetPriceStatus === 'MANUAL_DRIVER';
  const isKolom2DisabledByExclusivity =
    kolom1PriceInput.trim().length > 0 || activeTargetPriceStatus === 'MANUAL';

  const cartQtyMap = useMemo(() => {
    const dict: Record<string, number> = {};
    for (const ci of cart) {
      dict[ci.food.id] = (dict[ci.food.id] || 0) + ci.quantity;
    }
    return dict;
  }, [cart]);

  const amoebaMenuCount = useMemo(
    () =>
      menuItems.filter(
        (m) =>
          m.warungId === VERIFIED_AMOEBA_WARUNG.id ||
          m.restaurantName === AMOEBA_OFFICIAL_INFO.name,
      ).length,
    [menuItems],
  );

  const infinityMenuCount = useMemo(
    () =>
      menuItems.filter(
        (m) =>
          m.warungId === VERIFIED_INFINITY_WARUNG.id ||
          m.restaurantName === INFINITY_OFFICIAL_INFO.name,
      ).length,
    [menuItems],
  );

  const inlineChaptersDef =
    inlineSelectedResto === 'Infinity Chicken'
      ? INFINITY_CHAPTERS
      : DIGITAL_MENU_CHAPTERS;

  const inlineFilters =
    inlineSelectedResto === 'Infinity Chicken'
      ? INFINITY_MENU_FILTERS
      : MENU_BOOK_FILTERS;

  const inlineBookChapters = useMemo(() => {
    if (!inlineSelectedResto) return [];
    const targetWarungId =
      inlineSelectedResto === 'Infinity Chicken'
        ? VERIFIED_INFINITY_WARUNG.id
        : VERIFIED_AMOEBA_WARUNG.id;
    const targetName =
      inlineSelectedResto === 'Infinity Chicken'
        ? INFINITY_OFFICIAL_INFO.name
        : AMOEBA_OFFICIAL_INFO.name;

    const scoped = menuItems.filter(
      (i) => i.warungId === targetWarungId || i.restaurantName === targetName,
    );

    const q = inlineBookSearch.trim().toLowerCase();
    const sorted = [...scoped].sort(
      (a, b) => (a.orderIndex ?? 9999) - (b.orderIndex ?? 9999),
    );
    const filtered = q
      ? sorted.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            (item.bookFilter || '').toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q),
        )
      : sorted;

    const groups: {
      id: string;
      filterKey: Exclude<MenuBookFilter, 'Semua'>;
      shortTitle: string;
      title: string;
      subtitle: string;
      items: FoodItem[];
    }[] = [];

    const matchedIds = new Set<string>();
    for (const chapter of inlineChaptersDef) {
      const items = filtered.filter(
        (i) =>
          i.bookChapter === chapter.id ||
          i.bookFilter === chapter.filterKey,
      );
      if (items.length > 0) {
        items.forEach((i) => matchedIds.add(i.id));
        groups.push({
          id: chapter.id,
          filterKey: chapter.filterKey,
          shortTitle: chapter.shortTitle,
          title: chapter.title,
          subtitle: chapter.subtitle,
          items,
        });
      }
    }

    const extra = filtered.filter((i) => !matchedIds.has(i.id));
    if (extra.length > 0) {
      groups.push({
        id: `chap-extra-${inlineSelectedResto}`,
        filterKey:
          inlineSelectedResto === 'Infinity Chicken'
            ? 'MENU LAINNYA'
            : 'Others',
        shortTitle:
          inlineSelectedResto === 'Infinity Chicken' ? 'Menu Lainnya' : 'Others',
        title: `Menu Tambahan ${inlineSelectedResto}`,
        subtitle: 'Menu tambahan resmi di Firestore',
        items: extra,
      });
    }
    return groups;
  }, [menuItems, inlineBookSearch, inlineSelectedResto, inlineChaptersDef]);

  const handleJumpInlineCategory = (filter: MenuBookFilter) => {
    setInlineBookFilter(filter);
    if (filter === 'Semua') {
      inlineBookScrollRef.current?.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    const targetChapter = inlineChaptersDef.find(
      (ch) => ch.filterKey === filter,
    );
    if (targetChapter) {
      const el = inlineChapterRefs.current[targetChapter.id];
      if (el) {
        el.scrollIntoView({behavior: 'smooth', block: 'start'});
      }
    }
  };

  const handleSelectCatalogFood = (food: FoodItem) => {
    const w = warungMap[food.warungId];
    if (w && !w.isOpen) {
      setFoodValidationMsg(`${w.name} sedang tutup. Silakan pilih menu atau warung lain.`);
      return;
    }
    onAddToCart(food);
    setFoodQuery('');
    setShowAutocomplete(false);
    setFoodValidationMsg(null);
  };

  const handleOrderFromInlineBook = (food: FoodItem) => {
    onSelectMenuFromBook(food);
    setFoodAddressInput(food.restaurantAddress);
    setFoodAddressCoords(food.restaurantCoords);
    setFoodValidationMsg(null);
    setBookSelectedBanner(
      `${food.name} (${formatRupiah(food.price)}) ditambahkan ke PESAN MENU MAKANAN.`,
    );
    window.setTimeout(() => setBookSelectedBanner(null), 4000);
  };

  const handleChooseFromMenuBook = (food: FoodItem) => {
    onSelectMenuFromBook(food);
    setFoodAddressInput(food.restaurantAddress);
    setFoodAddressCoords(food.restaurantCoords);
    setFoodValidationMsg(null);
    setBookSelectedBanner(
      `Otomatis masuk PESAN MENU MAKANAN: ${food.name} (${food.restaurantName}). Jarak & ongkos ojek otomatis sudah dihitung.`,
    );
    window.setTimeout(() => setBookSelectedBanner(null), 6000);
  };

  const buildCustomFoodItem = (
    name: string,
    price: number,
    priceStatus?: ItemPriceStatus,
  ): FoodItem => {
    const matchedWarung = warungs.find(
      (w) => w.name.toLowerCase() === pickupLocation.name.toLowerCase(),
    );
    const customAddress = foodAddressInput.trim() || pickupLocation.address;
    const customCoords = foodAddressCoords ?? pickupLocation.coords;

    return {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      warungId: matchedWarung?.id || VERIFIED_AMOEBA_WARUNG.id,
      name,
      restaurantName: pickupLocation.name,
      restaurantAddress: customAddress,
      restaurantCoords: customCoords,
      category: FoodCategory.MAKANAN_BERAT,
      price,
      priceStatus,
      priceNote:
        priceStatus === 'MANUAL'
          ? 'Harga manual diisi Customer'
          : priceStatus === 'MENYUSUL'
            ? 'Harga menyusul - Driver isi'
            : undefined,
      stock: 99,
      prepTimeMinutes: 12,
      rating: 4.8,
      description:
        priceStatus === 'MANUAL'
          ? 'Menu ketik manual (Harga manual diisi Customer)'
          : 'Menu ketik manual - Harga Menyusul',
      imageUrl: DEFAULT_CUSTOM_FOOD_SVG,
      isCustom: true,
    };
  };

  const handleAddManualFood = () => {
    const trimmed = foodQuery.trim();
    if (!trimmed) {
      setFoodValidationMsg('Ketik nama makanan atau minuman terlebih dahulu.');
      foodInputRef.current?.focus();
      return;
    }

    const exactMatch = searchableCatalog.find(
      (m) => m.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exactMatch) {
      handleSelectCatalogFood(exactMatch);
      return;
    }

    const customFood = buildCustomFoodItem(trimmed, 0, undefined);
    onAddToCart(customFood, '');
    setSelectedCustomCartId(customFood.id);
    setFoodQuery('');
    setShowAutocomplete(false);
    setFoodValidationMsg(null);
    setKolom1Error(null);
    setKolom2Error(null);
  };

  const handleSaveKolom1ManualPrice = () => {
    setKolom1StatusMsg(null);
    setKolom2Error(null);
    const cleaned = Number(kolom1PriceInput.replace(/[^0-9]/g, ''));
    if (
      !kolom1PriceInput.trim() ||
      !Number.isFinite(cleaned) ||
      cleaned <= 0
    ) {
      setKolom1Error('Isi harga dulu bro');
      return;
    }

    const typedName = foodQuery.trim();
    if (typedName) {
      const exactMatch = searchableCatalog.find(
        (m) => m.name.toLowerCase() === typedName.toLowerCase(),
      );
      if (exactMatch) {
        setKolom1Error(
          `"${exactMatch.name}" ada di Buku Menu Digital dengan harga resmi ${formatRupiah(exactMatch.price)}. Klik "+ Tambahkan Menu" untuk memesan menu resmi.`,
        );
        return;
      }
      const newManualFood = buildCustomFoodItem(typedName, cleaned, 'MANUAL');
      onAddToCart(newManualFood, '');
      setSelectedCustomCartId(newManualFood.id);
      setFoodQuery('');
      setShowAutocomplete(false);
      setKolom1PriceInput('');
      setKolom1Error(null);
      setKolom2StatusMsg(null);
      setKolom1StatusMsg(
        `Harga manual ${formatRupiah(cleaned)} untuk "${typedName}" disimpan (Kolom 2 dinonaktifkan untuk item ini & masuk total Geoapify saat PESAN SEKARANG).`,
      );
      return;
    }

    if (activeCustomCartTarget) {
      if (
        activeCustomCartTarget.food.priceStatus === 'MENYUSUL' ||
        activeCustomCartTarget.food.priceStatus === 'MANUAL_DRIVER'
      ) {
        setKolom1Error(
          'Item ini sudah memakai Harga Menyusul (Kolom 2) dan hanya bisa diisi oleh Driver.',
        );
        return;
      }
      onUpdateCartItemPrice(activeCustomCartTarget.food.id, cleaned, 'MANUAL');
      setKolom1PriceInput('');
      setKolom1Error(null);
      setKolom2StatusMsg(null);
      setKolom1StatusMsg(
        `Harga manual ${formatRupiah(cleaned)} untuk "${activeCustomCartTarget.food.name}" tersimpan (Kolom 2 terkunci untuk item ini).`,
      );
      return;
    }

    setKolom1Error(
      'Ketik nama makanan/minuman dulu di kolom "Ketik makanan/minuman..." di atas.',
    );
    foodInputRef.current?.focus();
  };

  const handleSaveKolom2Menyusul = () => {
    setKolom2StatusMsg(null);
    setKolom1Error(null);
    if (isKolom2DisabledByExclusivity) {
      setKolom2Error(
        'Kolom 2 dinonaktifkan karena Anda memilih Harga Manual (Kolom 1) untuk item ini.',
      );
      return;
    }

    const typedName = foodQuery.trim();
    if (typedName) {
      const exactMatch = searchableCatalog.find(
        (m) => m.name.toLowerCase() === typedName.toLowerCase(),
      );
      if (exactMatch) {
        setKolom2Error(
          `"${exactMatch.name}" sudah memiliki harga resmi di Buku Menu Digital (${formatRupiah(exactMatch.price)}).`,
        );
        return;
      }
      const menyusulFood = buildCustomFoodItem(typedName, 0, 'MENYUSUL');
      onAddToCart(menyusulFood, '');
      setSelectedCustomCartId(menyusulFood.id);
      setFoodQuery('');
      setShowAutocomplete(false);
      setKolom2Error(null);
      setKolom1StatusMsg(null);
      setKolom2StatusMsg(
        `Item "${typedName}" disimpan dengan status Harga Menyusul (Kolom 1 terkunci & hanya Driver yang dapat mengisi harga dari warung).`,
      );
      return;
    }

    if (activeCustomCartTarget) {
      if (activeCustomCartTarget.food.priceStatus === 'MANUAL') {
        setKolom2Error(
          'Item ini sudah memakai Harga Manual (Kolom 1). Hapus item di Daftar Pesanan jika ingin ganti ke Harga Menyusul.',
        );
        return;
      }
      onUpdateCartItemPrice(activeCustomCartTarget.food.id, 0, 'MENYUSUL');
      setKolom2Error(null);
      setKolom1StatusMsg(null);
      setKolom2StatusMsg(
        `Item "${activeCustomCartTarget.food.name}" dilaporkan Harga Menyusul (hanya Driver yang dapat mengisi harga dari warung).`,
      );
      return;
    }

    setKolom2Error(
      'Ketik nama makanan/minuman dulu di kolom "Ketik makanan/minuman..." di atas.',
    );
    foodInputRef.current?.focus();
  };

  const handleSaveManualCartPrice = (foodId: string) => {
    const targetItem = cart.find((c) => c.food.id === foodId);
    if (targetItem && !isItemCustomerEditable(targetItem.food)) {
      setManualPriceError(
        'Harga item menyusul hanya bisa diisi oleh Driver.',
      );
      return;
    }
    const cleaned = Number(manualCartPriceInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(cleaned) || cleaned <= 0) {
      setManualPriceError('Isi harga dulu bro');
      return;
    }
    onUpdateCartItemPrice(foodId, cleaned, 'MANUAL');
    setEditingCartPriceId(null);
    setManualCartPriceInput('');
    setManualPriceError(null);
  };

  const saveFoodAddressPoint = (
    label: string,
    address: string,
    coords: LatLng,
  ) => {
    const cleanAddr = address.trim();
    if (!cleanAddr) {
      setSavedFoodAddressMsg(
        'Ketik alamat terlebih dahulu di kolom alamat menu sebelum menyimpan.',
      );
      foodAddressInputRef.current?.focus();
      window.setTimeout(() => setSavedFoodAddressMsg(null), 3500);
      return;
    }

    const savedPoint: LocationPoint = {
      name: label.trim() || pickupLocation.name || 'Alamat Menu',
      address: cleanAddr,
      coords,
    };

    onSaveLocationPoint('food', savedPoint);

    onChangePickup({
      name: savedPoint.name,
      address: savedPoint.address,
      coords: savedPoint.coords,
    });

    setSavedFoodAddressMsg(`Alamat "${cleanAddr}" berhasil disimpan ke Firestore!`);
    window.setTimeout(() => setSavedFoodAddressMsg(null), 4000);
  };

  const handleSaveFoodAddress = () => {
    const rawAddr = foodAddressInput.trim() || pickupLocation.address.trim();
    const label = foodQuery.trim() || pickupLocation.name.trim() || 'Alamat Menu';
    saveFoodAddressPoint(
      label,
      rawAddr,
      foodAddressCoords ?? pickupLocation.coords,
    );
  };

  const handleDeleteSavedFoodAddress = (locToRemove: LocationPoint) => {
    onDeleteLocationPoint('food', locToRemove);
  };

  const handleAddAnotherFood = () => {
    setFoodQuery('');
    setShowAutocomplete(true);
    foodSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    window.setTimeout(() => {
      foodInputRef.current?.focus();
    }, 250);
  };

  const handleViewOnMap = (focus: 'pickup' | 'dropoff') => {
    setMapFocusInfo(focus);
    mapSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
  };

  const handleUseGpsLocation = () => {
    if (isDropoffPinPermanentlyLocked) {
      setGpsErrorAlert(
        'Pin lokasi pengantaran sudah terkunci permanen dan tidak bisa diubah lagi.',
      );
      return;
    }
    if (isDropoffPinLocked) {
      setGpsErrorAlert(
        'Pin sudah dikunci otomatis. Gunakan tombol "Perbaiki Lokasi Saya" jika masih tersedia (maksimal 1x sebelum checkout).',
      );
      return;
    }

    setGpsErrorAlert(null);
    setGpsStatusMsg('Mencari sinyal GPS HP Anda dan menempelkan pin ke jalan terdekat...');

    if (!navigator.geolocation) {
      setGpsStatusMsg(null);
      setGpsErrorAlert('Aktifin GPS dulu bro, biar ongkir nya akurat');
      return;
    }

    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const rawCoords: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        try {
          const snapped = await reverseGeocodeAndSnapOnServer(rawCoords);
          const resolvedAddress =
            dropoffLocation.address.trim() ||
            snapped.address ||
            `Koordinat GPS (${snapped.coords.lat.toFixed(5)}, ${snapped.coords.lng.toFixed(5)})`;
          onLockDropoffPin({
            ...dropoffLocation,
            name: dropoffLocation.name || 'Rumah Customer (GPS)',
            address: resolvedAddress,
            coords: snapped.coords,
          });
          setGpsErrorAlert(null);
          setGpsStatusMsg(
            `Pin Customer berhasil didapat dari GPS, menempel ke jalan terdekat (${snapped.offsetMeters}m), dan LANGSUNG DIKUNCI.`,
          );
        } catch {
          onLockDropoffPin({
            ...dropoffLocation,
            name: dropoffLocation.name || 'Rumah Customer (GPS)',
            address:
              dropoffLocation.address.trim() ||
              `Koordinat GPS (${rawCoords.lat.toFixed(5)}, ${rawCoords.lng.toFixed(5)})`,
            coords: rawCoords,
          });
          setGpsErrorAlert(null);
          setGpsStatusMsg(
            'Pin Customer berhasil didapat dari GPS dan LANGSUNG DIKUNCI.',
          );
        } finally {
          setIsLocatingGps(false);
        }
      },
      () => {
        setIsLocatingGps(false);
        setGpsStatusMsg(null);
        setGpsErrorAlert('Aktifin GPS dulu bro, biar ongkir nya akurat');
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 0},
    );
  };

  const handleGeocodeAndLockManualAddress = async () => {
    if (isDropoffPinPermanentlyLocked) {
      setGpsErrorAlert(
        'Pin lokasi pengantaran sudah terkunci permanen dan tidak bisa diubah lagi.',
      );
      return;
    }
    if (isDropoffPinLocked) {
      setGpsErrorAlert(
        'Pin sudah terkunci. Gunakan "Perbaiki Lokasi Saya" (maksimal 1x sebelum checkout) jika perlu mengubah alamat.',
      );
      return;
    }

    const cleanAddr = dropoffLocation.address.trim();
    if (!cleanAddr) {
      setGpsErrorAlert(
        'Ketik alamat lengkap manual Anda di kolom atas terlebih dahulu.',
      );
      dropoffAddressInputRef.current?.focus();
      return;
    }

    setIsGeocodingManual(true);
    setGpsErrorAlert(null);
    setGpsStatusMsg(
      'Mencari titik alamat manual di peta Geoapify dan menempelkan ke jalan terdekat...',
    );

    try {
      const geo = await geocodeManualAddressOnServer(cleanAddr);
      onLockDropoffPin({
        ...dropoffLocation,
        name: dropoffLocation.name || 'Rumah Customer',
        address: cleanAddr,
        coords: geo.best.coords,
      });
      setGpsStatusMsg(
        `Titik alamat "${cleanAddr}" ditemukan, otomatis Snap-to-Road, dan LANGSUNG DIKUNCI.`,
      );
    } catch (err) {
      setGpsStatusMsg(null);
      setGpsErrorAlert(
        err instanceof Error
          ? err.message
          : 'Gagal menemukan titik alamat di peta Geoapify. Coba tambahkan nama jalan / Sekayu.',
      );
    } finally {
      setIsGeocodingManual(false);
    }
  };

  const handlePickupNameChange = (val: string) => {
    onChangePickup({
      ...pickupLocation,
      name: val,
    });
  };

  const handlePickupAddressChange = (val: string) => {
    onChangePickup({
      ...pickupLocation,
      address: val,
    });
  };

  const PATOKAN_WARUNG_CHIPS = [
    'Sebelah SPBU',
    'Pinggir Jalan Raya',
    'Depan Indomaret',
    'Samping Masjid',
    'Depan Sekolah',
  ];

  const PATOKAN_ALAMAT_CHIPS = [
    'Masuk Gang',
    'Rumah Ke-3',
    'Samping Toko',
    'Belakang Pasar',
    'Depan Puskesmas',
  ];

  const handlePatokanWarungTextChange = (raw: string) => {
    if (isPatokanLockedByDriver) return;
    const cleaned = sanitizePatokanInputLive(raw);
    setPatokanWarungInput(cleaned);
    setPatokanWarungError(null);
    setPatokanWarungStatus(null);
    onChangePatokanWarungDraft(cleaned);
    try {
      window.localStorage.setItem(PATOKAN_WARUNG_DRAFT_KEY, cleaned);
    } catch {
      // ignore storage quota errors
    }
  };

  const handlePatokanAlamatTextChange = (raw: string) => {
    if (isPatokanLockedByDriver) return;
    const cleaned = sanitizePatokanInputLive(raw);
    setPatokanAlamatInput(cleaned);
    setPatokanAlamatError(null);
    setPatokanAlamatStatus(null);
    onChangePatokanAlamatDraft(cleaned);
    try {
      window.localStorage.setItem(PATOKAN_ALAMAT_DRAFT_KEY, cleaned);
    } catch {
      // ignore storage quota errors
    }
  };

  const handleInsertPatokanWarungChip = (chip: string) => {
    if (isPatokanLockedByDriver) return;
    const current = patokanWarungInput.trim();
    if (current.toLowerCase().includes(chip.toLowerCase())) {
      patokanWarungTextareaRef.current?.focus();
      return;
    }
    const next = current ? `${current}, ${chip}` : chip;
    handlePatokanWarungTextChange(next.slice(0, MAX_PATOKAN_LENGTH));
    patokanWarungTextareaRef.current?.focus();
  };

  const handleInsertPatokanAlamatChip = (chip: string) => {
    if (isPatokanLockedByDriver) return;
    const current = patokanAlamatInput.trim();
    if (current.toLowerCase().includes(chip.toLowerCase())) {
      patokanAlamatTextareaRef.current?.focus();
      return;
    }
    const next = current ? `${current}, ${chip}` : chip;
    handlePatokanAlamatTextChange(next.slice(0, MAX_PATOKAN_LENGTH));
    patokanAlamatTextareaRef.current?.focus();
  };

  const handleSavePatokanWarung = async () => {
    if (isPatokanLockedByDriver) return;
    const cleanValue = sanitizePatokanText(patokanWarungInput);
    if (!cleanValue) {
      setPatokanWarungStatus(null);
      setPatokanWarungError('Isi patokan dulu bro, biar driver tidak nyasar');
      patokanWarungTextareaRef.current?.focus();
      return;
    }

    setPatokanWarungInput(cleanValue);
    setPatokanWarungError(null);
    onChangePatokanWarungDraft(cleanValue);
    try {
      window.localStorage.setItem(PATOKAN_WARUNG_DRAFT_KEY, cleanValue);
    } catch {
      // ignore storage errors
    }

    if (!liveWaitingOrOngoingOrder) {
      setPatokanWarungStatus({
        type: 'success',
        text: 'Patokan warung tersimpan & otomatis dibaca driver secara real-time saat Pesan Sekarang.',
      });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueuePendingPatokanSync({
        orderId: liveWaitingOrOngoingOrder.id,
        field: 'warung',
        value: cleanValue,
        queuedAtMs: Date.now(),
      });
      setPatokanWarungStatus({
        type: 'pending',
        text: 'Offline: Patokan disimpan di HP & otomatis tersinkron ke Firestore saat online kembali.',
      });
      return;
    }

    setIsSavingPatokanWarung(true);
    try {
      await updateOrderPatokanInFirestore({
        orderId: liveWaitingOrOngoingOrder.id,
        field: 'warung',
        value: cleanValue,
      });
      setPatokanWarungStatus({
        type: 'success',
        text: 'Patokan warung berhasil disimpan ke Firestore & dibaca driver real-time!',
      });
    } catch {
      enqueuePendingPatokanSync({
        orderId: liveWaitingOrOngoingOrder.id,
        field: 'warung',
        value: cleanValue,
        queuedAtMs: Date.now(),
      });
      setPatokanWarungStatus(null);
      setPatokanWarungError('Gagal simpan patokan, coba lagi');
    } finally {
      setIsSavingPatokanWarung(false);
    }
  };

  const handleSavePatokanAlamat = async () => {
    if (isPatokanLockedByDriver) return;
    const cleanValue = sanitizePatokanText(patokanAlamatInput);
    if (!cleanValue) {
      setPatokanAlamatStatus(null);
      setPatokanAlamatError('Isi patokan dulu bro, biar driver tidak nyasar');
      patokanAlamatTextareaRef.current?.focus();
      return;
    }

    setPatokanAlamatInput(cleanValue);
    setPatokanAlamatError(null);
    onChangePatokanAlamatDraft(cleanValue);
    try {
      window.localStorage.setItem(PATOKAN_ALAMAT_DRAFT_KEY, cleanValue);
    } catch {
      // ignore storage errors
    }

    if (!liveWaitingOrOngoingOrder) {
      setPatokanAlamatStatus({
        type: 'success',
        text: 'Patokan alamat pemesanan tersimpan & otomatis dibaca driver real-time saat Pesan Sekarang.',
      });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueuePendingPatokanSync({
        orderId: liveWaitingOrOngoingOrder.id,
        field: 'alamat',
        value: cleanValue,
        queuedAtMs: Date.now(),
      });
      setPatokanAlamatStatus({
        type: 'pending',
        text: 'Offline: Patokan disimpan di HP & otomatis tersinkron ke Firestore saat online kembali.',
      });
      return;
    }

    setIsSavingPatokanAlamat(true);
    try {
      await updateOrderPatokanInFirestore({
        orderId: liveWaitingOrOngoingOrder.id,
        field: 'alamat',
        value: cleanValue,
      });
      setPatokanAlamatStatus({
        type: 'success',
        text: 'Patokan alamat pemesanan berhasil disimpan ke Firestore & dibaca driver real-time!',
      });
    } catch {
      enqueuePendingPatokanSync({
        orderId: liveWaitingOrOngoingOrder.id,
        field: 'alamat',
        value: cleanValue,
        queuedAtMs: Date.now(),
      });
      setPatokanAlamatStatus(null);
      setPatokanAlamatError('Gagal simpan patokan, coba lagi');
    } finally {
      setIsSavingPatokanAlamat(false);
    }
  };

  const handleSavePickupAddress = () => {
    const cleanName = pickupLocation.name.trim();
    const cleanAddr = pickupLocation.address.trim();
    if (!cleanAddr && !cleanName) {
      setSavedPickupMsg('Ketik alamat atau nama warung terlebih dahulu sebelum menyimpan.');
      pickupAddressInputRef.current?.focus();
      window.setTimeout(() => setSavedPickupMsg(null), 3500);
      return;
    }
    const savedPoint: LocationPoint = {
      name: cleanName || cleanAddr,
      address: cleanAddr || cleanName,
      coords: pickupLocation.coords,
    };
    onSaveLocationPoint('pickup', savedPoint);
    setSavedPickupMsg(
      `Alamat titik pemesanan "${savedPoint.name} (${savedPoint.address})" berhasil disimpan ke Firestore!`,
    );
    window.setTimeout(() => setSavedPickupMsg(null), 4000);
  };

  const handleDeleteSavedPickup = (locToRemove: LocationPoint) => {
    onDeleteLocationPoint('pickup', locToRemove);
  };

  const handleDropoffInputChange = (val: string) => {
    if (isDropoffPinPermanentlyLocked) return;
    onChangeDropoff({
      ...dropoffLocation,
      name: dropoffLocation.name || 'Rumah Customer',
      address: val,
    });
  };

  const handleSaveAddress = () => {
    const cleanAddr = dropoffLocation.address.trim();
    if (!cleanAddr) return;
    const savedPoint: LocationPoint = {
      name: dropoffLocation.name || 'Alamat Tersimpan',
      address: cleanAddr,
      coords: dropoffLocation.coords,
      landmark: dropoffLocation.landmark,
    };
    onSaveLocationPoint('dropoff', savedPoint);
    setSavedAddressMsg(`Alamat "${cleanAddr}" berhasil disimpan ke Firestore!`);
    window.setTimeout(() => setSavedAddressMsg(null), 3500);
  };

  const isCheckoutPaymentSaved = Boolean(
    savedCheckoutPaymentMethod &&
      savedCheckoutPaymentMethod === selectedCheckoutPaymentMethod,
  );

  const handleSaveCheckoutPaymentSelection = (
    method: CustomerCheckoutPaymentMethod,
  ) => {
    onSelectCheckoutPaymentMethod?.(method);
    onSaveCheckoutPaymentMethod?.(method);
    setCheckoutPaymentWarning(null);
    const toastMsg =
      method === 'cod'
        ? 'Metode Bayar Tunai (COD) Berhasil Disimpan'
        : 'Metode Bayar Via QRIS / E-Wallet Driver Berhasil Disimpan';
    setCheckoutPaymentToast(toastMsg);
    window.setTimeout(() => {
      setCheckoutPaymentToast((prev) => (prev === toastMsg ? null : prev));
    }, 3500);
  };

  const handleBottomOrderSubmit = () => {
    if (!customerName.trim()) {
      setCustomerNameError(
        'Nama Customer (Atas Nama Siapa) wajib diisi sebelum memesan.',
      );
      customerNameSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      window.setTimeout(() => customerNameInputRef.current?.focus(), 300);
      return;
    }
    if (cart.length === 0) {
      setFoodValidationMsg(
        'Nama Makanan / Minuman wajib diisi minimal 1 menu sebelum memesan.',
      );
      foodSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      window.setTimeout(() => foodInputRef.current?.focus(), 300);
      return;
    }
    if (!isCheckoutPaymentSaved) {
      setCheckoutPaymentWarning(
        'Silahkan pilih metode pembayaran dulu, klik SIMPAN, baru klik PESAN SEKARANG',
      );
      paymentCheckoutSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      return;
    }
    setCustomerNameError(null);
    setFoodValidationMsg(null);
    setCheckoutPaymentWarning(null);
    onPlaceOrder();
  };

  return (
    <div className="space-y-6 pb-24 sm:pb-12">
      {/* 3 Tombol Layar Depan, Bagikan Public, & Sosial Media di Paling Atas */}
      <AppInstallAndSharePanel {...appInstallShareProps} />

      {/* Navigasi Sub-Tab Customer (Pesan Makanan · Riwayat) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-sm">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeSubTab('order')}
            className={`min-h-[48px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'order'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
            }`}
          >
            <Utensils className="w-4 h-4 shrink-0" />
            <span className="truncate">Pesan Makanan</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('history')}
            className={`min-h-[48px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'history'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Riwayat ({customerHistory.length})
            </span>
          </button>
        </div>
      </section>

      {/* TAB RIWAYAT PESANAN CUSTOMER */}
      {activeSubTab === 'history' && (
        <section className="space-y-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              Riwayat Pesanan Customer
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Lihat struk digital, beri rating bintang 1–5, atau klik Pesan Lagi
              dengan 1 klik.
            </p>
          </div>

          {customerHistory.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
              <p className="text-base font-semibold text-slate-800">
                Belum ada riwayat pesanan selesai
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customerHistory.map((order) => {
                const draft = ratingDrafts[order.id] ?? {stars: 5, review: ''};
                return (
                  <article
                    key={order.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <p className="text-xs font-bold text-teal-700 tabular-nums">
                            {order.id} · {order.dateLabel}, {order.createdAt}
                          </p>
                          <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                            {order.pickupLocation.name}
                          </h2>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          Sampai
                        </span>
                      </div>

                      <ul className="space-y-1.5 text-sm text-slate-700">
                        {order.items.map((item) => (
                          <li
                            key={item.food.id}
                            className="flex justify-between gap-2"
                          >
                            <span>
                              <strong className="tabular-nums">
                                {item.quantity}x
                              </strong>{' '}
                              {item.food.name}
                            </span>
                            <span className="tabular-nums font-semibold">
                              {isItemMenyusul(item.food)
                                ? 'Menunggu Driver'
                                : formatRupiah(item.food.price * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-sm">
                        <span className="text-slate-500">
                          Total (Ongkir {formatRupiah(order.deliveryFeeEstimate)})
                        </span>
                        <span className="font-display font-extrabold text-base text-teal-700 tabular-nums">
                          {formatRupiah(order.totalEstimate)}
                        </span>
                      </div>

                      {order.customerRating ? (
                        <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between text-xs">
                          <span className="text-slate-600">
                            Rating diberikan:
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600 tabular-nums">
                            <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                            {order.customerRating} / 5
                          </span>
                        </div>
                      ) : (
                        <div className="p-3 bg-teal-50/60 border border-teal-100 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-800">
                              Beri rating warung:
                            </span>
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() =>
                                    setRatingDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: {...draft, stars: s},
                                    }))
                                  }
                                  className="p-1 cursor-pointer"
                                >
                                  <Star
                                    className={`w-5 h-5 ${
                                      draft.stars >= s
                                        ? 'text-amber-500 fill-amber-500'
                                        : 'text-slate-300'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={draft.review}
                              onChange={(e) =>
                                setRatingDrafts((prev) => ({
                                  ...prev,
                                  [order.id]: {
                                    ...draft,
                                    review: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Ulasan singkat..."
                              className="flex-1 px-3 py-2 bg-white border border-teal-200 rounded-xl text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onSubmitRating(
                                  order.id,
                                  draft.stars,
                                  draft.review,
                                )
                              }
                              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                            >
                              Simpan
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(order)}
                        className="min-h-[44px] py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>Lihat Struk</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderFromHistory(order)}
                        className="min-h-[44px] py-2.5 px-3 bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Pesan Lagi</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB UTAMA: HALAMAN PESAN CUSTOMER SUPER LENGKAP & BESAR */}
      {activeSubTab === 'order' && (
        <div className="space-y-6">
          {/* === BUKU MENU DIGITAL 2 RESTO RESMI (AMOEBA RESTO & COFFEE + INFINITY CHICKEN) === */}
          <section
            aria-label="Buku Menu Digital Resmi MUBA DELIVERY FOOD"
            className="bg-white border-2 border-teal-500 rounded-3xl overflow-hidden shadow-md"
          >
            {/* Header Buku Menu Digital */}
            <div className="bg-teal-700 text-white p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] font-extrabold tracking-widest uppercase text-teal-200">
                    BUKU MENU DIGITAL RESMI · 2 RESTO SEKAYU ·{' '}
                    {inlineSelectedResto
                      ? `${inlineSelectedResto.toUpperCase()}`
                      : `${menuItems.length} MENU ASLI`}
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    {inlineSelectedResto === 'Infinity Chicken'
                      ? INFINITY_OFFICIAL_INFO.subtitle
                      : inlineSelectedResto === 'Amoeba Resto & Coffee'
                        ? AMOEBA_OFFICIAL_INFO.name
                        : 'Pilih Restoran di Buku Menu Digital'}
                  </h2>
                  {inlineSelectedResto === 'Amoeba Resto & Coffee' ? (
                    <p className="text-xs sm:text-sm text-teal-50 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-teal-200 shrink-0" />
                        <span>{AMOEBA_OFFICIAL_INFO.address}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Phone className="w-3.5 h-3.5 text-teal-200 shrink-0" />
                        <span>WA: {AMOEBA_OFFICIAL_INFO.phone}</span>
                      </span>
                      <span className="font-bold text-teal-200">
                        IG: {AMOEBA_OFFICIAL_INFO.ig}
                      </span>
                    </p>
                  ) : inlineSelectedResto === 'Infinity Chicken' ? (
                    <p className="text-xs sm:text-sm text-teal-50 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-teal-200 shrink-0" />
                        <span>
                          {INFINITY_OFFICIAL_INFO.address} (
                          {INFINITY_OFFICIAL_INFO.landmark})
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Phone className="w-3.5 h-3.5 text-teal-200 shrink-0" />
                        <span>WA: {INFINITY_OFFICIAL_INFO.phone}</span>
                      </span>
                      <span className="font-bold text-amber-300">
                        {INFINITY_OFFICIAL_INFO.services}
                      </span>
                    </p>
                  ) : (
                    <p className="text-xs sm:text-sm text-teal-100">
                      Pilih salah satu dari 2 restoran resmi di bawah untuk
                      membuka daftar menu lengkap &amp; langsung pesan antar.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {inlineSelectedResto && (
                    <button
                      type="button"
                      onClick={() => {
                        setInlineSelectedResto(null);
                        setInlineBookSearch('');
                        setInlineBookFilter('Semua');
                      }}
                      className="min-h-[46px] px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white font-display font-extrabold text-xs sm:text-sm rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Ganti Resto</span>
                    </button>
                  )}

                  {totalItems > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        cartListRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        })
                      }
                      className="min-h-[46px] px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-900 font-display font-extrabold text-xs sm:text-sm rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>PESAN MENU ({totalItems})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsMenuBookOpen(true)}
                    className="min-h-[46px] px-4 py-2.5 bg-white hover:bg-teal-50 text-teal-800 font-display font-extrabold text-xs sm:text-sm rounded-xl shadow-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span>BUKA LAYAR PENUH</span>
                  </button>
                </div>
              </div>

              {inlineSelectedResto && (
                <>
                  {/* Search Menu di Atas Buku Menu Digital */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-teal-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={inlineBookSearch}
                      onChange={(e) => setInlineBookSearch(e.target.value)}
                      placeholder={
                        inlineSelectedResto === 'Infinity Chicken'
                          ? 'Cari menu Infinity Chicken (Sayap, Paha, Dada, Lele Crispy, Nasi Geprek, Soto Ayam)...'
                          : 'Cari menu di Buku Menu Digital (Nasi Goreng, Mie, Ayam Bakar, Burger, Pizza, Kopi, Tea)...'
                      }
                      className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-white text-slate-900 placeholder:text-slate-400 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-300"
                    />
                    {inlineBookSearch && (
                      <button
                        type="button"
                        onClick={() => setInlineBookSearch('')}
                        aria-label="Hapus pencarian menu"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Filter Kategori — Pencet Kategori Langsung Lompat */}
                  <div
                    role="tablist"
                    aria-label={`Filter Kategori ${inlineSelectedResto}`}
                    className="flex items-center gap-1.5 overflow-x-auto pb-1"
                  >
                    {inlineFilters.map((filter) => {
                      const active = inlineBookFilter === filter;
                      return (
                        <button
                          key={filter}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => handleJumpInlineCategory(filter)}
                          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-teal-800 shadow-xs'
                              : 'bg-teal-800/80 text-teal-100 hover:bg-teal-600'
                          }`}
                        >
                          {filter}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {bookSelectedBanner && (
              <div className="px-4 py-2.5 bg-teal-50 border-b border-teal-200 text-xs sm:text-sm font-bold text-teal-900 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{bookSelectedBanner}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    cartListRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start',
                    })
                  }
                  className="text-xs font-extrabold text-teal-700 underline cursor-pointer shrink-0"
                >
                  Lihat Pesanan
                </button>
              </div>
            )}

            {/* KONTEN BUKU MENU DIGITAL: PILIH 2 RESTO ATAU LIST MENU */}
            {!inlineSelectedResto ? (
              <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50">
                {/* 1. Amoeba Resto & Coffee */}
                <div className="text-left bg-white border-2 border-teal-500 hover:border-teal-700 rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all flex flex-col group">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxPhoto({
                        src: AMOEBA_VENUE_GALLERY[0].url,
                        title: AMOEBA_OFFICIAL_INFO.name,
                        subtitle: `${AMOEBA_OFFICIAL_INFO.address} · WA: ${AMOEBA_OFFICIAL_INFO.phone}`,
                        badge: 'Foto Cover Resto',
                      })
                    }
                    aria-label={`Perbesar foto resto ${AMOEBA_OFFICIAL_INFO.name}`}
                    className="relative h-40 w-full bg-slate-200 overflow-hidden cursor-zoom-in block text-left"
                  >
                    <img
                      src={AMOEBA_VENUE_GALLERY[0].url}
                      alt={AMOEBA_OFFICIAL_INFO.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-teal-700 text-white text-[11px] font-extrabold rounded-lg shadow">
                      1. RESTO &amp; COFFEE
                    </span>
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-black/70 text-white text-[10px] font-bold rounded-lg inline-flex items-center gap-1 shadow">
                      <ZoomIn className="w-3 h-3 text-teal-300" />
                      <span>Zoom</span>
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-white/95 text-teal-900 text-[11px] font-extrabold rounded-lg shadow tabular-nums">
                      {amoebaMenuCount || 140} Menu · 21 Kategori
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInlineSelectedResto('Amoeba Resto & Coffee');
                      setInlineBookFilter('Semua');
                      setInlineBookSearch('');
                    }}
                    className="p-4 space-y-2 flex-1 flex flex-col justify-between text-left cursor-pointer"
                  >
                    <div className="space-y-1">
                      <h3 className="font-display text-lg font-extrabold text-slate-900">
                        {AMOEBA_OFFICIAL_INFO.name}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {AMOEBA_OFFICIAL_INFO.address}
                      </p>
                      <p className="text-xs font-bold text-teal-700">
                        WA: {AMOEBA_OFFICIAL_INFO.phone} · IG:{' '}
                        {AMOEBA_OFFICIAL_INFO.ig}
                      </p>
                    </div>
                    <span className="mt-2 w-full min-h-[42px] py-2 px-3 bg-teal-600 group-hover:bg-teal-700 text-white font-display font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>Lihat Menu Amoeba ({amoebaMenuCount || 140} Menu)</span>
                    </span>
                  </button>
                </div>

                {/* 2. Infinity Chicken */}
                <div className="text-left bg-white border-2 border-red-500 hover:border-red-700 rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all flex flex-col group">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxPhoto({
                        src: INFINITY_OFFICIAL_INFO.bannerPhotoUrl,
                        title: INFINITY_OFFICIAL_INFO.subtitle,
                        subtitle: `${INFINITY_OFFICIAL_INFO.address} · ${INFINITY_OFFICIAL_INFO.landmark}`,
                        badge: 'Foto Cover Resto',
                      })
                    }
                    aria-label={`Perbesar foto resto ${INFINITY_OFFICIAL_INFO.subtitle}`}
                    className="relative h-40 w-full bg-slate-200 overflow-hidden cursor-zoom-in block text-left"
                  >
                    <img
                      src={INFINITY_OFFICIAL_INFO.bannerPhotoUrl}
                      alt={INFINITY_OFFICIAL_INFO.subtitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-red-600 text-white text-[11px] font-extrabold rounded-lg shadow">
                      2. INFINITY FRIED CHICKEN
                    </span>
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-black/70 text-white text-[10px] font-bold rounded-lg inline-flex items-center gap-1 shadow">
                      <ZoomIn className="w-3 h-3 text-teal-300" />
                      <span>Zoom</span>
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-white/95 text-red-900 text-[11px] font-extrabold rounded-lg shadow tabular-nums">
                      {infinityMenuCount || 13} Menu · 2 Kategori
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInlineSelectedResto('Infinity Chicken');
                      setInlineBookFilter('Semua');
                      setInlineBookSearch('');
                    }}
                    className="p-4 space-y-2 flex-1 flex flex-col justify-between text-left cursor-pointer"
                  >
                    <div className="space-y-1">
                      <h3 className="font-display text-lg font-extrabold text-slate-900">
                        {INFINITY_OFFICIAL_INFO.subtitle}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {INFINITY_OFFICIAL_INFO.address} ·{' '}
                        {INFINITY_OFFICIAL_INFO.landmark}
                      </p>
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {INFINITY_OFFICIAL_INFO.features}
                      </p>
                      <p className="text-xs font-bold text-red-700">
                        WA: {INFINITY_OFFICIAL_INFO.phone} ·{' '}
                        {INFINITY_OFFICIAL_INFO.services}
                      </p>
                    </div>
                    <span className="mt-2 w-full min-h-[42px] py-2 px-3 bg-red-600 group-hover:bg-red-700 text-white font-display font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>
                        Lihat Menu Infinity Chicken ({infinityMenuCount || 13}{' '}
                        Menu)
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                ref={inlineBookScrollRef}
                className="max-h-[580px] overflow-y-auto divide-y divide-slate-200 bg-white"
              >
                {inlineSelectedResto === 'Amoeba Resto & Coffee' && (
                  <div className="p-4 bg-teal-50/70 space-y-2">
                    <p className="text-xs font-extrabold text-teal-800 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                      <span>
                        Foto Resmi {AMOEBA_OFFICIAL_INFO.name} (Ketuk foto untuk
                        perbesar)
                      </span>
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {AMOEBA_VENUE_GALLERY.slice(0, 4).map((vp) => (
                        <button
                          key={vp.id}
                          type="button"
                          onClick={() =>
                            setLightboxPhoto({
                              src: vp.url,
                              title: `${AMOEBA_OFFICIAL_INFO.name} — ${vp.title}`,
                              subtitle: vp.description,
                              badge: 'Foto Resto Amoeba',
                            })
                          }
                          className="relative h-20 rounded-xl overflow-hidden border border-teal-200 bg-slate-100 cursor-zoom-in group text-left"
                        >
                          <img
                            src={vp.url}
                            alt={vp.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                            <ZoomIn className="w-3 h-3" />
                          </span>
                          <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[10px] font-bold px-2 py-0.5 truncate">
                            {vp.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {inlineSelectedResto === 'Infinity Chicken' && (
                  <div className="p-4 bg-red-50/60 flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxPhoto({
                          src: INFINITY_OFFICIAL_INFO.bannerPhotoUrl,
                          title: INFINITY_OFFICIAL_INFO.subtitle,
                          subtitle: `${INFINITY_OFFICIAL_INFO.address} · Patokan: ${INFINITY_OFFICIAL_INFO.landmark}`,
                          badge: 'Foto Gerai Resmi Sekayu',
                        })
                      }
                      aria-label={`Perbesar foto gerai ${INFINITY_OFFICIAL_INFO.subtitle}`}
                      className="relative w-full sm:w-36 h-24 rounded-xl overflow-hidden border border-red-300 shrink-0 cursor-zoom-in group block"
                    >
                      <img
                        src={INFINITY_OFFICIAL_INFO.bannerPhotoUrl}
                        alt={INFINITY_OFFICIAL_INFO.subtitle}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold inline-flex items-center gap-1">
                        <ZoomIn className="w-3 h-3 text-teal-300" />
                        <span>Zoom</span>
                      </span>
                    </button>
                    <div className="text-xs space-y-0.5">
                      <p className="font-extrabold text-red-800">
                        {INFINITY_OFFICIAL_INFO.subtitle}
                      </p>
                      <p className="text-slate-700">
                        <strong>Patokan:</strong>{' '}
                        {INFINITY_OFFICIAL_INFO.landmark}
                      </p>
                      <p className="text-slate-600">
                        {INFINITY_OFFICIAL_INFO.features}
                      </p>
                      <p className="font-bold text-red-700">
                        WA: {INFINITY_OFFICIAL_INFO.phone} ·{' '}
                        {INFINITY_OFFICIAL_INFO.services}
                      </p>
                    </div>
                  </div>
                )}

                {inlineBookChapters.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="font-display text-base font-extrabold text-slate-900">
                      Menu tidak ditemukan
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setInlineBookSearch('');
                        setInlineBookFilter('Semua');
                      }}
                      className="px-4 py-2 bg-teal-600 text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Tampilkan Semua Menu {inlineSelectedResto}
                    </button>
                  </div>
                ) : (
                  inlineBookChapters.map((chapter) => (
                    <div
                      key={chapter.id}
                      ref={(el) => {
                        inlineChapterRefs.current[chapter.id] = el;
                      }}
                      className="scroll-mt-0"
                    >
                      {/* Judul Besar Kategori */}
                      <div className="sticky top-0 z-10 bg-slate-100 border-y border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                            {chapter.title}
                          </h3>
                          <p className="text-[11px] font-medium text-slate-600">
                            {chapter.subtitle}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 bg-teal-600 text-white text-[11px] font-extrabold rounded-lg tabular-nums shrink-0">
                          {chapter.items.length} Menu
                        </span>
                      </div>

                      {/* List Menu Rapi ke Bawah */}
                      <div className="divide-y divide-slate-100">
                        {chapter.items.map((item) => {
                          const qty = cartQtyMap[item.id] || 0;
                          const hasImgErr = imgErrors[item.id];
                          return (
                            <div
                              key={item.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-teal-50/40 transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxPhoto({
                                      src:
                                        item.imageUrl ||
                                        DEFAULT_CUSTOM_FOOD_SVG,
                                      title: item.name,
                                      subtitle: `${item.restaurantName} · ${chapter.shortTitle || chapter.filterKey}`,
                                      price: item.price,
                                      badge: item.restaurantName,
                                      fallbackSrc: DEFAULT_CUSTOM_FOOD_SVG,
                                    })
                                  }
                                  aria-label={`Perbesar foto ${item.name}`}
                                  className="relative w-16 h-16 sm:w-18 sm:h-18 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0 cursor-zoom-in group"
                                >
                                  <img
                                    src={
                                      hasImgErr
                                        ? DEFAULT_CUSTOM_FOOD_SVG
                                        : item.imageUrl
                                    }
                                    alt={item.name}
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setImgErrors((prev) => ({
                                        ...prev,
                                        [item.id]: true,
                                      }))
                                    }
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                  />
                                  <span className="absolute bottom-1 right-1 w-5 h-5 rounded-md bg-black/60 text-white flex items-center justify-center">
                                    <ZoomIn className="w-3 h-3" />
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDetailItem(item)}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p className="font-display text-sm sm:text-base font-extrabold text-slate-900 leading-snug hover:text-teal-700 transition-colors">
                                    {item.name}
                                  </p>
                                  <p className="text-[11px] font-semibold text-slate-500 truncate">
                                    {chapter.shortTitle || chapter.filterKey}
                                  </p>
                                  <p className="font-display text-sm sm:text-base font-extrabold text-teal-700 tabular-nums mt-0.5">
                                    {formatRupiah(item.price)}
                                  </p>
                                </button>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {qty > 0 ? (
                                  <div className="flex items-center gap-1.5 bg-teal-50 border border-teal-400 rounded-xl p-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateQuantity(item.id, -1)
                                      }
                                      aria-label={`Kurangi ${item.name}`}
                                      className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 text-slate-800 flex items-center justify-center cursor-pointer"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <span className="w-6 text-center font-display text-sm font-extrabold text-teal-900 tabular-nums">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateQuantity(item.id, 1)
                                      }
                                      aria-label={`Tambah ${item.name}`}
                                      className="w-8 h-8 rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center cursor-pointer"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOrderFromInlineBook(item)
                                    }
                                    className="min-h-[40px] px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-xs sm:text-sm rounded-xl inline-flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                                  >
                                    <ShoppingBag className="w-3.5 h-3.5" />
                                    <span>PESAN / + KERANJANG</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          {/* KARTU DRIVER OTOMATIS BESAR SAAT DRIVER MENERIMA ORDERAN */}
          {activeOrder &&
            activeOrder.driverAccepted &&
            activeOrder.status !== OrderStatus.DITOLAK && (
              <section
                aria-label="Informasi Driver Pengantar"
                className="bg-white border-2 border-teal-600 rounded-3xl p-5 sm:p-6 shadow-md space-y-5"
              >
                <div className="bg-teal-600 text-white rounded-2xl p-4 sm:p-5">
                  <p className="text-xs font-extrabold tracking-wide text-teal-100 mb-1">
                    ORDER DITERIMA DRIVER
                  </p>
                  <p className="font-display text-base sm:text-xl font-extrabold leading-snug">
                    DRIVER{' '}
                    {(
                      activeOrder.driverFullName || activeOrder.driverName
                    ).toUpperCase()}
                    , DENGAN MENGENDARAI MOTOR{' '}
                    {(
                      activeOrder.driverVehicleName || 'MOTOR MUBA DELIVERY FOOD'
                    ).toUpperCase()}{' '}
                    WARNA{' '}
                    {(activeOrder.driverVehicleColor || '-').toUpperCase()},{' '}
                    {activeOrder.driverPlate.toUpperCase()}
                    {activeOrder.driverPhone
                      ? ` · NO. HP ${activeOrder.driverPhone}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  {resolvedActiveOrderDriverPhotoUrl ? (
                    <img
                      src={resolvedActiveOrderDriverPhotoUrl}
                      alt={`Foto Driver ${activeOrder.driverFullName || activeOrder.driverName}`}
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover border-4 border-teal-500 shadow-md shrink-0 mx-auto sm:mx-0"
                    />
                  ) : (
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-teal-600 border-4 border-teal-100 text-white font-display font-extrabold text-2xl sm:text-3xl flex items-center justify-center shrink-0 mx-auto sm:mx-0">
                      {(activeOrder.driverFullName || activeOrder.driverName)
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                  )}

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-sm sm:text-base">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                      <span className="text-xs font-bold text-slate-500 block">
                        Nama Driver
                      </span>
                      <span className="font-display font-extrabold text-slate-900">
                        {activeOrder.driverFullName || activeOrder.driverName}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                      <span className="text-xs font-bold text-slate-500 block">
                        Motor &amp; Warna
                      </span>
                      <span className="font-display font-extrabold text-slate-900">
                        {activeOrder.driverVehicleName || '-'} (
                        {activeOrder.driverVehicleColor || '-'})
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                      <span className="text-xs font-bold text-slate-500 block">
                        Plat Motor
                      </span>
                      <span className="font-display font-extrabold text-teal-700 tabular-nums">
                        {activeOrder.driverPlate}
                      </span>
                    </div>
                    <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5 sm:col-span-2 lg:col-span-3">
                      <span className="text-xs font-bold text-teal-700 block">
                        No. HP / WA Driver
                      </span>
                      <span className="font-display font-extrabold text-slate-900 tabular-nums">
                        {activeOrder.driverPhone ||
                          driver.phone ||
                          'Belum terdaftar'}
                      </span>
                    </div>
                  </div>
                </div>

                {showDriverPhonePanel && (
                  <div className="p-4 bg-teal-50 border border-teal-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-teal-800">
                        Nomor HP / WA Driver
                      </p>
                      <p className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                        {activeOrder.driverPhone ||
                          driver.phone ||
                          'Belum ada nomor HP driver terdaftar'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {(activeOrder.driverPhone || driver.phone) && (
                        <a
                          href={`tel:${(activeOrder.driverPhone || driver.phone || '').replace(/\s+/g, '')}`}
                          className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold rounded-xl inline-flex items-center gap-1.5"
                        >
                          <Phone className="w-4 h-4" />
                          <span>Panggil Sekarang</span>
                        </a>
                      )}
                      {hasActiveOrder && (
                        <button
                          type="button"
                          onClick={onOpenVideoCall}
                          className="px-4 py-2.5 bg-white border border-teal-600 text-teal-800 hover:bg-teal-100 text-xs font-extrabold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Video className="w-4 h-4" />
                          <span>Video Call</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onOpenChat}
                    disabled={!hasActiveOrder}
                    title={
                      hasActiveOrder
                        ? 'Buka Chat real-time dengan Driver'
                        : 'Chat hanya aktif setelah driver menerima pesanan Anda'
                    }
                    className="min-h-[52px] px-4 py-3 bg-teal-50 hover:bg-teal-100 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-teal-800 border-2 border-teal-600 font-display font-extrabold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MessageSquare className="w-5 h-5 text-teal-600" />
                    <span>CHAT</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDriverPhonePanel((prev) => !prev)}
                    className="min-h-[52px] px-4 py-3 bg-white hover:bg-teal-50 text-teal-800 border-2 border-teal-600 font-display font-extrabold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Phone className="w-5 h-5 text-teal-600" />
                    <span>TELEPON</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenCustomerTracking}
                    className="min-h-[52px] px-4 py-3 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Maximize2 className="w-5 h-5" />
                    <span>LIHAT RUTE DI APLIKASI</span>
                  </button>
                </div>
              </section>
            )}

          {/* TEMPAT 2: DATA PEMBAYARAN DRIVER REAL-TIME SAAT ORDER SUDAH DIBUAT / DITERIMA */}
          {activeOrder &&
            activeOrder.status !== OrderStatus.DITOLAK &&
            (assignedDriverUidForOrder ? (
              <DriverPaymentInfo
                driverId={assignedDriverUidForOrder}
                paymentMethodLabel={
                  activeOrder.paymentMethodLabel ||
                  activeOrder.metodeBayar ||
                  'Bayar Tunai (COD)'
                }
                onZoomQris={setLightboxPhoto}
                fallbackDriverName={
                  activeOrder.driverFullName ||
                  activeOrder.driverName ||
                  'Driver Anda'
                }
              />
            ) : (
              <section
                aria-label="Menunggu Pembayaran Driver"
                className="bg-white border-2 border-teal-500 rounded-3xl p-5 sm:p-6 shadow-md space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                      Pembayaran QRIS &amp; Transfer Driver
                    </h2>
                    <p className="text-xs text-slate-600">
                      Metode dipilih:{' '}
                      <strong className="text-teal-700">
                        {activeOrder.paymentMethodLabel ||
                          activeOrder.metodeBayar ||
                          'Bayar Tunai (COD)'}
                      </strong>
                    </p>
                  </div>
                </div>
                <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border-2 border-amber-300 text-center">
                  <p className="font-display text-sm sm:text-base font-extrabold text-amber-950">
                    Menunggu Driver Menerima Pesanan, Data Pembayaran Driver Akan
                    Muncul Disini
                  </p>
                </div>
              </section>
            ))}

          {/* NOTIFIKASI UPDATE STATUS REAL-TIME STEP 1-9 (1 BANNER TERBARU, TIDAK MENUMPUK) */}
          {activeOrder && stepBanner && stepBanner.orderId === activeOrder.id && (
            <div
              role="status"
              aria-live="polite"
              className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 shadow-sm flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 font-display font-extrabold text-xs tabular-nums">
                  {stepBanner.stepNumber}/9
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-sm sm:text-base font-extrabold text-emerald-950">
                      {stepBanner.title}
                    </p>
                    <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                      · {stepBanner.timeLabel}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-emerald-900 mt-0.5">
                    {stepBanner.message}
                  </p>
                </div>
              </div>
              {onDismissStepBanner && (
                <button
                  type="button"
                  onClick={onDismissStepBanner}
                  aria-label="Tutup banner status"
                  className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* TRACKING PESANAN LIVE BILA SUDAH ADA ORDER */}
          {activeOrder && (
            <OrderTrackingCard
              order={activeOrder}
              unreadMessages={unreadMessages}
              liveEtaMinutes={
                driverToCustomerKm !== null
                  ? Math.max(2, Math.round(driverToCustomerKm * 3))
                  : activeOrder.etaMinutes
              }
              onOpenChat={onOpenChat}
              onOpenVideoCall={onOpenVideoCall}
              onOpenReceipt={onOpenReceipt}
              onSubmitRating={onSubmitRating}
              onCompleteOrderByCustomer={onCompleteOrderByCustomer}
              onUpdateOrderItemPrice={onUpdateOrderItemPrice}
              onResetOrder={onResetOrder}
              onOpenFullscreenGps={handleOpenCustomerTracking}
            />
          )}

          {/* === KOLOM WAJIB: PROFIL PEMESAN (NAMA CUSTOMER) === */}
          <section
            ref={customerNameSectionRef}
            aria-label="Profil dan Nama Customer"
            className="bg-white border-2 border-teal-400 rounded-3xl p-5 sm:p-6 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-3.5 pb-2.5 border-b border-slate-100">
              <img
                src={MUBA_LOGO_SRC}
                alt="Logo Resmi MUBA DELIVERY FOOD"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-contain border-2 border-teal-500 bg-white p-0.5 shadow-sm shrink-0"
              />
              <div>
                <p className="text-xs font-extrabold tracking-wide text-teal-700 uppercase">
                  Profil Pemesan · MUBA DELIVERY FOOD
                </p>
                <label
                  htmlFor="customer-name-required-input"
                  className="block font-display text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5"
                >
                  NAMA CUSTOMER (Atas Nama Siapa){' '}
                  <span className="text-red-600" aria-label="Wajib diisi">
                    *
                  </span>
                </label>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              Nama ini otomatis terhubung ke sistem Driver MUBA DELIVERY FOOD agar pesanan sampai ke tujuan Anda.
            </p>

            <div className="relative">
              <User className="w-5 h-5 text-teal-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={customerNameInputRef}
                id="customer-name-required-input"
                type="text"
                required
                value={customerName}
                onChange={(e) => {
                  onChangeCustomerName(e.target.value);
                  if (customerNameError) setCustomerNameError(null);
                }}
                onBlur={onSaveCustomerProfile}
                placeholder="Wajib diisi, contoh: Felis"
                className={`w-full min-h-[58px] pl-12 pr-11 py-3 text-base sm:text-lg font-extrabold bg-slate-50 border-2 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white transition-colors ${
                  customerNameError
                    ? 'border-rose-500 focus:border-rose-600'
                    : 'border-slate-300 focus:border-teal-600'
                }`}
              />
              {customerName && (
                <button
                  type="button"
                  onClick={() => onChangeCustomerName('')}
                  aria-label="Hapus nama customer"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div>
              <label
                htmlFor="customer-phone-optional-input"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                No. HP / WhatsApp Customer (Opsional)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-teal-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="customer-phone-optional-input"
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => onChangeCustomerPhone(e.target.value)}
                  onBlur={onSaveCustomerProfile}
                  placeholder="Contoh: 0812xxxxxxxx"
                  className="w-full min-h-[48px] pl-11 pr-4 py-2.5 text-sm sm:text-base font-bold bg-slate-50 border border-slate-300 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white tabular-nums"
                />
              </div>
            </div>

            {onChangeCustomerEmail && (
              <div>
                <label
                  htmlFor="customer-email-optional-input"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Email Customer (Opsional)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-teal-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="customer-email-optional-input"
                    type="email"
                    value={customerEmail ?? ''}
                    onChange={(e) => onChangeCustomerEmail(e.target.value)}
                    onBlur={onSaveCustomerProfile}
                    placeholder="Contoh: nama@email.com (opsional)"
                    className="w-full min-h-[48px] pl-11 pr-4 py-2.5 text-sm sm:text-base font-bold bg-slate-50 border border-slate-300 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>
              </div>
            )}

            {customerNameError && (
              <p className="text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{customerNameError}</span>
              </p>
            )}
          </section>

          {/* === 1. KOLOM TITIK PEMESANAN - PALING ATAS, BESAR === */}
          <section
            aria-label="Titik Pemesanan"
            className="bg-white border-2 border-teal-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div>
              <p className="text-xs font-extrabold tracking-wide text-teal-700">
                LANGKAH 1 · TITIK AMBIL MUBA DELIVERY FOOD
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
                TITIK PEMESANAN
              </h1>
              <p className="text-sm sm:text-base font-medium text-slate-600 mt-1">
                Dari mana makanan diambil?
              </p>
            </div>

            <div className="space-y-3">
              {/* Kolom 1: Nama Warung / Tempat Pemesanan (Ketik Manual) */}
              <div>
                <label
                  htmlFor="pickup-name-input"
                  className="block text-xs sm:text-sm font-bold text-slate-800 mb-1.5"
                >
                  Nama Warung / Tempat Pemesanan (Ketik Manual)
                </label>
                <div className="relative">
                  <Store className="w-5 h-5 text-red-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="pickup-name-input"
                    type="text"
                    value={pickupLocation.name}
                    onChange={(e) => handlePickupNameChange(e.target.value)}
                    placeholder="Ketik manual atau pilih Amoeba Resto & Coffee..."
                    className="w-full min-h-[54px] pl-12 pr-11 py-3 text-base sm:text-lg font-extrabold bg-slate-50 border-2 border-slate-300 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white transition-colors"
                  />
                  {pickupLocation.name && (
                    <button
                      type="button"
                      onClick={() => handlePickupNameChange('')}
                      aria-label="Hapus nama warung"
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* FITUR 1: KOLOM KETERANGAN / PATOKAN DETAIL NAMA WARUNG / TEMPAT PEMESANAN */}
              <div className="bg-orange-50/60 border-2 border-orange-500 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="patokan-warung-detail-textarea"
                    className="block text-xs sm:text-sm font-extrabold text-orange-950"
                  >
                    📍 KOLOM KETERANGAN / PATOKAN DETAIL NAMA WARUNG / TEMPAT PEMESANAN
                  </label>
                  {isPatokanLockedByDriver && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-md text-[11px] font-extrabold">
                      <Lock className="w-3 h-3" />
                      <span>Terkunci (Driver Sudah Terima Order)</span>
                    </span>
                  )}
                </div>

                <p className="text-xs font-semibold text-orange-900 leading-relaxed">
                  Kolom keterangan / patokan detail nama warung / tempat pemesanan:
                  contoh warung bu silfi, disebelah SPBU, pinggir jalan raya.
                </p>

                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 top-3 text-base select-none pointer-events-none"
                  >
                    📍
                  </span>
                  <textarea
                    ref={patokanWarungTextareaRef}
                    id="patokan-warung-detail-textarea"
                    rows={3}
                    maxLength={MAX_PATOKAN_LENGTH}
                    disabled={isPatokanLockedByDriver}
                    value={patokanWarungInput}
                    onChange={(e) =>
                      handlePatokanWarungTextChange(e.target.value)
                    }
                    placeholder="Ketik patokan detail warung... contoh: Warung Bu Silfi, di sebelah SPBU, pinggir jalan raya, warung cat biru, depan toko bangunan"
                    className="w-full pl-10 pr-3 py-2.5 pb-7 bg-white border-2 border-orange-500 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed overflow-y-auto resize-y"
                  />
                  <span className="absolute right-3 bottom-2 text-[11px] font-extrabold text-orange-800 tabular-nums pointer-events-none">
                    {patokanWarungInput.length}/{MAX_PATOKAN_LENGTH}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {PATOKAN_WARUNG_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={isPatokanLockedByDriver}
                      onClick={() => handleInsertPatokanWarungChip(chip)}
                      className="px-2.5 py-1 bg-white hover:bg-orange-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-orange-900 border border-orange-400 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  <p className="text-[11px] font-bold text-orange-900">
                    Patokan ini akan dibaca driver secara real-time
                  </p>
                  <button
                    type="button"
                    disabled={isPatokanLockedByDriver || isSavingPatokanWarung}
                    onClick={() => void handleSavePatokanWarung()}
                    className="min-h-[42px] px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-display font-extrabold text-xs sm:text-sm rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    {isSavingPatokanWarung && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>SIMPAN PATOKAN WARUNG</span>
                  </button>
                </div>

                {patokanWarungError && (
                  <p className="text-xs sm:text-sm font-extrabold text-rose-700 bg-rose-50 border border-rose-300 rounded-xl px-3.5 py-2 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{patokanWarungError}</span>
                  </p>
                )}

                {patokanWarungStatus && (
                  <p
                    className={`text-xs font-bold rounded-xl px-3.5 py-2 flex items-center gap-2 border ${
                      patokanWarungStatus.type === 'pending'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{patokanWarungStatus.text}</span>
                  </p>
                )}
              </div>

              {/* Kolom 2: Alamat Titik Pemesanan (Ketik Manual - Pin Warung Terkunci) */}
              <div className="relative">
                <label
                  htmlFor="pickup-maps-input"
                  className="block text-xs sm:text-sm font-bold text-slate-800 mb-1.5"
                >
                  Alamat Titik Pemesanan (Ketik Manual)
                </label>
                <div className="relative">
                  <MapPin className="w-5 h-5 text-red-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={pickupAddressInputRef}
                    id="pickup-maps-input"
                    type="text"
                    value={pickupLocation.address}
                    onChange={(e) => handlePickupAddressChange(e.target.value)}
                    placeholder="Ketik alamat lengkap warung secara manual..."
                    className="w-full min-h-[60px] pl-12 pr-11 py-3.5 text-base sm:text-lg font-bold bg-slate-50 border-2 border-slate-300 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white transition-colors"
                  />
                  {pickupLocation.address && (
                    <button
                      type="button"
                      onClick={() => {
                        handlePickupAddressChange('');
                        pickupAddressInputRef.current?.focus();
                      }}
                      aria-label="Hapus alamat titik pemesanan"
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* FITUR 2: KOLOM PATOKAN DETAIL TITIK ALAMAT PEMESANAN */}
              <div className="bg-orange-50/60 border-2 border-orange-500 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="patokan-alamat-pemesanan-detail-textarea"
                    className="block text-xs sm:text-sm font-extrabold text-orange-950"
                  >
                    📍 KOLOM PATOKAN DETAIL TITIK ALAMAT PEMESANAN
                  </label>
                  {isPatokanLockedByDriver && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-md text-[11px] font-extrabold">
                      <Lock className="w-3 h-3" />
                      <span>Terkunci (Driver Sudah Terima Order)</span>
                    </span>
                  )}
                </div>

                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 top-3 text-base select-none pointer-events-none"
                  >
                    📍
                  </span>
                  <textarea
                    ref={patokanAlamatTextareaRef}
                    id="patokan-alamat-pemesanan-detail-textarea"
                    rows={3}
                    maxLength={MAX_PATOKAN_LENGTH}
                    disabled={isPatokanLockedByDriver}
                    value={patokanAlamatInput}
                    onChange={(e) =>
                      handlePatokanAlamatTextChange(e.target.value)
                    }
                    placeholder="Ketik patokan detail jika alamat sulit ditemukan... contoh: Masuk gang setelah SPBU, rumah ke-3 sebelah kanan, ada pohon mangga besar, tanya ke warung Bu Ani, rumah cat hijau pagar hitam"
                    className="w-full pl-10 pr-3 py-2.5 pb-7 bg-white border-2 border-orange-500 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed overflow-y-auto resize-y"
                  />
                  <span className="absolute right-3 bottom-2 text-[11px] font-extrabold text-orange-800 tabular-nums pointer-events-none">
                    {patokanAlamatInput.length}/{MAX_PATOKAN_LENGTH}
                  </span>
                </div>

                <p className="text-xs font-bold text-pink-700 bg-pink-50 border border-pink-200 rounded-xl px-3 py-2 leading-relaxed">
                  ⚠️ Jika alamat di atas belum terdaftar di peta, wajib isi kolom patokan ini agar driver tidak nyasar.
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  {PATOKAN_ALAMAT_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={isPatokanLockedByDriver}
                      onClick={() => handleInsertPatokanAlamatChip(chip)}
                      className="px-2.5 py-1 bg-white hover:bg-orange-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-orange-900 border border-orange-400 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  <p className="text-[11px] font-bold text-orange-900">
                    Patokan ini akan dibaca driver secara real-time
                  </p>
                  <button
                    type="button"
                    disabled={isPatokanLockedByDriver || isSavingPatokanAlamat}
                    onClick={() => void handleSavePatokanAlamat()}
                    className="min-h-[42px] px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-display font-extrabold text-xs sm:text-sm rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    {isSavingPatokanAlamat && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>SIMPAN PATOKAN ALAMAT PEMESANAN</span>
                  </button>
                </div>

                {patokanAlamatError && (
                  <p className="text-xs sm:text-sm font-extrabold text-rose-700 bg-rose-50 border border-rose-300 rounded-xl px-3.5 py-2 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{patokanAlamatError}</span>
                  </p>
                )}

                {patokanAlamatStatus && (
                  <p
                    className={`text-xs font-bold rounded-xl px-3.5 py-2 flex items-center gap-2 border ${
                      patokanAlamatStatus.type === 'pending'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{patokanAlamatStatus.text}</span>
                  </p>
                )}
              </div>

              {/* Tombol-Tombol Besar Titik Pemesanan (Pin Warung Terkunci) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setShowWarungPicker((prev) => !prev)}
                  className="min-h-[52px] px-4 py-3 bg-teal-600 hover:bg-teal-700 text-white font-display font-bold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Store className="w-5 h-5 shrink-0" />
                  <span>Pilih Warung Lain</span>
                  {showWarungPicker ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleViewOnMap('pickup')}
                  className="min-h-[52px] px-4 py-3 bg-white hover:bg-teal-50 text-teal-800 border-2 border-teal-600 font-display font-bold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MapIcon className="w-5 h-5 shrink-0 text-teal-600" />
                  <span>Lihat di Peta</span>
                </button>

                <div className="min-h-[52px] px-4 py-3 bg-rose-50 text-rose-900 border-2 border-rose-200 font-display font-bold text-xs sm:text-sm rounded-2xl flex items-center justify-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>Pin Warung Terkunci</span>
                </div>

                <button
                  type="button"
                  onClick={handleSavePickupAddress}
                  className="min-h-[52px] px-4 py-3 bg-slate-100 hover:bg-teal-50 text-slate-900 hover:text-teal-800 border-2 border-slate-200 hover:border-teal-400 font-display font-bold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookmarkCheck className="w-5 h-5 shrink-0 text-teal-600" />
                  <span>Simpan Alamat</span>
                </button>
              </div>

              {savedPickupMsg && (
                <p className="text-sm font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{savedPickupMsg}</span>
                </p>
              )}

              {/* Daftar Alamat Titik Pemesanan Tersimpan */}
              {savedPickups.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="block text-xs font-bold text-slate-500">
                    Alamat Pemesanan Tersimpan ({savedPickups.length}):
                  </span>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {savedPickups.map((loc) => {
                      const active =
                        pickupLocation.name === loc.name &&
                        pickupLocation.address === loc.address;
                      return (
                        <div
                          key={`${loc.name}-${loc.address}`}
                          className={`inline-flex items-center rounded-xl border shrink-0 transition-colors ${
                            active
                              ? 'bg-teal-600 text-white border-teal-600'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onChangePickup(loc)}
                            className="min-h-[40px] pl-3 pr-2 py-1 text-left cursor-pointer"
                          >
                            <span className="block text-xs font-extrabold leading-tight">
                              {loc.name}
                            </span>
                            <span
                              className={`block text-[11px] leading-tight max-w-[200px] truncate ${
                                active ? 'text-teal-50' : 'text-slate-500'
                              }`}
                            >
                              {loc.address}
                            </span>
                          </button>
                          {savedPickups.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedPickup(loc)}
                              aria-label={`Hapus ${loc.name}`}
                              className={`p-2 rounded-r-xl cursor-pointer ${
                                active
                                  ? 'text-teal-100 hover:text-white'
                                  : 'text-slate-400 hover:text-rose-600'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Daftar Warung Lain yang Bisa Dipilih */}
            {showWarungPicker && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    Pilih Warung Mitra MUBA DELIVERY FOOD:
                  </p>
                  <span className="text-xs font-bold text-slate-500 inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-rose-600" />
                    <span>Pin Warung Dikunci Sistem</span>
                  </span>
                </div>

                {warungs.length === 0 ? (
                  <p className="text-sm font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                    Belum ada resto terverifikasi. Hubungi admin untuk tambah resto.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {warungs.map((w) => {
                        const isSelected = pickupLocation.name === w.name;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            disabled={!w.isOpen}
                            onClick={() => {
                              onChangePickup({
                                name: w.name,
                                address: w.address,
                                coords: w.coords,
                              });
                              setShowWarungPicker(false);
                            }}
                            className={`text-left p-4 rounded-2xl border-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-teal-50 border-teal-600'
                                : w.isOpen
                                  ? 'bg-white border-slate-200 hover:border-teal-400'
                                  : 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-display text-base font-bold text-slate-900">
                                {w.name}
                              </p>
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                                  w.isOpen
                                    ? 'bg-teal-100 text-teal-800'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {w.isOpen ? 'Buka' : 'Tutup'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">
                              {w.address}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-slate-600 mt-2 tabular-nums">
                              <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                {w.rating.toFixed(1)}
                              </span>
                              <span>·</span>
                              <span>{w.reviewCount} ulasan</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs font-semibold text-slate-500">
                      Belum ada resto lain yang terverifikasi. Hubungi admin untuk tambah resto.
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* === 2. KOLOM NAMA MAKANAN / MINUMAN - PALING PENTING, BESAR === */}
          <section
            ref={foodSectionRef}
            aria-label="Nama Makanan atau Minuman"
            className="bg-white border-2 border-teal-500 rounded-3xl p-5 sm:p-6 shadow-md space-y-5"
          >
            <div>
              <p className="text-xs font-extrabold tracking-wide text-teal-700">
                LANGKAH 2 · OTOMATIS TERISI DARI BUKU MENU DIGITAL
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
                PESAN MENU MAKANAN{' '}
                <span className="text-red-600" aria-label="Wajib diisi">
                  *
                </span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600 mt-1">
                Pencet tombol PESAN di Buku Menu Digital di atas agar masuk otomatis beserta harga &amp; jumlah, atau ketik manual di bawah.
              </p>
            </div>

            {/* Kolom Ketik Manual Besar + Tombol Simpan */}
            <div className="relative space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-5 h-5 text-teal-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={foodInputRef}
                    type="text"
                    value={foodQuery}
                    onFocus={() => setShowAutocomplete(true)}
                    onChange={(e) => {
                      setFoodQuery(e.target.value);
                      setShowAutocomplete(true);
                      setFoodValidationMsg(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddManualFood();
                      }
                    }}
                    placeholder="Ketik makanan/minuman... (contoh: Nasi Goreng Amoeba, Ayam Bakar Madu, Gula Aren Ice Coffee)"
                    className="w-full min-h-[60px] pl-12 pr-4 py-3.5 text-base sm:text-lg font-semibold bg-slate-50 border-2 border-slate-300 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white transition-colors"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddManualFood}
                  className="min-h-[60px] px-6 py-3.5 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-base rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-5 h-5" />
                  <span>Tambahkan Menu</span>
                </button>
              </div>

              {foodValidationMsg && (
                <p className="text-sm font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                  {foodValidationMsg}
                </p>
              )}

              {/* Saran Otomatis / Autocomplete */}
              {(showAutocomplete || foodQuery.trim().length > 0) && (
                <div className="bg-white border-2 border-teal-200 rounded-2xl shadow-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-teal-50 border-b border-teal-100 flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-teal-800 inline-flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-teal-600" />
                      Saran Otomatis Menu Warung (Klik untuk pilih)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAutocomplete(false)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Tutup Saran
                    </button>
                  </div>

                  {/* Opsi simpan ketikan manual jika belum ada di daftar */}
                  {foodQuery.trim().length > 0 && !hasExactCatalogMatch && (
                    <button
                      type="button"
                      onClick={handleAddManualFood}
                      className="w-full text-left px-4 py-3.5 bg-amber-50/80 hover:bg-amber-100/70 border-b border-amber-200 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={DEFAULT_CUSTOM_FOOD_SVG}
                          alt="Menu ketik manual"
                          className="w-12 h-12 rounded-xl object-cover border border-amber-200 bg-white shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-display text-base font-extrabold text-slate-900 truncate">
                            {foodQuery.trim()} - Harga Menyusul
                          </p>
                          <p className="text-xs font-semibold text-amber-800">
                            Harga belum tersedia di data resto. Bisa isi harga manual setelah ditambahkan.
                          </p>
                        </div>
                      </div>
                      <span className="px-3.5 py-2 bg-teal-600 text-white text-xs font-extrabold rounded-xl shrink-0">
                        + Simpan
                      </span>
                    </button>
                  )}

                  <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {autocompleteMatches.map((item) => {
                      const hasImgErr = imgErrors[item.id];
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectCatalogFood(item)}
                            className="w-full text-left px-4 py-3 hover:bg-teal-50/70 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                role="button"
                                tabIndex={0}
                                aria-label={`Perbesar foto ${item.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLightboxPhoto({
                                    src:
                                      item.imageUrl || DEFAULT_CUSTOM_FOOD_SVG,
                                    title: item.name,
                                    subtitle: item.restaurantName,
                                    price: item.price,
                                    badge: item.restaurantName,
                                    fallbackSrc: DEFAULT_CUSTOM_FOOD_SVG,
                                  });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setLightboxPhoto({
                                      src:
                                        item.imageUrl ||
                                        DEFAULT_CUSTOM_FOOD_SVG,
                                      title: item.name,
                                      subtitle: item.restaurantName,
                                      price: item.price,
                                      badge: item.restaurantName,
                                      fallbackSrc: DEFAULT_CUSTOM_FOOD_SVG,
                                    });
                                  }
                                }}
                                className="relative w-12 h-12 rounded-xl overflow-hidden border border-slate-200 shrink-0 cursor-zoom-in"
                              >
                                {!hasImgErr ? (
                                  <img
                                    src={item.imageUrl}
                                    alt={item.name}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setImgErrors((prev) => ({
                                        ...prev,
                                        [item.id]: true,
                                      }))
                                    }
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <img
                                    src={DEFAULT_CUSTOM_FOOD_SVG}
                                    alt={item.name}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded bg-black/65 text-white flex items-center justify-center">
                                  <ZoomIn className="w-2.5 h-2.5" />
                                </span>
                              </span>
                              <div className="min-w-0">
                                <p className="font-display text-base font-bold text-slate-900 truncate">
                                  {item.name}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {item.restaurantName}
                                </p>
                              </div>
                            </div>

                            <span className="font-display text-base font-extrabold text-teal-700 tabular-nums shrink-0">
                              {formatRupiah(item.price)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* 2 KOLOM KETIK MANUAL HARGA MENU & HARGA SEGERA MENYUSUL (TAMBAHAN LANGKAH 2) */}
              <div className="pt-2 space-y-3">
                {foodQuery.trim().length === 0 && customCartItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs">
                    <span className="font-bold text-slate-600">
                      Item Manual Aktif:
                    </span>
                    {customCartItems.map((ci) => {
                      const isTarget = activeCustomCartTarget?.food.id === ci.food.id;
                      const st = ci.food.priceStatus;
                      return (
                        <button
                          key={ci.food.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomCartId(ci.food.id);
                            setKolom1Error(null);
                            setKolom2Error(null);
                          }}
                          className={`px-2.5 py-1 rounded-xl font-extrabold border transition-colors cursor-pointer ${
                            isTarget
                              ? 'bg-teal-600 text-white border-teal-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-teal-400'
                          }`}
                        >
                          {ci.food.name}
                          {st === 'MANUAL'
                            ? ` (${formatRupiah(ci.food.price)})`
                            : st === 'MENYUSUL'
                              ? ' (Menyusul)'
                              : ''}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* KOLOM 1 — KETIK MANUAL HARGA MENU MAKANAN / MINUMAN */}
                <div
                  className={`rounded-2xl border-2 p-4 space-y-2.5 transition-colors ${
                    isKolom1DisabledByExclusivity
                      ? 'bg-slate-100 border-slate-200 opacity-75'
                      : 'bg-teal-50/50 border-teal-400'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="customer-kolom1-manual-price"
                      className="block text-xs sm:text-sm font-extrabold text-slate-900"
                    >
                      Ketik Manual Harga Menu Makanan / Minuman
                    </label>
                    <span className="text-[11px] font-bold text-teal-800 bg-white border border-teal-200 rounded-lg px-2 py-0.5">
                      Khusus Customer (Driver Read-Only)
                    </span>
                  </div>

                  {isKolom1DisabledByExclusivity && (
                    <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
                      Kolom 1 dinonaktifkan karena item{' '}
                      <strong>
                        {activeCustomCartTarget?.food.name || 'ini'}
                      </strong>{' '}
                      memakai Harga Menyusul (Kolom 2) dan hanya bisa diisi Driver. Hapus item di Daftar Pesanan jika ingin ganti ke Harga Manual.
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-extrabold text-slate-500 pointer-events-none">
                        Rp
                      </span>
                      <input
                        id="customer-kolom1-manual-price"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={500}
                        disabled={isKolom1DisabledByExclusivity}
                        value={kolom1PriceInput}
                        onChange={(e) => {
                          setKolom1PriceInput(e.target.value);
                          setKolom1Error(null);
                          setKolom1StatusMsg(null);
                          setKolom2Error(null);
                        }}
                        placeholder="Ketik harga menu (contoh: 15000)"
                        className="w-full min-h-[50px] pl-10 pr-4 py-2.5 bg-white border-2 border-teal-300 rounded-xl text-sm sm:text-base font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={isKolom1DisabledByExclusivity}
                      onClick={handleSaveKolom1ManualPrice}
                      className="min-h-[50px] px-4 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-display font-extrabold text-xs sm:text-sm rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Save className="w-4 h-4 shrink-0" />
                      <span>SIMPAN HARGA MENU MAKANAN / MINUMAN</span>
                    </button>
                  </div>

                  {kolom1PriceInput.trim().length > 0 &&
                    !isKolom1DisabledByExclusivity && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-teal-800">
                        <span>
                          Kolom 2 (Harga Menyusul) otomatis nonaktif selama Anda memilih Harga Manual (Kolom 1).
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setKolom1PriceInput('');
                            setKolom1Error(null);
                          }}
                          className="underline text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Kosongkan Kolom 1
                        </button>
                      </div>
                    )}

                  {kolom1Error && (
                    <p
                      role="alert"
                      className="text-xs sm:text-sm font-extrabold text-rose-700 bg-rose-50 border border-rose-300 rounded-xl px-3.5 py-2 flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{kolom1Error}</span>
                    </p>
                  )}

                  {kolom1StatusMsg && (
                    <p className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-xl px-3.5 py-2 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{kolom1StatusMsg}</span>
                    </p>
                  )}
                </div>

                {/* KOLOM 2 — HARGA MAKANAN / MINUMAN SEGERA MENYUSUL */}
                <div
                  className={`rounded-2xl border-2 p-4 space-y-2.5 transition-colors ${
                    isKolom2DisabledByExclusivity
                      ? 'bg-slate-100 border-slate-200 opacity-75'
                      : 'bg-amber-50/70 border-amber-400'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="customer-kolom2-menyusul-readonly"
                      className="block text-xs sm:text-sm font-extrabold text-amber-950"
                    >
                      Harga Makanan / Minuman Segera Menyusul
                    </label>
                    <span className="text-[11px] font-bold text-amber-900 bg-white border border-amber-300 rounded-lg px-2 py-0.5">
                      Khusus Driver yang Isi Harga
                    </span>
                  </div>

                  {isKolom2DisabledByExclusivity && (
                    <p className="text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-xl px-3 py-2">
                      Kolom 2 dinonaktifkan karena Anda memilih Harga Manual (Kolom 1).
                      {activeTargetPriceStatus === 'MANUAL'
                        ? ' Hapus item dari Daftar Pesanan jika ingin ganti ke Harga Menyusul.'
                        : ''}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="customer-kolom2-menyusul-readonly"
                      type="text"
                      disabled
                      readOnly
                      value="Harga menyusul - Driver yang isi harga dari warung (Customer tidak perlu ketik harga)"
                      className="flex-1 min-h-[50px] px-3.5 py-2.5 bg-slate-100 border-2 border-slate-300 rounded-xl text-xs sm:text-sm font-semibold text-slate-500 cursor-not-allowed"
                    />

                    <button
                      type="button"
                      disabled={
                        isKolom2DisabledByExclusivity ||
                        activeTargetPriceStatus === 'MENYUSUL'
                      }
                      onClick={handleSaveKolom2Menyusul}
                      className="min-h-[50px] px-4 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-display font-extrabold text-xs sm:text-sm rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Tag className="w-4 h-4 shrink-0" />
                      <span>
                        SIMPAN - HARGA MAKANAN / MINUMAN SEGERA MENYUSUL
                      </span>
                    </button>
                  </div>

                  {kolom2Error && (
                    <p
                      role="alert"
                      className="text-xs sm:text-sm font-extrabold text-rose-700 bg-rose-50 border border-rose-300 rounded-xl px-3.5 py-2 flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{kolom2Error}</span>
                    </p>
                  )}

                  {kolom2StatusMsg && (
                    <p className="text-xs font-bold text-amber-950 bg-amber-100 border border-amber-300 rounded-xl px-3.5 py-2 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>{kolom2StatusMsg}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Tombol Cepat Saran Populer */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <span className="text-xs font-bold text-slate-500 shrink-0">
                  Cepat Pilih:
                </span>
                {menuItems.length === 0 ? (
                  <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 whitespace-nowrap">
                    Belum ada resto terverifikasi. Buka tab Pemilik Warung atau hubungi Admin untuk mengaktifkan Amoeba Resto &amp; Coffee.
                  </span>
                ) : (
                  menuItems.slice(0, 7).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectCatalogFood(item)}
                      className="min-h-[40px] px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      + {item.name} ({formatRupiah(item.price)})
                    </button>
                  ))
                )}
              </div>

              {/* Kolom Alamat & Simpan Alamat di Bagian Nama Makanan / Minuman */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <label
                  htmlFor="food-address-save-input"
                  className="block text-xs sm:text-sm font-bold text-slate-800"
                >
                  Alamat Makanan / Minuman (Ketik Manual &amp; Simpan Alamat)
                </label>

                <div className="relative">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <MapPin className="w-5 h-5 text-teal-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={foodAddressInputRef}
                        id="food-address-save-input"
                        type="text"
                        value={foodAddressInput}
                        onChange={(e) => {
                          setFoodAddressInput(e.target.value);
                          setFoodAddressCoords(null);
                        }}
                        placeholder={`Ketik alamat menu/warung... (default: ${pickupLocation.address})`}
                        className="w-full min-h-[52px] pl-12 pr-10 py-3 text-sm sm:text-base font-semibold bg-slate-50 border-2 border-slate-300 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white transition-colors"
                      />
                      {foodAddressInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setFoodAddressInput('');
                            setFoodAddressCoords(null);
                            foodAddressInputRef.current?.focus();
                          }}
                          aria-label="Hapus alamat menu"
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveFoodAddress}
                      className="min-h-[52px] px-5 py-3 bg-slate-100 hover:bg-teal-50 text-slate-900 hover:text-teal-800 border-2 border-slate-200 hover:border-teal-400 font-display font-bold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <BookmarkCheck className="w-5 h-5 text-teal-600 shrink-0" />
                      <span>Simpan Alamat</span>
                    </button>
                  </div>
                </div>

                {savedFoodAddressMsg && (
                  <p className="text-sm font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>{savedFoodAddressMsg}</span>
                  </p>
                )}

                {savedFoodAddresses.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <span className="text-xs font-bold text-slate-500 shrink-0">
                      Alamat Tersimpan:
                    </span>
                    {savedFoodAddresses.map((loc) => {
                      const active =
                        (foodAddressInput || pickupLocation.address) ===
                        loc.address;
                      return (
                        <div
                          key={`${loc.name}-${loc.address}`}
                          className={`inline-flex items-center rounded-xl border shrink-0 transition-colors ${
                            active
                              ? 'bg-teal-600 text-white border-teal-600'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setFoodAddressInput(loc.address);
                              setFoodAddressCoords(loc.coords);
                              onChangePickup(loc);
                            }}
                            className="min-h-[36px] pl-3 pr-2 py-1 text-left text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            {loc.address}
                          </button>
                          {savedFoodAddresses.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedFoodAddress(loc)}
                              aria-label={`Hapus alamat ${loc.address}`}
                              className={`p-1.5 rounded-r-xl cursor-pointer ${
                                active
                                  ? 'text-teal-100 hover:text-white'
                                  : 'text-slate-400 hover:text-rose-600'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Daftar Makanan / Minuman yang Ditambahkan */}
            <div ref={cartListRef} className="space-y-3 pt-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-teal-600" />
                  <span>Daftar Pesanan Anda ({totalItems} Item)</span>
                </h3>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="text-xs sm:text-sm font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Kosongkan Daftar
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="p-6 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl text-center">
                  <p className="text-base font-bold text-slate-700">
                    Belum ada makanan / minuman ditambahkan
                  </p>
                  <p className="text-sm text-slate-500 mt-1">
                    Ketik nama makanan di kolom atas atau pilih dari daftar saran
                    otomatis.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {cart.map((item) => {
                    const isCustom = Boolean(item.food.isCustom);
                    const isUnpriced = isItemMenyusul(item.food);
                    const itemPriceStatus = resolveItemPriceStatus(item.food);
                    const canCustomerEditManual = isItemCustomerEditable(
                      item.food,
                    );
                    const isEditingThisPrice = editingCartPriceId === item.food.id;
                    const hasImgErr = imgErrors[item.food.id];

                    return (
                      <li
                        key={item.food.id}
                        className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          {/* Kiri: Foto Makanan Besar + Tengah: Nama Makanan */}
                          <div className="flex items-center gap-4 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxPhoto({
                                  src:
                                    !isCustom && !hasImgErr
                                      ? item.food.imageUrl
                                      : DEFAULT_CUSTOM_FOOD_SVG,
                                  title: item.food.name,
                                  subtitle: item.food.restaurantName,
                                  price: item.food.price,
                                  badge: item.food.restaurantName,
                                  fallbackSrc: DEFAULT_CUSTOM_FOOD_SVG,
                                })
                              }
                              aria-label={`Perbesar foto ${item.food.name}`}
                              className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-slate-200 bg-white shrink-0 shadow-xs cursor-zoom-in group"
                            >
                              {!isCustom && !hasImgErr ? (
                                <img
                                  src={item.food.imageUrl}
                                  alt={item.food.name}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setImgErrors((prev) => ({
                                      ...prev,
                                      [item.food.id]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                />
                              ) : (
                                <img
                                  src={DEFAULT_CUSTOM_FOOD_SVG}
                                  alt={item.food.name}
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/65 text-white flex items-center justify-center">
                                <ZoomIn className="w-3.5 h-3.5" />
                              </span>
                            </button>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <p className="font-display text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
                                {isUnpriced
                                  ? `${item.food.name} - Harga Menyusul`
                                  : item.food.name}
                              </p>
                              {isUnpriced ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs sm:text-sm font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-1 inline-block">
                                    Harga Menyusul · Menunggu harga dari Driver
                                  </span>
                                  {isCustom && !item.food.priceStatus && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedCustomCartId(item.food.id);
                                        setKolom1Error(null);
                                        setKolom2Error(null);
                                        foodSectionRef.current?.scrollIntoView({
                                          behavior: 'smooth',
                                          block: 'start',
                                        });
                                      }}
                                      className="px-3 py-1 bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold rounded-xl cursor-pointer"
                                    >
                                      Pilih Kolom 1 / Kolom 2 di Atas
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-xs sm:text-sm text-slate-600">
                                    {item.food.restaurantName}
                                    {item.food.bookFilter
                                      ? ` (${item.food.bookFilter})`
                                      : ''}{' '}
                                    · Harga:{' '}
                                    <span className="tabular-nums font-bold text-slate-900">
                                      {formatRupiah(item.food.price)} / porsi
                                      {itemPriceStatus === 'MANUAL'
                                        ? ' (Harga Manual Customer)'
                                        : itemPriceStatus === 'MANUAL_DRIVER'
                                          ? ' (Harga Diisi Driver)'
                                          : ''}
                                    </span>
                                  </p>
                                  {canCustomerEditManual && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCartPriceId(
                                          isEditingThisPrice ? null : item.food.id,
                                        );
                                        setManualCartPriceInput(
                                          String(item.food.price),
                                        );
                                        setManualPriceError(null);
                                      }}
                                      className="text-xs font-bold text-teal-700 hover:underline cursor-pointer"
                                    >
                                      Ubah Harga Manual
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Kanan: Jumlah + / - & Subtotal Makanan */}
                          <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200 shrink-0">
                            {!isUnpriced && (
                              <div className="sm:text-right">
                                <p className="text-[11px] font-semibold text-slate-500">
                                  Subtotal Makanan ({item.quantity}x)
                                </p>
                                <p className="font-display text-lg sm:text-xl font-extrabold text-teal-700 tabular-nums">
                                  {formatRupiah(item.food.price * item.quantity)}
                                </p>
                              </div>
                            )}

                            <div className="flex items-center gap-2 bg-white border-2 border-teal-200 rounded-2xl p-1.5">
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.food.id, -1)}
                                aria-label={`Kurangi ${item.food.name}`}
                                className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-5 h-5" />
                              </button>
                              <span className="w-8 text-center font-display text-lg font-extrabold text-slate-900 tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.food.id, 1)}
                                disabled={item.quantity >= item.food.stock}
                                aria-label={`Tambah ${item.food.name}`}
                                className="w-11 h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-5 h-5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => onRemoveFromCart(item.food.id)}
                              aria-label={`Hapus ${item.food.name}`}
                              className="w-11 h-11 rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-5 h-5" />
                            </button>
                          </div>
                        </div>

                        {/* Form Input Harga Manual (Customer) */}
                        {isEditingThisPrice && (
                          <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-2">
                            <p className="text-xs font-extrabold text-teal-900">
                              Tambah Harga Makanan Manual ({item.food.name} per porsi)
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="number"
                                min={1000}
                                step={500}
                                value={manualCartPriceInput}
                                onChange={(e) => {
                                  setManualCartPriceInput(e.target.value);
                                  setManualPriceError(null);
                                }}
                                placeholder="Masukkan harga asli warung, contoh: 20000"
                                className="flex-1 px-3.5 py-2.5 bg-white border border-teal-300 rounded-xl text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveManualCartPrice(item.food.id)
                                  }
                                  className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap"
                                >
                                  Simpan Harga
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCartPriceId(null);
                                    setManualPriceError(null);
                                  }}
                                  className="px-3 py-2.5 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                            {manualPriceError && (
                              <p className="text-xs font-bold text-rose-600">
                                {manualPriceError}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Kolom kecil Catatan untuk Warung + Alamat Item */}
                        <div className="pt-1 space-y-2">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Catatan untuk warung
                            </label>
                            <input
                              type="text"
                              value={item.notes ?? ''}
                              onChange={(e) =>
                                onUpdateCartItemNotes(
                                  item.food.id,
                                  e.target.value,
                                )
                              }
                              placeholder="Contoh: Tidak pedas, bungkus pisah"
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                            <span className="text-xs text-slate-600 inline-flex items-center gap-1.5 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                              <span className="truncate">
                                {item.food.restaurantAddress}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                saveFoodAddressPoint(
                                  item.food.restaurantName || item.food.name,
                                  item.food.restaurantAddress,
                                  item.food.restaurantCoords,
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-bold cursor-pointer shrink-0"
                            >
                              <BookmarkCheck className="w-3.5 h-3.5 text-teal-600" />
                              <span>Simpan Alamat</span>
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Tombol Besar [+ TAMBAH MAKANAN LAIN] */}
              <button
                type="button"
                onClick={handleAddAnotherFood}
                className="w-full min-h-[54px] py-3.5 px-5 bg-teal-50 hover:bg-teal-100 text-teal-800 border-2 border-dashed border-teal-500 rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <span>+ TAMBAH MAKANAN LAIN</span>
              </button>
            </div>

            {/* TOTAL HARGA OTOMATIS */}
            {cart.length > 0 && (
              <div className="bg-teal-50/60 border-2 border-teal-200 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="space-y-2 text-sm sm:text-base">
                  <div className="flex justify-between items-center gap-2 text-slate-700">
                    <span>Subtotal Makanan ({totalItems} porsi)</span>
                    <span className="font-extrabold text-slate-900 tabular-nums text-right">
                      {hasUnpricedItems
                        ? subtotal > 0
                          ? `${formatRupiah(subtotal)} (+ Harga Menyusul)`
                          : 'Menunggu harga dari Driver'
                        : formatRupiah(subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Jarak (KM)</span>
                    <span className="font-extrabold text-slate-900 tabular-nums">
                      {routeDistanceKm} KM
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-2 text-slate-700">
                    <div>
                      <span className="block">Ongkos Ojek Otomatis (Terkunci)</span>
                      <span className="block text-[11px] font-semibold text-teal-700 tabular-nums">
                        Rumus Paten: Rp 5.000 + ({Math.max(1, routeDistanceKm)} KM - 1) x Rp 2.000
                        {routeDistanceKm < 1 ? ' (Jarak < 1 KM = Rp 5.000)' : ''}
                      </span>
                    </div>
                    <span className="font-extrabold text-teal-800 tabular-nums shrink-0">
                      {formatRupiah(deliveryFeeEstimate)}
                    </span>
                  </div>
                  {hasUnpricedItems && (
                    <div className="bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5">
                      <p className="text-xs font-extrabold text-amber-950">
                        Total sementara belum termasuk item menyusul · Menunggu harga dari Driver
                      </p>
                      <p className="text-[11px] font-semibold text-amber-800 mt-0.5">
                        Harga item menyusul akan diisi langsung oleh Driver dari warung dan otomatis masuk total bayar.
                      </p>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-teal-200">
                    <span className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                      TOTAL BAYAR
                    </span>
                    <span className="font-display text-2xl sm:text-3xl font-extrabold text-teal-700 tabular-nums">
                      {formatRupiah(totalEstimate)}
                      {hasUnpricedItems ? ' (Sementara)' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Jarak &amp; ongkir dikunci otomatis oleh sistem (tidak dapat
                    diubah oleh Customer, Driver, atau Admin).
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* === 3. KOLOM TITIK RUMAH CUSTOMER - BESAR === */}
          <section
            aria-label="Titik Rumah Customer atau Titik Antar"
            className="bg-white border-2 border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold tracking-wide text-teal-700">
                  LANGKAH 3 · LOKASI PENGANTARAN (GEOAPIFY SNAP-TO-ROAD)
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
                  TITIK RUMAH CUSTOMER / TITIK ANTAR
                </h2>
                <p className="text-sm sm:text-base text-slate-600 mt-1">
                  Ketik alamat lengkap manual Anda di kolom yang ada atau tekan tombol{' '}
                  <strong>LOKASI SAYA (GPS)</strong> di bawah. Setelah pin jatuh, lokasi otomatis terkunci agar ongkir akurat.
                </p>
              </div>
              {isDropoffPinPermanentlyLocked ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-extrabold shrink-0">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Pin Terkunci Permanen</span>
                </span>
              ) : isDropoffPinLocked ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl text-xs font-extrabold shrink-0">
                  <Lock className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Pin Customer Terkunci</span>
                </span>
              ) : null}
            </div>

            {/* Kolom Alamat Manual yang Sudah Ada (JANGAN DIHAPUS / JANGAN DIDUPLIKAT) */}
            <div className="space-y-3">
              <div className="relative">
                <MapPin className="w-6 h-6 text-green-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={dropoffAddressInputRef}
                  type="text"
                  disabled={isDropoffPinPermanentlyLocked}
                  value={dropoffLocation.address}
                  onChange={(e) => handleDropoffInputChange(e.target.value)}
                  placeholder="Ketik alamat lengkap pengantaran (jalan, no rumah, kecamatan/kelurahan)..."
                  className="w-full min-h-[60px] pl-12 pr-11 py-3.5 text-base sm:text-lg font-bold bg-slate-50 border-2 border-slate-300 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors"
                />
                {dropoffLocation.address && !isDropoffPinPermanentlyLocked && (
                  <button
                    type="button"
                    onClick={() => handleDropoffInputChange('')}
                    aria-label="Hapus alamat pengantaran"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Tombol Wajib GPS + Kunci Alamat Manual + Simpan Alamat */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={isLocatingGps || isDropoffPinPermanentlyLocked || isDropoffPinLocked}
                  onClick={handleUseGpsLocation}
                  className="min-h-[52px] px-4 py-3 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white font-display font-bold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isLocatingGps ? (
                    <Loader2 className="w-5 h-5 shrink-0 animate-spin" />
                  ) : (
                    <Crosshair className="w-5 h-5 shrink-0" />
                  )}
                  <span>LOKASI SAYA (GPS)</span>
                </button>

                <button
                  type="button"
                  disabled={isGeocodingManual || isDropoffPinPermanentlyLocked || isDropoffPinLocked}
                  onClick={() => void handleGeocodeAndLockManualAddress()}
                  className="min-h-[52px] px-4 py-3 bg-white hover:bg-teal-50 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-teal-800 border-2 border-teal-600 disabled:border-slate-300 font-display font-bold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isGeocodingManual ? (
                    <Loader2 className="w-5 h-5 shrink-0 animate-spin" />
                  ) : (
                    <Lock className="w-5 h-5 shrink-0" />
                  )}
                  <span>Kunci dari Alamat Manual</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveAddress}
                  className="min-h-[52px] px-4 py-3 bg-slate-100 hover:bg-teal-50 text-slate-900 hover:text-teal-800 border-2 border-slate-200 hover:border-teal-400 font-display font-bold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookmarkCheck className="w-5 h-5 shrink-0 text-teal-600" />
                  <span>Simpan Alamat</span>
                </button>
              </div>

              {/* Tombol Perbaiki Lokasi Saya (Maksimal 1x Sebelum Checkout) */}
              {isDropoffPinLocked && !isDropoffPinPermanentlyLocked && dropoffFixUsedCount < 1 && (
                <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm font-bold text-amber-950">
                    Pin Customer sudah dikunci otomatis. Jika titik rumah kurang pas, Anda dapat menekan{' '}
                    <strong>Perbaiki Lokasi Saya</strong> maksimal 1x sebelum checkout.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onRequestFixDropoffOnce();
                      setGpsErrorAlert(null);
                      setGpsStatusMsg(
                        'Kesempatan 1x perbaikan lokasi aktif! Silakan tekan LOKASI SAYA (GPS) atau perbaiki Alamat Manual lalu Kunci.',
                      );
                    }}
                    className="min-h-[44px] px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-display font-extrabold text-xs sm:text-sm rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Perbaiki Lokasi Saya (1x)</span>
                  </button>
                </div>
              )}

              {gpsErrorAlert && (
                <div
                  role="alert"
                  className="text-sm font-extrabold text-rose-800 bg-rose-50 border-2 border-rose-300 rounded-xl px-4 py-3 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p>{gpsErrorAlert}</p>
                    <p className="text-xs font-semibold text-rose-700 mt-1">
                      Anda tetap bisa memesan dengan mengisi kolom alamat lengkap manual di atas lalu menekan Kunci dari Alamat Manual atau langsung PESAN SEKARANG.
                    </p>
                  </div>
                </div>
              )}

              {gpsStatusMsg && (
                <p className="text-sm font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
                  <Check className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{gpsStatusMsg}</span>
                </p>
              )}

              {savedAddressMsg && (
                <p className="text-sm font-bold text-green-800 bg-green-50 border border-green-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                  <span>{savedAddressMsg}</span>
                </p>
              )}

              {/* Kolom Kecil Patokan Rumah */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  Patokan Rumah / Catatan buat Driver
                </label>
                <input
                  type="text"
                  value={dropoffLocation.landmark ?? ''}
                  onChange={(e) =>
                    onChangeDropoff({
                      ...dropoffLocation,
                      landmark: e.target.value,
                    })
                  }
                  placeholder="Contoh: Depan Masjid, Rumah Cat Hijau"
                  className="w-full min-h-[48px] px-4 py-2.5 bg-white border-2 border-slate-200 rounded-xl text-sm sm:text-base font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                />
              </div>

              {/* Alamat Tersimpan */}
              <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-1">
                <span className="text-xs font-bold text-slate-500 shrink-0">
                  Alamat Tersimpan:
                </span>
                {savedAddresses.map((addr) => {
                  const active = dropoffLocation.address === addr.address;
                  return (
                    <button
                      key={addr.address}
                      type="button"
                      disabled={isDropoffPinPermanentlyLocked || isDropoffPinLocked}
                      onClick={async () => {
                        try {
                          const snapped = await snapCoordsToRoadOnServer(addr.coords);
                          onLockDropoffPin({
                            ...addr,
                            coords: snapped.snappedCoords,
                          });
                        } catch {
                          onLockDropoffPin(addr);
                        }
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400'
                      }`}
                    >
                      {addr.address}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* === 4. PETA PENGANTARAN GEOAPIFY + OPENFREEMAP === */}
          <section
            ref={mapSectionRef}
            aria-label="Langkah 4 Peta Rute Pengantaran"
            className="bg-white border-2 border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
          >
            {/* 1. Judul PETA RUTE PENGANTARAN */}
            <div>
              <p className="text-xs font-extrabold tracking-wide text-teal-700 uppercase">
                LANGKAH 4 · RUTE JALAN GEOAPIFY &amp; OPENFREEMAP (PIN TERKUNCI)
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
                PETA RUTE PENGANTARAN
              </h2>
            </div>

            {/* 2. Badge Jarak Jalan 4.1 KM · 5 Menit */}
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 font-bold text-xs sm:text-sm tabular-nums shadow-xs">
                <Navigation className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  Jarak Jalan {activeOrder?.distanceKm ?? routeDistanceKm} KM · {activeOrder?.etaMinutes ?? routeEtaMinutes} Menit
                </span>
              </div>
            </div>

            {/* 3. PETA OpenFreeMap (tinggi 320px, 1 Pin Warung merah, 1 Pin Customer hijau, 1 garis rute biru, tidak boleh ketutupan) */}
            <div>
              <LiveDeliveryMap
                pickupLocation={activeOrder?.pickupLocation ?? pickupLocation}
                dropoffLocation={activeOrder?.dropoffLocation ?? dropoffLocation}
                routePath={routePath}
                height={320}
                focusInfo={mapFocusInfo}
              />
            </div>

            {/* 4. Di BAWAH peta: HANYA 2 kotak, 1x Pin Warung (Terkunci Mati) dan 1x Pin Customer (Terkunci · Snap to Road) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="p-4 rounded-2xl bg-red-50/80 border-2 border-red-200 space-y-1.5">
                <p className="font-extrabold text-red-700 flex items-center gap-1.5 text-xs">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Pin Warung (Terkunci Mati)</span>
                </p>
                <p className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  {(activeOrder?.pickupLocation ?? pickupLocation).name}
                </p>
                <p className="text-slate-600 text-xs line-clamp-2">
                  {(activeOrder?.pickupLocation ?? pickupLocation).address}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 tabular-nums pt-0.5">
                  Koordinat: {(activeOrder?.pickupLocation ?? pickupLocation).coords.lat.toFixed(5)}, {(activeOrder?.pickupLocation ?? pickupLocation).coords.lng.toFixed(5)}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-green-50/80 border-2 border-green-200 space-y-1.5">
                <p className="font-extrabold text-green-700 flex items-center gap-1.5 text-xs">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Pin Customer (Terkunci · Snap to Road)</span>
                </p>
                <p className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  {(activeOrder?.dropoffLocation ?? dropoffLocation).name}
                </p>
                <p className="text-slate-600 text-xs line-clamp-2">
                  {(activeOrder?.dropoffLocation ?? dropoffLocation).address}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 tabular-nums pt-0.5">
                  Koordinat: {(activeOrder?.dropoffLocation ?? dropoffLocation).coords.lat.toFixed(5)}, {(activeOrder?.dropoffLocation ?? dropoffLocation).coords.lng.toFixed(5)}
                </p>
              </div>
            </div>

            {/* 5. Di bawah kotak: Jarak Jalan 4.1 KM · Ongkir Rp 11.200 (WAJIB pakai rumus 5.000 + 2.000/KM, JANGAN 0) */}
            <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-sm">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold text-teal-400 uppercase tracking-wider">
                  Rincian Ongkos Ojek Terkunci Sistem
                </p>
                <p className="text-base sm:text-xl font-extrabold tabular-nums">
                  Jarak Jalan {activeOrder?.distanceKm ?? routeDistanceKm} KM · Ongkir {formatRupiah(calculateLockedDeliveryFee(activeOrder?.distanceKm ?? routeDistanceKm))}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className="inline-block text-xs font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-1 rounded-lg tabular-nums">
                  Rumus: Rp 5.000 + ({activeOrder?.distanceKm ?? routeDistanceKm} KM - 1) × Rp 2.000
                </span>
              </div>
            </div>

            {/* 6. Di bawah ongkir: HANYA 2 tombol, LIHAT RUTE DI APLIKASI dan LIHAT RUTE LAYAR PENUH */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleOpenCustomerTracking}
                className="min-h-[50px] px-4 py-3 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
              >
                <Navigation className="w-5 h-5 shrink-0" />
                <span>LIHAT RUTE DI APLIKASI</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCustomerTracking}
                className="min-h-[50px] px-4 py-3 bg-slate-800 hover:bg-slate-900 text-white font-display font-extrabold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
              >
                <Maximize2 className="w-5 h-5 shrink-0 text-teal-400" />
                <span>LIHAT RUTE LAYAR PENUH</span>
              </button>
            </div>
          </section>

          {/* === BAGIAN 3: BUKU PANDUAN HIJAU TOSCA + 2 PILIHAN METODE BAYAR + PESAN SEKARANG === */}
          <section className="pt-2 space-y-4">
            {cart.length > 0 && (
              <div className="bg-white border-2 border-teal-500 rounded-2xl p-4 sm:p-5 shadow-sm space-y-2.5 text-sm sm:text-base">
                <p className="text-xs font-extrabold tracking-wide text-teal-700">
                  RINGKASAN HARGA MENU + ONGKIR + JARAK KM (TERKUNCI SERVER)
                </p>
                <div className="flex justify-between text-slate-700">
                  <span>Harga Menu ({totalItems} item):</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {hasUnpricedItems
                      ? subtotal > 0
                        ? `${formatRupiah(subtotal)} (+ Harga Menyusul)`
                        : 'Menunggu harga dari Driver'
                      : formatRupiah(subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Jarak Jalan (Geoapify):</span>
                  <span className="font-extrabold text-slate-900 tabular-nums">
                    {routeDistanceKm} KM
                  </span>
                </div>
                <div className="flex justify-between items-start gap-2 text-slate-700">
                  <div>
                    <span className="block">Ongkir Otomatis:</span>
                    <span className="block text-[11px] font-semibold text-teal-700 tabular-nums">
                      Rp 5.000 + ({Math.max(1, routeDistanceKm)} KM - 1) x Rp 2.000
                    </span>
                  </div>
                  <span className="font-extrabold text-teal-700 tabular-nums shrink-0">
                    {formatRupiah(deliveryFeeEstimate)}
                  </span>
                </div>
                {hasUnpricedItems && (
                  <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    Total sementara belum termasuk item menyusul · Menunggu harga dari Driver
                  </p>
                )}
                <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                  <span className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                    TOTAL BAYAR (Menu + Ongkir):
                  </span>
                  <span className="font-display text-xl sm:text-2xl font-extrabold text-teal-700 tabular-nums">
                    {formatRupiah(totalEstimate)}
                    {hasUnpricedItems ? ' (Sementara)' : ''}
                  </span>
                </div>
              </div>
            )}

            {/* 1. BUKU PANDUAN & PERINGATAN HIJAU TOSCA (TERTUTUP DEFAULT, KLIK UNTUK MEMBACA) */}
            <article
              aria-label="Buku Panduan dan Peringatan MUBA Delivery Food"
              className="relative overflow-hidden rounded-3xl border-2 border-teal-700 bg-gradient-to-br from-teal-700 via-teal-600 to-teal-500 text-white shadow-xl"
            >
              {/* Efek Punggung Buku (Spine) Realistis */}
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-4 sm:w-5 bg-teal-900/75 border-r border-teal-300/35"
              />

              <button
                type="button"
                onClick={() => setIsGuideBookOpen((prev) => !prev)}
                aria-expanded={isGuideBookOpen}
                className="w-full pl-7 sm:pl-9 pr-4 sm:pr-6 py-4 sm:py-5 text-left flex flex-col sm:flex-row items-center gap-4 cursor-pointer hover:bg-white/5 transition-colors"
              >
                <img
                  src={guideBook.coverImageUrl || GUIDE_BOOK_DEFAULT_COVER_URL}
                  alt="Sampul Buku Panduan MUBA Delivery Food"
                  className="w-20 h-24 sm:w-24 sm:h-28 rounded-xl object-cover border-2 border-teal-200 bg-teal-800 shadow-md shrink-0"
                />
                <div className="flex-1 text-center sm:text-left space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-teal-950/50 border border-teal-200/40 text-[11px] font-extrabold tracking-wide text-teal-100">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>BUKU PANDUAN RESMI MUBA DELIVERY FOOD</span>
                  </span>
                  <h2 className="font-display text-sm sm:text-base font-black leading-snug text-white">
                    {guideBook.title || GUIDE_BOOK_COVER_TITLE}
                  </h2>
                  <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-100 bg-white/15 px-3 py-1 rounded-xl">
                    <span>
                      {isGuideBookOpen
                        ? 'Tutup Buku Panduan'
                        : 'Klik Untuk Membaca'}
                    </span>
                    {isGuideBookOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </p>
                </div>
              </button>

              {isGuideBookOpen && (
                <div className="pl-7 sm:pl-9 pr-4 sm:pr-6 pb-5 pt-1">
                  <div className="bg-white text-slate-900 rounded-2xl p-4 sm:p-5 border-2 border-teal-200 shadow-inner max-h-72 overflow-y-auto space-y-2">
                    <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-slate-800">
                      {guideBook.contentText || GUIDE_BOOK_DEFAULT_CONTENT_TEXT}
                    </pre>
                  </div>
                </div>
              )}
            </article>

            {/* 2. DUA (2) PILIHAN METODE PEMBAYARAN WAJIB (COD / QRIS-E-WALLET DRIVER) */}
            <section
              ref={paymentCheckoutSectionRef}
              aria-label="Pilihan Metode Pembayaran"
              className="bg-white border-2 border-teal-400 rounded-3xl p-4 sm:p-5 shadow-sm space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900">
                    PILIH METODE PEMBAYARAN (WAJIB PILIH &amp; SIMPAN)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Pilih salah satu metode bayar di bawah ini lalu klik{' '}
                    <strong>SIMPAN</strong> sebelum tekan PESAN SEKARANG.
                  </p>
                </div>
                {isCheckoutPaymentSaved && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-teal-600 text-white text-xs font-extrabold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Siap Order</span>
                  </span>
                )}
              </div>

              {checkoutPaymentToast && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-extrabold text-emerald-900 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{checkoutPaymentToast}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* PILIHAN 1: COD */}
                <div
                  onClick={() => {
                    onSelectCheckoutPaymentMethod?.('cod');
                    setCheckoutPaymentWarning(null);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCheckoutPaymentMethod?.('cod');
                      setCheckoutPaymentWarning(null);
                    }
                  }}
                  className={`rounded-2xl border-2 p-4 space-y-3 transition-all cursor-pointer flex flex-col justify-between ${
                    selectedCheckoutPaymentMethod === 'cod'
                      ? 'bg-teal-50 border-teal-600 ring-2 ring-teal-300 shadow-sm'
                      : 'bg-slate-50 border-slate-200 hover:border-teal-400'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-teal-800">
                        <Banknote className="w-5 h-5 shrink-0" />
                        <span className="font-display text-sm font-extrabold text-slate-900">
                          Bayar Orderan Secara Tunai (COD)
                        </span>
                      </div>
                      {selectedCheckoutPaymentMethod === 'cod' && (
                        <span
                          aria-label="Terpilih"
                          className="text-base leading-none shrink-0"
                        >
                          ✅
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Bayar tunai ke driver ketika orderan sampai ke rumah
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSaveCheckoutPaymentSelection('cod');
                    }}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      savedCheckoutPaymentMethod === 'cod'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-teal-600 hover:bg-teal-700 text-white'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {savedCheckoutPaymentMethod === 'cod'
                        ? 'TERSIMPAN (COD)'
                        : 'SIMPAN'}
                    </span>
                  </button>
                </div>

                {/* PILIHAN 2: QRIS / E-WALLET DRIVER */}
                <div
                  onClick={() => {
                    onSelectCheckoutPaymentMethod?.('qris_ewallet_driver');
                    setCheckoutPaymentWarning(null);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCheckoutPaymentMethod?.('qris_ewallet_driver');
                      setCheckoutPaymentWarning(null);
                    }
                  }}
                  className={`rounded-2xl border-2 p-4 space-y-3 transition-all cursor-pointer flex flex-col justify-between ${
                    selectedCheckoutPaymentMethod === 'qris_ewallet_driver'
                      ? 'bg-teal-50 border-teal-600 ring-2 ring-teal-300 shadow-sm'
                      : 'bg-slate-50 border-slate-200 hover:border-teal-400'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-teal-800">
                        <QrCode className="w-5 h-5 shrink-0" />
                        <span className="font-display text-sm font-extrabold text-slate-900">
                          Bayar Orderan Via QRIS / E-Wallet Driver MUBA Delivery
                          Food
                        </span>
                      </div>
                      {selectedCheckoutPaymentMethod ===
                        'qris_ewallet_driver' && (
                        <span
                          aria-label="Terpilih"
                          className="text-base leading-none shrink-0"
                        >
                          ✅
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Bayar via QRIS / DANA / OVO / GoPay / ShopeePay milik
                      driver yang menerima orderan kamu
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSaveCheckoutPaymentSelection('qris_ewallet_driver');
                    }}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      savedCheckoutPaymentMethod === 'qris_ewallet_driver'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-teal-600 hover:bg-teal-700 text-white'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {savedCheckoutPaymentMethod === 'qris_ewallet_driver'
                        ? 'TERSIMPAN (QRIS / E-WALLET)'
                        : 'SIMPAN'}
                    </span>
                  </button>
                </div>
              </div>

              {(checkoutPaymentWarning || !isCheckoutPaymentSaved) && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl text-xs font-extrabold border flex items-center gap-2 ${
                    checkoutPaymentWarning
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {checkoutPaymentWarning ||
                      'Silahkan pilih metode pembayaran dulu, klik SIMPAN, baru klik PESAN SEKARANG'}
                  </span>
                </div>
              )}
            </section>

            {/* TEMPAT 1: INFO PEMBAYARAN QRIS & E-WALLET/M-BANKING DRIVER ONLINE SEBELUM PESAN (TIDAK PERNAH DUPLIKAT DENGAN TEMPAT 2) */}
            {(!activeOrder || activeOrder.status === OrderStatus.DITOLAK) && (
              <div className="space-y-3">
                {activeOnlineDrivers.length > 1 && (
                  <div className="bg-white border border-teal-200 rounded-2xl p-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-700 mr-1">
                      Lihat Pembayaran Driver Online:
                    </span>
                    {activeOnlineDrivers.map((drv) => (
                      <button
                        key={drv.uid}
                        type="button"
                        onClick={() => setSelectedPreviewDriverId(drv.uid)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          resolvedPreviewDriver?.uid === drv.uid
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-teal-50'
                        }`}
                      >
                        {drv.fullName}
                      </button>
                    ))}
                  </div>
                )}

                {resolvedPreviewDriver ? (
                  <DriverPaymentInfo
                    driverId={resolvedPreviewDriver.uid}
                    paymentMethodLabel={
                      savedCheckoutPaymentMethod === 'qris_ewallet_driver'
                        ? 'Bayar Orderan Via QRIS / E-Wallet Driver MUBA Delivery Food'
                        : savedCheckoutPaymentMethod === 'cod'
                          ? 'Bayar Tunai (COD)'
                          : undefined
                    }
                    onZoomQris={setLightboxPhoto}
                    fallbackDriverName={resolvedPreviewDriver.fullName}
                  />
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 text-center">
                    Belum ada driver online saat ini. QRIS &amp; rekening driver
                    akan tampil otomatis saat ada driver yang online.
                  </div>
                )}
              </div>
            )}

            {/* 3. TOMBOL PESAN SEKARANG (TERKUNCI SEBELUM PILIH & SIMPAN METODE BAYAR) */}
            <button
              type="button"
              onClick={handleBottomOrderSubmit}
              aria-disabled={!isCheckoutPaymentSaved}
              className={`w-full min-h-[64px] py-4 px-6 font-display font-extrabold text-xl sm:text-2xl rounded-2xl flex items-center justify-center gap-3 transition-all ${
                isCheckoutPaymentSaved
                  ? 'bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white shadow-xl shadow-teal-600/25 cursor-pointer'
                  : 'bg-slate-300 text-slate-600 border-2 border-slate-400 cursor-not-allowed'
              }`}
            >
              {isCheckoutPaymentSaved ? (
                <ShoppingBag className="w-6 h-6 shrink-0" />
              ) : (
                <Lock className="w-6 h-6 shrink-0" />
              )}
              <span>PESAN SEKARANG</span>
            </button>
          </section>
        </div>
      )}

      {/* BUKU MENU DIGITAL FULL LAYAR HP */}
      <DigitalMenuBookModal
        isOpen={isMenuBookOpen}
        menuItems={menuItems}
        cart={cart}
        onClose={() => setIsMenuBookOpen(false)}
        onSelectMenu={handleChooseFromMenuBook}
        onUpdateQuantity={onUpdateQuantity}
        onGoToCart={() => {
          window.setTimeout(() => {
            cartListRef.current?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          }, 120);
        }}
      />

      {/* Detail Menu (dengan foto yang bisa diklik zoom fullscreen) */}
      <MenuDetailModal
        item={detailItem}
        qtyInCart={detailItem ? cartQtyMap[detailItem.id] || 0 : 0}
        onClose={() => setDetailItem(null)}
        onOrder={handleOrderFromInlineBook}
        onUpdateQuantity={onUpdateQuantity}
        onOpenPhoto={(photo) => setLightboxPhoto(photo)}
      />

      {/* Lightbox Foto Layar Penuh + Pinch/Double-Tap Zoom */}
      <FullscreenPhotoLightbox
        photo={lightboxPhoto}
        onClose={() => setLightboxPhoto(null)}
      />

      {/* Lacak GPS Driver Full Layar (Real-Time OpenFreeMap + Bottom Sheet Identitas Driver) */}
      {isTrackingFullScreenOpen && activeOrder && (
        <CustomerTrackingFullScreen
          orderId={activeOrder.id}
          driverId={activeOrder.driverUid || activeOrder.driverId || ''}
          customerId={activeOrder.customerUid || activeOrder.customerId || ''}
          onClose={() => setIsTrackingFullScreenOpen(false)}
        />
      )}
    </div>
  );
};
