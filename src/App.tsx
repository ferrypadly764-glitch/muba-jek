import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {AnimatePresence, motion} from 'motion/react';
import {
  BellRing,
  MessageSquare,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  ShoppingBag,
  Smartphone,
  Store,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {AppInstallSharePanelProps} from './components/AppInstallAndSharePanel';
import {CustomerSubTab, CustomerView} from './components/CustomerView';
import {
  AdminDriverPanel,
  DriverAuthGate,
} from './components/DriverAuthGate';
import {DriverView} from './components/DriverView';
import {FullscreenGpsTrackerModal} from './components/FullscreenGpsTrackerModal';
import {InAppChatModal} from './components/InAppChatModal';
import {InAppVideoCallModal} from './components/InAppVideoCallModal';
import {IntroGates} from './components/IntroGates';
import {MubaLogo} from './components/MubaLogo';
import {NotificationBell} from './components/NotificationBell';
import {ReceiptModal} from './components/ReceiptModal';
import {WarungView} from './components/WarungView';
import {AMOEBA_OFFICIAL_INFO} from './data/digitalMenuBookData';
import {INFINITY_OFFICIAL_INFO} from './data/infinityMenuData';
import {
  DEFAULT_DROPOFF_LOCATION,
  DEFAULT_PICKUP_LOCATION,
  INITIAL_DRIVER_WALLET,
  PRESET_CUSTOMER_LOCATIONS,
  VERIFIED_ALL_MENU_ITEMS,
  VERIFIED_WARUNGS,
} from './data/menuData';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreWriteQuotaTripped,
  OperationType,
  testConnection,
} from './firebase';
import {
  driverAllPhotosRef,
  driverCollectionRef,
  driverDocRef,
  driverProofsRef,
  ensureDriverDbAuth,
} from './services/driverStore';
import {
  acceptOrderInFirestore,
  adminApproveDriver,
  adminTulisPembayaran,
  bukaEmailCustomer,
  createDriverWalletRequestInFirestore,
  createOrderInFirestore,
  creditDriverWalletInFirestore,
  customerSelesaikanOrder,
  decrementMenuStockBatchInFirestore,
  DEFAULT_APP_PROMO_TEMPLATE,
  deleteMenuItemInFirestore,
  deleteSavedAddressInFirestore,
  docToActiveOrder,
  docToAdminActivityLog,
  docToDriverAccount,
  docToDriverFinanceProfile,
  docToDriverTopupProof,
  docToDriverWalletRequest,
  docToFoodItem,
  docToPaymentNumbersSettings,
  docToSecondFirestorePhoto,
  docToWarung,
  driverUpdateStatus,
  endOrderCallSignalInFirestore,
  enforceDriverPackageExpirationInFirestore,
  ensureDriverDoc,
  ensureLockedCanonicalAppShareDocInFirestore,
  FINAL_CANONICAL_APP_URL,
  flushPendingPatokanSyncInFirestore,
  formatPromoTextWithLink,
  isAdminLoginVerifying,
  isDriverPackageUnlocked,
  isPriorityDriverActive,
  logoutFirebaseSession,
  markNotificationsReadInFirestore,
  MERCHANT_AMOEBA_DOC_ID,
  MERCHANT_INFINITY_DOC_ID,
  pastikanAnonymous,
  PATOKAN_ALAMAT_DRAFT_KEY,
  PATOKAN_WARUNG_DRAFT_KEY,
  pushNotificationInFirestore,
  pushRealDriverGpsToFirestore,
  recordAppShareEventInFirestore,
  rejectOrderInFirestore,
  resolveCanonicalAppUrl,
  sanitizePatokanInputLive,
  sanitizePatokanText,
  saveAddressInFirestore,
  saveCustomerProfileInFirestore,
  saveMenuItemInFirestore,
  sendChatMessageInFirestore,
  setDriverAvailableInFirestore,
  submitDriverTopupProofInFirestore,
  submitOrderRatingInFirestore,
  syncVerifiedAmoebaToFirestore,
  toggleDriverWalletRequestApprovalInFirestore,
  toggleWarungOpenInFirestore,
  updateDriverOnlineInFirestore,
  updateOrderManualItemsInFirestore,
  updateUserPrefsDoc,
  updateWarungRatingInFirestore,
  uploadFotoDriver,
  withdrawDriverWalletInFirestore,
} from './services/firebaseService';
import {
  getDeliveryStepMeta,
  getDeliveryStepNumber,
  recordOrderStepTime,
} from './utils/deliverySteps';
import {
  ActiveOrder,
  AdminActivityLog,
  AdminAuthSession,
  AdminPaymentMethodId,
  AppNotification,
  AppRole,
  AppShareConfig,
  CartItem,
  ChatMessage,
  DriverFinanceProfile,
  DriverPackageId,
  DriverPackageOption,
  DriverProfile,
  DriverTopupProof,
  DriverWallet,
  DriverWalletRequest,
  FoodItem,
  ItemPriceStatus,
  LatLng,
  LocationPoint,
  OrderCallSignal,
  OrderDispatchInfo,
  OrderStatus,
  PaymentNumbersSettings,
  PublicDriverLocationDoc,
  RegisteredDriverAccount,
  SecondFirestorePhotoRecord,
  WarungInfo,
} from './types/muba';
import {
  calculateServerRouteAndFee,
  geocodeManualAddressOnServer,
} from './services/geoService';
import {
  calculateLockedDeliveryFee,
  evaluateOrderDispatchForDriver,
  haversineDistanceKm,
  normalizeDistanceKm,
} from './utils/deliveryPricing';
import {
  calculateOrderAndCartSubtotal,
  isItemCustomerEditable,
  isItemDriverEditable,
} from './utils/manualItemPricing';
import {CustomerCheckoutPaymentMethod} from './utils/driverPaymentCatalog';
import {
  NotificationSoundKind,
  playNotificationSound,
  requestAlertPermissions,
  showSystemBrowserNotification,
  stopNotificationSound,
  stopVibration,
  vibrate,
} from './utils/notificationAlerts';

function formatNowTime(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (
    typeof val === 'object' &&
    val !== null &&
    'toMillis' in val &&
    typeof (val as {toMillis: unknown}).toMillis === 'function'
  ) {
    return Number((val as {toMillis: () => number}).toMillis());
  }
  return 0;
}

interface SavedAddressDoc {
  id: string;
  kind: 'pickup' | 'food' | 'dropoff';
  point: LocationPoint;
}

export default function App() {
  const [introCompleted, setIntroCompleted] = useState(false);
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState(false);
  const [activeRole, setActiveRole] = useState<AppRole>(AppRole.CUSTOMER);
  const [customerSubTab, setCustomerSubTab] =
    useState<CustomerSubTab>('order');
  const [selectedCheckoutPaymentMethod, setSelectedCheckoutPaymentMethod] =
    useState<CustomerCheckoutPaymentMethod | null>(null);
  const [savedCheckoutPaymentMethod, setSavedCheckoutPaymentMethod] =
    useState<CustomerCheckoutPaymentMethod | null>(null);

  // Firebase Auth Session State
  const [currentUid, setCurrentUid] = useState<string>('');
  const [authReady, setAuthReady] = useState(false);
  const creatingCustomerAuthRef = useRef(false);
  const testedConnectionRef = useRef(false);
  const activeRoleRef = useRef(activeRole);

  useEffect(() => {
    activeRoleRef.current = activeRole;
  }, [activeRole]);

  // Catalog State from Firestore (ONLY verified Amoeba Resto & Coffee when synced)
  const [warungs, setWarungs] = useState<WarungInfo[]>([]);
  const [menuItems, setMenuItems] = useState<FoodItem[]>([]);

  // Location & Geoapify Route State (Pin Locking + Server Distance)
  const [pickupLocation, setPickupLocation] = useState<LocationPoint>(
    DEFAULT_PICKUP_LOCATION,
  );
  const hasCustomPickupRef = useRef(false);
  const [dropoffLocation, setDropoffLocation] = useState<LocationPoint>(
    DEFAULT_DROPOFF_LOCATION,
  );
  const [isDropoffPinLocked, setIsDropoffPinLocked] = useState<boolean>(false);
  const [dropoffFixUsedCount, setDropoffFixUsedCount] = useState<number>(0);
  const [isDropoffPinPermanentlyLocked, setIsDropoffPinPermanentlyLocked] =
    useState<boolean>(false);
  const [savedAddressDocs, setSavedAddressDocs] = useState<SavedAddressDoc[]>(
    [],
  );

  const [routePath, setRoutePath] = useState<LatLng[]>([]);
  const [routeDistanceKm, setRouteDistanceKm] = useState<number>(() =>
    normalizeDistanceKm(
      haversineDistanceKm(
        DEFAULT_PICKUP_LOCATION.coords,
        DEFAULT_DROPOFF_LOCATION.coords,
      ),
    ),
  );
  const [routeEtaMinutes, setRouteEtaMinutes] = useState<number>(() =>
    Math.max(
      4,
      Math.round(
        normalizeDistanceKm(
          haversineDistanceKm(
            DEFAULT_PICKUP_LOCATION.coords,
            DEFAULT_DROPOFF_LOCATION.coords,
          ),
        ) * 3,
      ),
    ),
  );
  const [serverDeliveryFeeEstimate, setServerDeliveryFeeEstimate] =
    useState<number>(() =>
      calculateLockedDeliveryFee(
        normalizeDistanceKm(
          haversineDistanceKm(
            DEFAULT_PICKUP_LOCATION.coords,
            DEFAULT_DROPOFF_LOCATION.coords,
          ),
        ),
      ),
    );
  const [isCalculatingRoute, setIsCalculatingRoute] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [activeOrderRoutePath, setActiveOrderRoutePath] = useState<LatLng[]>(
    [],
  );
  const [isCalculatingActiveOrderRoute, setIsCalculatingActiveOrderRoute] =
    useState<boolean>(false);
  const [activeOrderRouteError, setActiveOrderRouteError] = useState<
    string | null
  >(null);

  // User Preferences synced with Firestore users/{uid} & customers/{uid}
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>(() => {
    try {
      return window.localStorage.getItem('muba_customer_email') || '';
    } catch {
      return '';
    }
  });
  const lastSavedCustomerNameRef = useRef<string>('');
  const customerNameDebounceRef = useRef<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [vibrateEnabled, setVibrateEnabled] = useState<boolean>(true);
  const [patokanWarungDraft, setPatokanWarungDraft] = useState<string>(() => {
    try {
      return sanitizePatokanInputLive(
        window.localStorage.getItem(PATOKAN_WARUNG_DRAFT_KEY) || '',
      );
    } catch {
      return '';
    }
  });
  const [patokanAlamatDraft, setPatokanAlamatDraft] = useState<string>(() => {
    try {
      return sanitizePatokanInputLive(
        window.localStorage.getItem(PATOKAN_ALAMAT_DRAFT_KEY) || '',
      );
    } catch {
      return '';
    }
  });

  const [alertPopup, setAlertPopup] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [customerStepBanner, setCustomerStepBanner] = useState<{
    orderId: string;
    stepNumber: number;
    title: string;
    message: string;
    timeLabel: string;
  } | null>(null);
  const pendingCustomerAlertRef = useRef<{
    title: string;
    message: string;
    sound: NotificationSoundKind;
    pattern: number[];
  } | null>(null);

  // Driver & Admin Auth State from Firestore & localStorage
  const DRIVER_ACCOUNT_STORAGE_KEY = 'muba_active_driver_account';
  const getStoredDriverAccount = (): RegisteredDriverAccount | null => {
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(DRIVER_ACCOUNT_STORAGE_KEY)
          : null;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.uid) {
        return parsed as RegisteredDriverAccount;
      }
    } catch {
      // Ignore corrupted localStorage
    }
    return null;
  };

  const [registeredDrivers, setRegisteredDrivers] = useState<
    RegisteredDriverAccount[]
  >([]);
  const [activeDriverAccount, setActiveDriverAccount] =
    useState<RegisteredDriverAccount | null>(() => getStoredDriverAccount());
  const activeDriverAccountRef = useRef<RegisteredDriverAccount | null>(
    activeDriverAccount,
  );
  activeDriverAccountRef.current = activeDriverAccount;
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isTogglingDriverOnline, setIsTogglingDriverOnline] = useState(false);
  const isLoggingOutRef = useRef(false);
  const driverSelfUnsubRef = useRef<(() => void) | null>(null);

  // Auto-persist activeDriverAccount to localStorage on any state update
  useEffect(() => {
    if (isLoggingOutRef.current) return;
    if (activeDriverAccount) {
      try {
        window.localStorage.setItem(
          DRIVER_ACCOUNT_STORAGE_KEY,
          JSON.stringify(activeDriverAccount),
        );
      } catch {}
    }
  }, [activeDriverAccount]);
  const [adminSession, setAdminSession] = useState<AdminAuthSession | null>(
    null,
  );
  const [server2Photos, setServer2Photos] = useState<
    SecondFirestorePhotoRecord[]
  >([]);
  const [driverWelcomeMsg, setDriverWelcomeMsg] = useState<string | null>(null);
  const [driverOrderError, setDriverOrderError] = useState<string | null>(null);
  const [dispatchClockMs, setDispatchClockMs] = useState<number>(() =>
    Date.now(),
  );

  const [publicDriverLocations, setPublicDriverLocations] = useState<
    PublicDriverLocationDoc[]
  >([]);
  const [realDriverCoords, setRealDriverCoords] = useState<LatLng | null>(null);
  const [realGpsAccuracy, setRealGpsAccuracy] = useState<number | null>(null);
  const [realGpsTimestamp, setRealGpsTimestamp] = useState<string>('');
  const [driverGpsError, setDriverGpsError] = useState<string | null>(null);
  const [isFullscreenGpsOpen, setIsFullscreenGpsOpen] = useState(false);

  const [driverWallet, setDriverWallet] = useState<DriverWallet>(
    INITIAL_DRIVER_WALLET,
  );
  const [driverFinanceProfile, setDriverFinanceProfile] =
    useState<DriverFinanceProfile | null>(null);
  const [driverWalletRequests, setDriverWalletRequests] = useState<
    DriverWalletRequest[]
  >([]);
  const [adminFinanceProfiles, setAdminFinanceProfiles] = useState<
    Record<string, DriverFinanceProfile>
  >({});
  const [adminWalletRequests, setAdminWalletRequests] = useState<
    DriverWalletRequest[]
  >([]);
  const [paymentNumbers, setPaymentNumbers] =
    useState<PaymentNumbersSettings | null>(null);
  const [driverTopupProofs, setDriverTopupProofs] = useState<
    DriverTopupProof[]
  >([]);
  const [adminTopupProofs, setAdminTopupProofs] = useState<DriverTopupProof[]>(
    [],
  );
  const [adminActivities, setAdminActivities] = useState<AdminActivityLog[]>(
    [],
  );
  const [selectedPriorityOrderId, setSelectedPriorityOrderId] = useState<
    string | null
  >(null);

  // Cart & Orders from Firestore
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mergedOrders, setMergedOrders] = useState<ActiveOrder[]>([]);
  const [pinnedOrderId, setPinnedOrderId] = useState<string | null>(null);
  const [dismissedOrderIds, setDismissedOrderIds] = useState<
    Record<string, boolean>
  >({});
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);
  const [receiptFallbackOrder, setReceiptFallbackOrder] =
    useState<ActiveOrder | null>(null);
  const creditedOrderIdsRef = useRef<Record<string, boolean>>({});
  const prevOrderStatesRef = useRef<Record<string, OrderStatus> | null>(null);
  const prevDriverAssignedStatesRef = useRef<Record<string, OrderStatus> | null>(
    null,
  );

  // Notifications & Chat from Firestore
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const prevMessageCountRef = useRef(0);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isVideoCallOpen, setIsVideoCallOpen] = useState(false);
  const [activeCallSignal, setActiveCallSignal] =
    useState<OrderCallSignal | null>(null);
  const [autoAnswerCallOnOpen, setAutoAnswerCallOnOpen] = useState(false);
  const lastRungCallSessionRef = useRef<string>('');

  // PWA & Share Config Real-Time Sync from Firestore (appShareConfig/main)
  const [shareConfig, setShareConfig] = useState<AppShareConfig | null>(null);
  const [hasPwaInstallInFirestore, setHasPwaInstallInFirestore] =
    useState(false);
  const [pwaStatusLoaded, setPwaStatusLoaded] = useState(false);
  const recordedStandaloneRef = useRef(false);
  const syncedMainConfigRef = useRef(false);

  // 1. Firebase Auth Observer (auto-creates persistent Customer session if signed out)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        if (isLoggingOutRef.current) {
          return;
        }
        creatingCustomerAuthRef.current = false;
        setCurrentUid(user.uid);
        setAuthReady(true);
        if (
          (user.email && user.email.startsWith('driver_')) ||
          activeDriverAccountRef.current?.uid === user.uid
        ) {
          void ensureDriverDbAuth().then(() =>
            ensureDriverDoc(
              user.uid,
              activeDriverAccountRef.current || undefined,
            ),
          );
        }
        if (!testedConnectionRef.current) {
          testedConnectionRef.current = true;
          void testConnection();
        }
      } else {
        const storedDriver = getStoredDriverAccount();
        if (
          !isLoggingOutRef.current &&
          (activeDriverAccountRef.current ||
            storedDriver ||
            activeRoleRef.current === AppRole.DRIVER)
        ) {
          return;
        }
        setCurrentUid('');
        setAuthReady(false);
        setAdminSession(null);
        setServer2Photos([]);
        setRegisteredDrivers([]);
        setNotifications([]);
        if (
          !isLoggingOutRef.current &&
          activeRoleRef.current !== AppRole.DRIVER &&
          !creatingCustomerAuthRef.current
        ) {
          creatingCustomerAuthRef.current = true;
          void pastikanAnonymous()
            .then((uid) => {
              if (!uid) {
                creatingCustomerAuthRef.current = false;
              }
            })
            .catch((err) => {
              creatingCustomerAuthRef.current = false;
              console.warn('Inisialisasi sesi Anonymous Customer tertunda:', err);
            });
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Re-establish Customer session if user switches from logged-out Driver Gate to Customer/Warung
  // or when browser network returns after a transient offline state
  useEffect(() => {
    const tryInitCustomer = () => {
      if (
        activeRoleRef.current !== AppRole.DRIVER &&
        !auth.currentUser &&
        !isLoggingOutRef.current &&
        !creatingCustomerAuthRef.current
      ) {
        creatingCustomerAuthRef.current = true;
        void pastikanAnonymous()
          .then((uid) => {
            if (!uid) {
              creatingCustomerAuthRef.current = false;
            }
          })
          .catch((err) => {
            creatingCustomerAuthRef.current = false;
            console.warn('Inisialisasi sesi Anonymous Customer tertunda:', err);
          });
      }
    };

    if (
      activeRole !== AppRole.DRIVER &&
      !authReady &&
      !auth.currentUser &&
      !isLoggingOut &&
      !isLoggingOutRef.current &&
      !creatingCustomerAuthRef.current
    ) {
      tryInitCustomer();
    }

    window.addEventListener('online', tryInitCustomer);
    return () => {
      window.removeEventListener('online', tryInitCustomer);
    };
  }, [activeRole, authReady, isLoggingOut]);

  // 2. User Profile, Prefs & Saved Addresses Subscriptions (users = customers)
  useEffect(() => {
    if (!authReady || !currentUid) return;

    const unsubUser = onSnapshot(
      doc(db, 'users', currentUid),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const remoteName = String(data.customerName || data.nama || '');
        const remotePhone = String(data.noHp || '');
        const remoteEmail = String(data.email || '');
        if (remoteName && remoteName !== lastSavedCustomerNameRef.current) {
          lastSavedCustomerNameRef.current = remoteName;
          setCustomerName(remoteName);
        }
        if (remotePhone) {
          setCustomerPhone((prev) => (prev ? prev : remotePhone));
        }
        if (remoteEmail) {
          setCustomerEmail((prev) => (prev ? prev : remoteEmail));
        }
        if (typeof data.soundEnabled === 'boolean') {
          setSoundEnabled(data.soundEnabled);
        }
        if (typeof data.vibrateEnabled === 'boolean') {
          setVibrateEnabled(data.vibrateEnabled);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${currentUid}`);
      },
    );

    const unsubAddresses = onSnapshot(
      query(collection(db, 'users', currentUid, 'savedAddresses'), limit(50)),
      (snap) => {
        const docs: SavedAddressDoc[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            kind: (data.kind as SavedAddressDoc['kind']) || 'dropoff',
            point: {
              id: d.id,
              name: String(data.name || ''),
              address: String(data.address || ''),
              coords: {
                lat: Number(data.lat || DEFAULT_DROPOFF_LOCATION.coords.lat),
                lng: Number(data.lng || DEFAULT_DROPOFF_LOCATION.coords.lng),
              },
              landmark: data.landmark ? String(data.landmark) : undefined,
            },
          };
        });
        setSavedAddressDocs(docs);
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${currentUid}/savedAddresses`,
        );
      },
    );

    return () => {
      unsubUser();
      unsubAddresses();
    };
  }, [authReady, currentUid]);

  // 3. Driver Self-Doc & Admin Self-Doc Subscriptions (auto-restores Driver / Admin login across reloads)
  useEffect(() => {
    if (isLoggingOut || isLoggingOutRef.current) {
      driverSelfUnsubRef.current?.();
      driverSelfUnsubRef.current = null;
      return;
    }

    const isDriverAuthSession = Boolean(
      auth.currentUser?.email && auth.currentUser.email.startsWith('driver_'),
    );
    const targetDriverUid =
      activeDriverAccount?.uid ||
      (isDriverAuthSession ? auth.currentUser?.uid || currentUid : '');

    let unsubDriverSelf = () => {};
    let driverSelfCancelled = false;
    if (targetDriverUid) {
      void ensureDriverDbAuth().then(() => {
        if (driverSelfCancelled || isLoggingOutRef.current) return;
        const innerUnsub = onSnapshot(
          driverDocRef(targetDriverUid),
          (snap) => {
            if (isLoggingOutRef.current) {
              return;
            }
            if (!snap.exists()) {
              // Abaikan jika snapshot kosong sesaat. Jangan tendang, jangan reset akun.
              return;
            }
            const acc = docToDriverAccount(snap.id, snap.data());
            setActiveDriverAccount((prev) => {
              if (isLoggingOutRef.current) return null;
              const merged = prev ? { ...prev, ...acc } : acc;
              try {
                window.localStorage.setItem(
                  DRIVER_ACCOUNT_STORAGE_KEY,
                  JSON.stringify(merged),
                );
              } catch {}
              return merged;
            });
            setDriverWallet({
              balance: acc.walletBalance ?? 0,
              todayEarnings: acc.todayEarnings ?? 0,
              weekEarnings: acc.weekEarnings ?? 0,
              totalDelivered: acc.totalDelivered ?? 0,
              lastWithdrawal:
                acc.lastWithdrawalAmount && acc.lastWithdrawalBank
                  ? {
                      amount: acc.lastWithdrawalAmount,
                      bankName: acc.lastWithdrawalBank,
                      accountNumber: acc.lastWithdrawalAccount || '',
                      timestamp: acc.lastWithdrawalAt || '',
                    }
                  : undefined,
            });
          },
          (err) => {
            // Fetch Firestore drivers/{uid} HANYA di background untuk update saldo/status.
            // Kalau gagal / lambat, ABAIKAN. Jangan tendang, jangan loading, jangan reset akun.
            console.warn('Background driver sync warning (ignored):', err);
          },
        );
        unsubDriverSelf = innerUnsub;
        driverSelfUnsubRef.current = innerUnsub;
      });
    } else {
      driverSelfUnsubRef.current = null;
    }

    let unsubAdminSelf = () => {};
    if (currentUid) {
      let hasAdmin1Doc = false;
      let hasAdmin2Doc = false;
      let admin1Email = '';
      let admin2Email = '';
      const syncUnifiedAdmin = () => {
        if (isLoggingOutRef.current || isAdminLoginVerifying()) return;
        if (hasAdmin1Doc || hasAdmin2Doc) {
          setAdminSession({
            uid: currentUid,
            email: admin1Email || admin2Email || auth.currentUser?.email || '',
            rememberMe: true,
            loggedInAt: new Date().toISOString(),
          });
        } else {
          setAdminSession(null);
        }
      };

      const unsub1 = onSnapshot(
        doc(db, 'admins', currentUid),
        (snap) => {
          if (isLoggingOutRef.current) return;
          if (isAdminLoginVerifying() || snap.metadata.hasPendingWrites) {
            return;
          }
          if (snap.exists()) {
            hasAdmin1Doc = true;
            admin1Email = String(snap.data().email || '');
          } else {
            hasAdmin1Doc = false;
            admin1Email = '';
          }
          syncUnifiedAdmin();
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `admins/${currentUid}`);
        },
      );

      const unsub2 = onSnapshot(
        doc(db, 'admins_server2', currentUid),
        (snap) => {
          if (isLoggingOutRef.current) return;
          if (isAdminLoginVerifying() || snap.metadata.hasPendingWrites) {
            return;
          }
          if (snap.exists()) {
            hasAdmin2Doc = true;
            admin2Email = String(snap.data().email || '');
          } else {
            hasAdmin2Doc = false;
            admin2Email = '';
          }
          syncUnifiedAdmin();
        },
        (err) => {
          handleFirestoreError(
            err,
            OperationType.GET,
            `admins_server2/${currentUid}`,
          );
        },
      );

      unsubAdminSelf = () => {
        unsub1();
        unsub2();
      };
    }

    return () => {
      driverSelfCancelled = true;
      unsubDriverSelf();
      if (driverSelfUnsubRef.current === unsubDriverSelf) {
        driverSelfUnsubRef.current = null;
      }
      unsubAdminSelf();
    };
  }, [authReady, currentUid, activeDriverAccount?.uid, isLoggingOut]);

  // 4. Unified Admin Real-Time Subscriptions (Server 1 + Server 2)
  useEffect(() => {
    const isAdminActive = Boolean(
      authReady && currentUid && adminSession && adminSession.uid === currentUid,
    );

    if (!isAdminActive) {
      setRegisteredDrivers([]);
      setAdminFinanceProfiles({});
      setAdminWalletRequests([]);
      setAdminTopupProofs([]);
      setAdminActivities([]);
      setServer2Photos([]);
      return;
    }

    let cancelled = false;
    let unsubAllDrivers: (() => void) | null = null;
    let unsubAllTopupProofs: (() => void) | null = null;
    let unsubAllFinance: (() => void) | null = null;
    let unsubAllWalletReqs: (() => void) | null = null;
    let unsubAdminActivities: (() => void) | null = null;
    let unsubServer2Photos: (() => void) | null = null;

    void ensureDriverDbAuth().then(() => {
      if (cancelled) return;
      unsubAllDrivers = onSnapshot(
        query(driverCollectionRef(), orderBy('createdAt', 'desc'), limit(500)),
        (snap) => {
          const list = snap.docs.map((d) => docToDriverAccount(d.id, d.data()));
          setRegisteredDrivers(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'drivers');
        },
      );

      unsubAllTopupProofs = onSnapshot(
        query(
          driverProofsRef(),
          orderBy('createdAt', 'desc'),
          limit(100),
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => docToDriverTopupProof(d.id, d.data()))
            .sort((a, b) => b.createdAtMs - a.createdAtMs);
          setAdminTopupProofs(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'driver_topup_proofs');
        },
      );

      unsubServer2Photos = onSnapshot(
        query(driverAllPhotosRef(), limit(500)),
        (snap) => {
          const list = snap.docs
            .map((d) => docToSecondFirestorePhoto(d.id, d.data()))
            .sort((a, b) => b.createdAtMs - a.createdAtMs);
          setServer2Photos(list);
        },
        (err) => {
          console.warn(
            'Gagal memuat koleksi photos dari Server 2 (ojek-online-sekayu):',
            err,
          );
        },
      );
    });

    unsubAllFinance = onSnapshot(
      query(collection(db, 'driverFinanceProfiles'), limit(100)),
      (snap) => {
        const map: Record<string, DriverFinanceProfile> = {};
        for (const d of snap.docs) {
          map[d.id] = docToDriverFinanceProfile(d.id, d.data());
        }
        setAdminFinanceProfiles(map);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'driverFinanceProfiles');
      },
    );

    unsubAllWalletReqs = onSnapshot(
      query(collection(db, 'driverWalletRequests'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => docToDriverWalletRequest(d.id, d.data()))
          .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        setAdminWalletRequests(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'driverWalletRequests');
      },
    );

    unsubAdminActivities = onSnapshot(
      query(collection(db, 'admin_activities'), limit(80)),
      (snap) => {
        const list = snap.docs
          .map((d) => docToAdminActivityLog(d.id, d.data()))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminActivities(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'admin_activities');
      },
    );

    return () => {
      cancelled = true;
      unsubAllDrivers?.();
      unsubAllTopupProofs?.();
      unsubAllFinance?.();
      unsubAllWalletReqs?.();
      unsubAdminActivities?.();
      unsubServer2Photos?.();
    };
  }, [authReady, currentUid, adminSession]);

  // 4b. Active Driver Finance Profile, Wallet Requests & Top Up Proofs Subscription
  useEffect(() => {
    if (
      !authReady ||
      !currentUid ||
      !activeDriverAccount ||
      activeDriverAccount.uid !== currentUid
    ) {
      setDriverFinanceProfile(null);
      setDriverWalletRequests([]);
      setDriverTopupProofs([]);
      return;
    }

    const unsubFinance = onSnapshot(
      doc(db, 'driverFinanceProfiles', currentUid),
      (snap) => {
        if (!snap.exists()) {
          setDriverFinanceProfile(null);
          return;
        }
        setDriverFinanceProfile(
          docToDriverFinanceProfile(snap.id, snap.data()),
        );
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.GET,
          `driverFinanceProfiles/${currentUid}`,
        );
      },
    );

    const unsubMyWalletReqs = onSnapshot(
      query(
        collection(db, 'driverWalletRequests'),
        where('driverUid', '==', currentUid),
        limit(50),
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => docToDriverWalletRequest(d.id, d.data()))
          .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        setDriverWalletRequests(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'driverWalletRequests');
      },
    );

    let cancelled = false;
    let unsubMyTopupProofs: (() => void) | null = null;
    void ensureDriverDbAuth().then(() => {
      if (cancelled) return;
      unsubMyTopupProofs = onSnapshot(
        query(
          driverProofsRef(),
          where('driverUid', '==', currentUid),
          limit(30),
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => docToDriverTopupProof(d.id, d.data()))
            .sort((a, b) => b.createdAtMs - a.createdAtMs);
          setDriverTopupProofs(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'driver_topup_proofs');
        },
      );
    });

    return () => {
      cancelled = true;
      unsubFinance();
      unsubMyWalletReqs();
      unsubMyTopupProofs?.();
    };
  }, [authReady, currentUid, activeDriverAccount?.uid]);

  // 4c. Admin Payment Numbers Settings & Auto-Lock Package Expiration Timer
  useEffect(() => {
    if (!authReady || !currentUid) {
      setPaymentNumbers(null);
      return;
    }
    const unsubPayNums = onSnapshot(
      doc(db, 'admin_payments', 'admin_server1'),
      (snap) => {
        if (!snap.exists()) {
          setPaymentNumbers(null);
          return;
        }
        setPaymentNumbers(docToPaymentNumbersSettings(snap.id, snap.data()));
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.GET,
          'admin_payments/admin_server1',
        );
      },
    );
    return () => unsubPayNums();
  }, [authReady, currentUid]);

  useEffect(() => {
    if (
      !authReady ||
      !currentUid ||
      !activeDriverAccount ||
      activeDriverAccount.uid !== currentUid
    ) {
      return;
    }
    if (!activeDriverAccount.goOnlineUnlocked) return;
    const expMs = Number(activeDriverAccount.packageExpiredAtMs || 0);
    if (expMs <= 0) return;

    const remainingMs = expMs - Date.now();
    if (remainingMs <= 0) {
      void enforceDriverPackageExpirationInFirestore(currentUid);
      return;
    }

    const delayMs = Math.min(remainingMs + 500, 24 * 60 * 60 * 1000);
    const timer = window.setTimeout(() => {
      if (Date.now() >= expMs) {
        void enforceDriverPackageExpirationInFirestore(currentUid);
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    authReady,
    currentUid,
    activeDriverAccount?.uid,
    activeDriverAccount?.goOnlineUnlocked,
    activeDriverAccount?.packageExpiredAtMs,
  ]);

  // 5. Online Drivers (from `drivers`), 2 Official Merchants (`merchants`), and Menus Subscriptions
  useEffect(() => {
    if (!authReady || !currentUid) return;

    let driversCancelled = false;
    let unsubOnlineDrivers: (() => void) | null = null;
    void ensureDriverDbAuth().then(() => {
      if (driversCancelled) return;
      unsubOnlineDrivers = onSnapshot(
        query(driverCollectionRef(), where('isOnline', '==', true), limit(50)),
        (snap) => {
          const locs: PublicDriverLocationDoc[] = snap.docs.map((d) => {
            const data = d.data();
            const updLabel =
              data.updatedAt &&
              typeof (data.updatedAt as {toDate?: () => Date}).toDate === 'function'
                ? (data.updatedAt as {toDate: () => Date})
                    .toDate()
                    .toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })
                : '';
            return {
              uid: d.id,
              fullName: String(data.fullName || 'Driver MUBA DELIVERY FOOD'),
              vehicleName: String(data.vehicleName || 'Motor MUBA DELIVERY FOOD'),
              vehicleColor: String(data.vehicleColor || ''),
              plateNumber: String(data.plateNumber || '-'),
              selfiePhotoUrl: String(data.selfiePhotoUrl || ''),
              motorPhotoUrl: String(data.motorPhotoUrl || ''),
              phone: String(data.phone || ''),
              birthPlace: String(data.birthPlace || ''),
              birthDate: String(data.birthDate || ''),
              email: String(data.email || ''),
              rating: Number(data.rating || 4.9),
              isOnline: data.isOnline === true,
              isAvailable: data.isAvailable !== false,
              lat: Number(data.lat || 0),
              lng: Number(data.lng || 0),
              accuracy: Number(data.accuracy || 0),
              updatedAtLabel: updLabel,
            };
          });
          setPublicDriverLocations(locs);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'drivers');
        },
      );
    });

    const unsubMerchants = onSnapshot(
      query(collection(db, 'merchants'), limit(10)),
      (snap) => {
        const remoteMap = new Map<string, WarungInfo>();
        for (const baseW of VERIFIED_WARUNGS) {
          remoteMap.set(baseW.id, baseW);
        }
        for (const d of snap.docs) {
          const m = docToWarung(d.id, d.data());
          if (
            d.id === MERCHANT_AMOEBA_DOC_ID ||
            m.id === VERIFIED_WARUNGS[0].id
          ) {
            remoteMap.set(VERIFIED_WARUNGS[0].id, {
              ...VERIFIED_WARUNGS[0],
              isOpen: m.isOpen,
              rating: m.rating || VERIFIED_WARUNGS[0].rating,
              reviewCount: m.reviewCount || VERIFIED_WARUNGS[0].reviewCount,
              ownerUid: m.ownerUid,
              name: AMOEBA_OFFICIAL_INFO.name,
              address: AMOEBA_OFFICIAL_INFO.address,
              coords: AMOEBA_OFFICIAL_INFO.coords,
            });
          } else if (
            d.id === MERCHANT_INFINITY_DOC_ID ||
            m.id === VERIFIED_WARUNGS[1].id
          ) {
            remoteMap.set(VERIFIED_WARUNGS[1].id, {
              ...VERIFIED_WARUNGS[1],
              isOpen: m.isOpen,
              rating: m.rating || VERIFIED_WARUNGS[1].rating,
              reviewCount: m.reviewCount || VERIFIED_WARUNGS[1].reviewCount,
              ownerUid: m.ownerUid,
              name: INFINITY_OFFICIAL_INFO.name,
              address: `${INFINITY_OFFICIAL_INFO.address} (Patokan: ${INFINITY_OFFICIAL_INFO.landmark})`,
              coords: INFINITY_OFFICIAL_INFO.coords,
            });
          }
        }
        const list = Array.from(remoteMap.values());
        setWarungs(list);
        if (list.length > 0 && !hasCustomPickupRef.current) {
          setPickupLocation({
            name: list[0].name,
            address: list[0].address,
            coords: list[0].coords,
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'merchants');
      },
    );

    let merchantAmoebaList: FoodItem[] = [];
    let merchantInfinityList: FoodItem[] = [];
    let legacyList: FoodItem[] = [];

    const rebuildCombinedMenus = () => {
      const mergedMap = new Map<string, FoodItem>();
      // Seed baseline 140 Amoeba + 13 Infinity official items = 153 menu resmi
      for (const baseItem of VERIFIED_ALL_MENU_ITEMS) {
        mergedMap.set(baseItem.id, baseItem);
      }
      for (const item of legacyList) {
        if (!mergedMap.has(item.id)) {
          mergedMap.set(item.id, item);
        } else {
          const cur = mergedMap.get(item.id)!;
          mergedMap.set(item.id, {...cur, stock: item.stock});
        }
      }
      for (const item of merchantAmoebaList) {
        mergedMap.set(item.id, item);
      }
      for (const item of merchantInfinityList) {
        mergedMap.set(item.id, item);
      }
      const combined = Array.from(mergedMap.values()).sort(
        (a, b) => (a.orderIndex ?? 9999) - (b.orderIndex ?? 9999),
      );
      setMenuItems(combined);
    };

    const unsubMerchantAmoebaMenus = onSnapshot(
      query(
        collection(db, 'merchants', MERCHANT_AMOEBA_DOC_ID, 'menus'),
        limit(250),
      ),
      (snap) => {
        merchantAmoebaList = snap.docs.map((d) => docToFoodItem(d.id, d.data()));
        rebuildCombinedMenus();
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `merchants/${MERCHANT_AMOEBA_DOC_ID}/menus`,
        );
      },
    );

    const unsubMerchantInfinityMenus = onSnapshot(
      query(
        collection(db, 'merchants', MERCHANT_INFINITY_DOC_ID, 'menus'),
        limit(50),
      ),
      (snap) => {
        merchantInfinityList = snap.docs.map((d) => docToFoodItem(d.id, d.data()));
        rebuildCombinedMenus();
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `merchants/${MERCHANT_INFINITY_DOC_ID}/menus`,
        );
      },
    );

    const unsubMenus = onSnapshot(
      query(collection(db, 'menus'), limit(250)),
      (snap) => {
        legacyList = snap.docs.map((d) => docToFoodItem(d.id, d.data()));
        rebuildCombinedMenus();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'menus');
      },
    );

    return () => {
      driversCancelled = true;
      unsubOnlineDrivers?.();
      unsubMerchants();
      unsubMerchantAmoebaMenus();
      unsubMerchantInfinityMenus();
      unsubMenus();
    };
  }, [authReady, currentUid]);

  const triggerLoudAlert = useCallback(
    (
      title: string,
      message: string,
      sound: NotificationSoundKind,
      pattern: number[] = [250, 120, 250],
    ) => {
      playNotificationSound(sound, soundEnabled);
      vibrate(pattern, vibrateEnabled);
      showSystemBrowserNotification(title, message);
      setAlertPopup({title, message});
    },
    [soundEnabled, vibrateEnabled],
  );

  // 6. Real-Time Orders Subscription (Customer, Driver, and Admin scopes)
  useEffect(() => {
    if (!authReady || !currentUid) return;

    const bucketMaps = new Map<
      string,
      Map<string, {order: ActiveOrder; sortMs: number}>
    >();

    const recomputeMergedOrders = () => {
      const combined = new Map<string, {order: ActiveOrder; sortMs: number}>();
      for (const bucket of bucketMaps.values()) {
        for (const [id, entry] of bucket.entries()) {
          const prev = combined.get(id);
          if (!prev || entry.sortMs >= prev.sortMs) {
            combined.set(id, entry);
          }
        }
      }
      const sorted = Array.from(combined.values())
        .sort((a, b) => b.sortMs - a.sortMs)
        .map((entry) => entry.order);

      // Detect status transitions for customer real-time audio alerts
      if (prevOrderStatesRef.current === null) {
        const initialDict: Record<string, OrderStatus> = {};
        for (const ord of sorted) {
          initialDict[ord.id] = ord.status;
        }
        prevOrderStatesRef.current = initialDict;
      } else {
        const prevDict = prevOrderStatesRef.current;
        const nextDict: Record<string, OrderStatus> = {};
        for (const ord of sorted) {
          nextDict[ord.id] = ord.status;
          const oldStatus = prevDict[ord.id];
          if (
            oldStatus &&
            oldStatus !== ord.status &&
            ord.status !== OrderStatus.MENUNGGU_DRIVER &&
            ord.status !== OrderStatus.DITOLAK
          ) {
            recordOrderStepTime(ord.id, ord.status, ord.updatedAtLabel);
          }

          if (
            oldStatus &&
            oldStatus !== ord.status &&
            ord.customerUid === currentUid &&
            activeRole === AppRole.CUSTOMER
          ) {
            const stepNum = getDeliveryStepNumber(ord.status);
            const stepMeta = getDeliveryStepMeta(ord.status);
            if (stepNum >= 1 && stepNum <= 9 && stepMeta) {
              setCustomerStepBanner({
                orderId: ord.id,
                stepNumber: stepNum,
                title: stepMeta.customerNotifTitle,
                message: stepMeta.customerNotifMessage,
                timeLabel:
                  ord.updatedAtLabel ||
                  new Date().toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
              });
              if (stepNum >= 2 && stepNum <= 7) {
                playNotificationSound('customer_driver_accepted', soundEnabled);
                vibrate([160, 80, 160], vibrateEnabled);
              }
            } else if (
              ord.status === OrderStatus.SELESAI ||
              ord.status === OrderStatus.DITOLAK
            ) {
              setCustomerStepBanner((prev) =>
                prev?.orderId === ord.id ? null : prev,
              );
            }
          }

          if (
            oldStatus === OrderStatus.MENUNGGU_DRIVER &&
            ord.status === OrderStatus.DIPESAN &&
            ord.customerUid === currentUid &&
            activeRole === AppRole.CUSTOMER
          ) {
            triggerLoudAlert(
              'Order Diterima Driver!',
              `${ord.driverFullName || ord.driverName} (${ord.driverPlate}${ord.driverPhone ? ` · HP ${ord.driverPhone}` : ''}) siap menjemput pesanan Anda.`,
              'customer_driver_accepted',
              [260, 110, 260],
            );
          } else if (
            oldStatus &&
            oldStatus !== OrderStatus.SAMPAI &&
            ord.status === OrderStatus.SAMPAI &&
            ord.customerUid === currentUid &&
            activeRole === AppRole.CUSTOMER
          ) {
            triggerLoudAlert(
              'Makanan Kamu Sudah Sampai!',
              'Driver sudah tiba di lokasi Anda. Silakan lakukan pembayaran agar Driver mengonfirmasi PEMBAYARAN BERHASIL.',
              'customer_order_completed',
              [260, 110, 260],
            );
          } else if (
            oldStatus &&
            oldStatus !== OrderStatus.PEMBAYARAN_BERHASIL &&
            ord.status === OrderStatus.PEMBAYARAN_BERHASIL &&
            ord.customerUid === currentUid &&
            activeRole === AppRole.CUSTOMER
          ) {
            const totalText = new Intl.NumberFormat('id-ID', {
              style: 'currency',
              currency: 'IDR',
              maximumFractionDigits: 0,
            }).format(ord.totalEstimate);
            triggerLoudAlert(
              'Transaksi Pembayaran Berhasil!',
              `Pembayaran pesanan ${ord.id} sebesar ${totalText} (${ord.metodeBayar || ord.paymentMethod || 'COD'}) telah berhasil dikonfirmasi. Tekan tombol SELESAI di halaman Anda!`,
              'payment_confirmed',
              [350, 120, 350, 120, 450],
            );
          } else if (
            oldStatus &&
            oldStatus !== OrderStatus.SELESAI &&
            ord.status === OrderStatus.SELESAI &&
            ord.customerUid === currentUid &&
            activeRole === AppRole.CUSTOMER
          ) {
            triggerLoudAlert(
              'Pesanan MUBA DELIVERY FOOD Selesai!',
              'Terima kasih telah menggunakan MUBA DELIVERY FOOD. Selamat menikmati pesanan Anda!',
              'customer_order_completed',
              [260, 110, 260, 110, 420],
            );
          }
        }
        prevOrderStatesRef.current = nextDict;
      }

      setMergedOrders(sorted);
    };

    const subscribeOrderQuery = (
      key: string,
      q: ReturnType<typeof query>,
      fallbackQuery?: ReturnType<typeof query>,
    ): (() => void) => {
      let disposed = false;
      let activeUnsub: (() => void) | null = null;
      let usedFallback = false;

      const attach = (targetQuery: ReturnType<typeof query>) => {
        if (disposed) return;
        activeUnsub = onSnapshot(
          targetQuery,
          (snap) => {
            const map = new Map<string, {order: ActiveOrder; sortMs: number}>();
            for (const d of snap.docs) {
              const raw = d.data() as Record<string, unknown>;
              map.set(d.id, {
                order: docToActiveOrder(d.id, raw),
                sortMs:
                  toMillis(raw.createdAt) ||
                  Number(raw.createdAtMs || 0) ||
                  Date.now(),
              });
            }
            bucketMaps.set(key, map);
            recomputeMergedOrders();
          },
          (err) => {
            const code = (err as {code?: string} | null)?.code;
            if (
              fallbackQuery &&
              !usedFallback &&
              code === 'failed-precondition'
            ) {
              usedFallback = true;
              console.warn(
                `[ORDERS_${key.toUpperCase()}_INDEX_FALLBACK] Composite index unavailable, using fallback query.`,
                err,
              );
              activeUnsub?.();
              attach(fallbackQuery);
              return;
            }
            handleFirestoreError(err, OperationType.LIST, 'orders');
          },
        );
      };

      attach(q);
      return () => {
        disposed = true;
        activeUnsub?.();
      };
    };

    const driverAccountUid = activeDriverAccount?.uid || '';
    const driverAccountIsOnline = activeDriverAccount?.isOnline === true;
    const adminSessionUid = adminSession?.uid || '';

    const unsubs: (() => void)[] = [];
    unsubs.push(
      subscribeOrderQuery(
        'customer',
        query(
          collection(db, 'orders'),
          where('customerUid', '==', currentUid),
          limit(30),
        ),
      ),
    );

    if (
      activeRole === AppRole.WARUNG ||
      (driverAccountUid === currentUid && driverAccountIsOnline)
    ) {
      unsubs.push(
        subscribeOrderQuery(
          'waitingOrders',
          query(
            collection(db, 'orders'),
            where('status', '==', OrderStatus.MENUNGGU_DRIVER),
            orderBy('createdAt', 'desc'),
            limit(30),
          ),
          query(
            collection(db, 'orders'),
            where('status', '==', OrderStatus.MENUNGGU_DRIVER),
            limit(100),
          ),
        ),
      );
    }

    if (driverAccountUid === currentUid) {
      unsubs.push(
        subscribeOrderQuery(
          'driverAssigned',
          query(
            collection(db, 'orders'),
            where('driverUid', '==', currentUid),
            limit(30),
          ),
        ),
      );
    }

    if (adminSessionUid === currentUid) {
      unsubs.push(
        subscribeOrderQuery('admin', query(collection(db, 'orders'), limit(40))),
      );
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [
    authReady,
    currentUid,
    activeDriverAccount?.uid,
    activeDriverAccount?.isOnline,
    adminSession?.uid,
    activeRole,
    soundEnabled,
    vibrateEnabled,
    triggerLoudAlert,
  ]);

  // 7. Notifications Subscription for Current User
  useEffect(() => {
    if (!authReady || !currentUid) return;

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientUid', '==', currentUid),
        limit(30),
      ),
      (snap) => {
        const items = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              sortMs: toMillis(raw.createdAt),
              notif: {
                id: d.id,
                recipientUid: String(raw.recipientUid || ''),
                title: String(raw.title || ''),
                message: String(raw.message || ''),
                timestamp: String(raw.timestampLabel || ''),
                read: Boolean(raw.read),
                category:
                  (raw.category as AppNotification['category']) || 'order',
              } satisfies AppNotification,
            };
          })
          .sort((a, b) => b.sortMs - a.sortMs)
          .map((x) => x.notif);
        setNotifications(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'notifications');
      },
    );

    return () => unsubNotifs();
  }, [authReady, currentUid]);

  // 7b. Real-Time PWA Share Config & User Install Status Subscription
  useEffect(() => {
    if (!authReady || !currentUid) {
      setShareConfig(null);
      setHasPwaInstallInFirestore(false);
      setPwaStatusLoaded(false);
      return;
    }

    const unsubShareMain = onSnapshot(
      doc(db, 'appShareConfig', 'main'),
      (snap) => {
        if (!snap.exists()) {
          setShareConfig(null);
          if (!snap.metadata.hasPendingWrites && !syncedMainConfigRef.current) {
            syncedMainConfigRef.current = true;
            void ensureLockedCanonicalAppShareDocInFirestore(null);
          }
          return;
        }
        const data = snap.data() as Record<string, unknown>;
        if (
          !snap.metadata.hasPendingWrites &&
          !syncedMainConfigRef.current &&
          (data.canonicalUrl !== FINAL_CANONICAL_APP_URL ||
            data.publicShareUrl !== FINAL_CANONICAL_APP_URL ||
            data.socialShareUrl !== FINAL_CANONICAL_APP_URL)
        ) {
          syncedMainConfigRef.current = true;
          void ensureLockedCanonicalAppShareDocInFirestore(data);
        }
        setShareConfig({
          id: snap.id,
          canonicalUrl: String(data.canonicalUrl || FINAL_CANONICAL_APP_URL),
          publicShareUrl: String(
            data.publicShareUrl ||
              data.canonicalUrl ||
              FINAL_CANONICAL_APP_URL,
          ),
          socialShareUrl: String(
            data.socialShareUrl ||
              data.canonicalUrl ||
              FINAL_CANONICAL_APP_URL,
          ),
          publicLinkLabel: String(
            data.publicLinkLabel || 'Bagikan Link Public MUBA DELIVERY FOOD',
          ),
          socialLinkLabel: String(
            data.socialLinkLabel || 'Bagikan ke Sosial Media MUBA DELIVERY FOOD',
          ),
          promoTemplate: String(
            data.promoTemplate || DEFAULT_APP_PROMO_TEMPLATE,
          ),
          publicShareCount: Number(data.publicShareCount || 0),
          socialShareCount: Number(data.socialShareCount || 0),
          pwaInstallCount: Number(data.pwaInstallCount || 0),
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'appShareConfig/main');
      },
    );

    const unsubOwnShareEvents = onSnapshot(
      query(
        collection(db, 'appShareConfig', 'main', 'events'),
        where('uid', '==', currentUid),
        limit(15),
      ),
      (snap) => {
        const hasInstall = snap.docs.some(
          (d) => d.data().eventType === 'pwa_install',
        );
        setHasPwaInstallInFirestore(hasInstall);
        setPwaStatusLoaded(true);
      },
      (err) => {
        setPwaStatusLoaded(true);
        handleFirestoreError(
          err,
          OperationType.LIST,
          'appShareConfig/main/events',
        );
      },
    );

    return () => {
      unsubShareMain();
      unsubOwnShareEvents();
    };
  }, [authReady, currentUid]);

  // Tick setiap 2 detik saat Driver ONLINE & ada order MENUNGGU_DRIVER agar jendela 60 detik PRIORITAS & 5 menit >10 KM terbuka otomatis
  useEffect(() => {
    const hasWaiting = mergedOrders.some(
      (o) => o.status === OrderStatus.MENUNGGU_DRIVER && !o.driverUid,
    );
    if (
      activeRole !== AppRole.DRIVER ||
      !activeDriverAccount?.isOnline ||
      !hasWaiting
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setDispatchClockMs(Date.now());
    }, 2000);
    return () => window.clearInterval(timer);
  }, [activeRole, activeDriverAccount?.isOnline, mergedOrders]);

  // Derived Orders, 50 KM Priority Dispatch & Multi-Order (Prioritas max 30, Non-Prioritas max 3)
  const driverDispatchSelection = useMemo(() => {
    const isDriverView =
      activeRole === AppRole.DRIVER &&
      !adminSession &&
      Boolean(activeDriverAccount);
    if (!isDriverView || !activeDriverAccount) {
      return {
        order: null as ActiveOrder | null,
        dispatchInfo: null as OrderDispatchInfo | null,
        pendingPriorityNotice: null as string | null,
        waitingOrders: [] as ActiveOrder[],
        ongoingOrders: [] as ActiveOrder[],
      };
    }

    const unlockedNow = isDriverPackageUnlocked(
      activeDriverAccount,
      dispatchClockMs,
    );
    const isPriorityActive = isPriorityDriverActive(
      activeDriverAccount,
      dispatchClockMs,
    );

    // 1. Order aktif yang sudah diambil driver ini (tetap tampil walau driver toggled OFF)
    const ongoingOrders = mergedOrders
      .filter(
        (o) =>
          !dismissedOrderIds[o.id] &&
          o.driverUid === currentUid &&
          o.status !== OrderStatus.SELESAI &&
          o.status !== OrderStatus.DITOLAK &&
          !o.masukRiwayatDriver,
      )
      .slice(0, isPriorityActive ? 30 : 3);

    const driverCoordsNow =
      realDriverCoords &&
      realDriverCoords.lat !== 0 &&
      realDriverCoords.lng !== 0
        ? realDriverCoords
        : {
            lat: Number(activeDriverAccount.lat || 0),
            lng: Number(activeDriverAccount.lng || 0),
          };
    const onlineCandidates = publicDriverLocations.map((d) => ({
      uid: d.uid,
      lat: d.lat,
      lng: d.lng,
      isOnline: d.isOnline,
      isAvailable: d.isAvailable,
    }));

    const canScanWaiting =
      activeDriverAccount.isOnline === true &&
      unlockedNow &&
      (isPriorityActive
        ? ongoingOrders.length < 30
        : ongoingOrders.length < 3 &&
          activeDriverAccount.isAvailable !== false);

    const eligibleWaiting: {order: ActiveOrder; info: OrderDispatchInfo}[] = [];
    let pendingNotice: string | null = null;

    if (canScanWaiting) {
      const rawWaitingOrders = mergedOrders.filter((o) => {
        if (dismissedOrderIds[o.id]) return false;
        if (o.status !== OrderStatus.MENUNGGU_DRIVER) return false;
        if (o.driverUid && o.driverUid !== '') return false;
        return true;
      });

      for (const candidate of rawWaitingOrders) {
        const createdMs = candidate.createdAtMs || Date.now();
        const priorityExpiresMs =
          candidate.priorityExpiresAtMs && candidate.priorityExpiresAtMs > 0
            ? candidate.priorityExpiresAtMs
            : createdMs + 60_000;
        const priorityRemainMs = Math.max(0, priorityExpiresMs - dispatchClockMs);

        // Jika order ditandai priorityOnly, tahan untuk non-prioritas selama 60 detik saja lalu lepas ke semua driver
        if (
          candidate.priorityOnly &&
          !isPriorityActive &&
          priorityRemainMs > 0
        ) {
          if (!pendingNotice) {
            const waitSec = Math.ceil(priorityRemainMs / 1000);
            pendingNotice = `Menunggu order PRIORITAS dilepas (${candidate.pickupLocation.name} · ${candidate.id}) — terbuka otomatis untuk semua driver dalam ${waitSec} detik.`;
          }
          continue;
        }

        const info = evaluateOrderDispatchForDriver({
          driverUid: currentUid,
          driverCoords: driverCoordsNow,
          restoCoords: candidate.pickupLocation.coords,
          dropoffCoords: candidate.dropoffLocation.coords,
          orderDistanceKm: candidate.distanceKm,
          orderCreatedAtMs: createdMs,
          nowMs: dispatchClockMs,
          onlineDrivers: onlineCandidates,
        });

        const eligibleForPriority =
          isPriorityActive &&
          Boolean(candidate.priorityOnly) &&
          !info.blockedByMaxDistance;

        if (info.isEligibleNow || eligibleForPriority) {
          eligibleWaiting.push({order: candidate, info});
          const maxEligible = isPriorityActive
            ? Math.max(0, 30 - ongoingOrders.length)
            : 30;
          if (eligibleWaiting.length >= maxEligible) {
            break;
          }
        } else if (!info.blockedByMaxDistance && !pendingNotice) {
          const mins = Math.floor(info.waitRemainingSec / 60);
          const secs = info.waitRemainingSec % 60;
          pendingNotice = `Order ditahan karena jarak >10 KM (${candidate.pickupLocation.name} · ${info.notificationLine}). Terbuka otomatis dalam ${mins}m ${secs}d.`;
        }
      }
    }

    const waitingOrders = eligibleWaiting.map((e) => e.order);

    // Tentukan order utama yang sedang ditampilkan di layar Driver
    let primaryOrder: ActiveOrder | null = null;
    if (selectedPriorityOrderId) {
      primaryOrder =
        ongoingOrders.find((o) => o.id === selectedPriorityOrderId) ||
        waitingOrders.find((o) => o.id === selectedPriorityOrderId) ||
        null;
    }
    if (!primaryOrder) {
      primaryOrder = ongoingOrders[0] || waitingOrders[0] || null;
    }

    let primaryDispatchInfo: OrderDispatchInfo | null = null;
    if (primaryOrder) {
      const matchedWaiting = eligibleWaiting.find(
        (e) => e.order.id === primaryOrder?.id,
      );
      if (matchedWaiting) {
        primaryDispatchInfo = matchedWaiting.info;
      } else {
        primaryDispatchInfo = evaluateOrderDispatchForDriver({
          driverUid: currentUid,
          driverCoords: driverCoordsNow,
          restoCoords: primaryOrder.pickupLocation.coords,
          dropoffCoords: primaryOrder.dropoffLocation.coords,
          orderDistanceKm: primaryOrder.distanceKm,
          orderCreatedAtMs: primaryOrder.createdAtMs || Date.now(),
          nowMs: dispatchClockMs,
        });
      }
    }

    return {
      order: primaryOrder,
      dispatchInfo: primaryDispatchInfo,
      pendingPriorityNotice:
        ongoingOrders.length === 0 && waitingOrders.length === 0
          ? pendingNotice
          : null,
      waitingOrders,
      ongoingOrders,
    };
  }, [
    activeRole,
    adminSession,
    activeDriverAccount,
    mergedOrders,
    dismissedOrderIds,
    currentUid,
    realDriverCoords,
    dispatchClockMs,
    publicDriverLocations,
    selectedPriorityOrderId,
  ]);

  const activeOrder = useMemo(() => {
    if (
      activeRole === AppRole.DRIVER &&
      !adminSession &&
      activeDriverAccount
    ) {
      return driverDispatchSelection.order;
    }

    if (pinnedOrderId && !dismissedOrderIds[pinnedOrderId]) {
      const pinned = mergedOrders.find((o) => o.id === pinnedOrderId);
      if (pinned && pinned.tampilDiCustomer !== false) {
        return pinned;
      }
    }
    const inProgress = mergedOrders.find(
      (o) =>
        !dismissedOrderIds[o.id] &&
        o.tampilDiCustomer !== false &&
        o.status !== OrderStatus.SELESAI &&
        o.status !== OrderStatus.DITOLAK,
    );
    if (inProgress) return inProgress;
    return null;
  }, [
    activeRole,
    adminSession,
    activeDriverAccount,
    driverDispatchSelection.order,
    mergedOrders,
    pinnedOrderId,
    dismissedOrderIds,
  ]);

  const activeOrderDispatchInfo = driverDispatchSelection.dispatchInfo;
  const pendingPriorityNotice = driverDispatchSelection.pendingPriorityNotice;

  const customerHistory = useMemo(
    () =>
      mergedOrders.filter(
        (o) =>
          o.status === OrderStatus.SELESAI &&
          o.tampilDiCustomer !== false &&
          (!currentUid || o.customerUid === currentUid),
      ),
    [mergedOrders, currentUid],
  );

  const driverHistory = useMemo(
    () =>
      mergedOrders.filter(
        (o) =>
          (o.status === OrderStatus.SELESAI ||
            o.status === OrderStatus.DITOLAK ||
            o.masukRiwayatDriver === true) &&
          Boolean(currentUid) &&
          o.driverUid === currentUid,
      ),
    [mergedOrders, currentUid],
  );

  const receiptOrder = useMemo(() => {
    if (!receiptOrderId) return receiptFallbackOrder;
    return (
      mergedOrders.find((o) => o.id === receiptOrderId) ?? receiptFallbackOrder
    );
  }, [receiptOrderId, mergedOrders, receiptFallbackOrder]);

  // 8. Real-Time Chat Messages Subscription for Active Order
  useEffect(() => {
    if (!authReady || !currentUid || !activeOrder?.id) {
      setMessages([]);
      prevMessageCountRef.current = 0;
      return;
    }

    const unsubMsgs = onSnapshot(
      query(
        collection(db, 'orders', activeOrder.id, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(100),
      ),
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderUid: data.senderUid ? String(data.senderUid) : undefined,
            senderRole: (data.senderRole as AppRole) || AppRole.CUSTOMER,
            senderName: String(data.senderName || ''),
            text: String(data.text || ''),
            timestamp: String(data.timestampLabel || ''),
          };
        });
        if (!isChatOpen && list.length > prevMessageCountRef.current) {
          const added = list.slice(prevMessageCountRef.current);
          const fromOther = added.filter((m) => m.senderUid !== currentUid);
          if (fromOther.length > 0) {
            setUnreadMessages((n) => n + fromOther.length);
          }
        }
        prevMessageCountRef.current = list.length;
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `orders/${activeOrder.id}/messages`,
        );
      },
    );

    return () => unsubMsgs();
  }, [authReady, currentUid, activeOrder?.id, isChatOpen]);

  const hasActiveCustomerDriverOrder = Boolean(
    activeOrder &&
      activeOrder.status !== OrderStatus.MENUNGGU_DRIVER &&
      activeOrder.status !== OrderStatus.DITOLAK &&
      activeOrder.status !== OrderStatus.SELESAI &&
      Boolean(activeOrder.customerUid) &&
      Boolean(activeOrder.driverUid) &&
      activeOrder.driverAccepted,
  );

  // 8b. Real-Time WebRTC Call Signaling Subscription for Active Customer-Driver Order
  useEffect(() => {
    if (
      !authReady ||
      !currentUid ||
      !hasActiveCustomerDriverOrder ||
      !activeOrder?.id
    ) {
      setActiveCallSignal(null);
      setIsChatOpen(false);
      setIsVideoCallOpen(false);
      return;
    }

    const unsubCalls = onSnapshot(
      query(
        collection(db, 'orders', activeOrder.id, 'calls'),
        orderBy('createdAt', 'desc'),
        limit(1),
      ),
      (snap) => {
        if (snap.empty) {
          setActiveCallSignal(null);
          return;
        }
        const d = snap.docs[0];
        const data = d.data();
        const signal: OrderCallSignal = {
          id: d.id,
          orderId: String(data.orderId || activeOrder.id),
          callSessionId: String(data.callSessionId || ''),
          callerUid: String(data.callerUid || ''),
          callerRole:
            data.callerRole === 'DRIVER' ? 'DRIVER' : 'CUSTOMER',
          callerName: String(data.callerName || ''),
          calleeUid: String(data.calleeUid || ''),
          callType: data.callType === 'voice' ? 'voice' : 'video',
          status:
            data.status === 'connected'
              ? 'connected'
              : data.status === 'ended'
                ? 'ended'
                : 'ringing',
          offerType: String(data.offerType || ''),
          offerSdp: String(data.offerSdp || ''),
          callerCandidatesJson: String(data.callerCandidatesJson || '[]'),
          answerType: String(data.answerType || ''),
          answerSdp: String(data.answerSdp || ''),
          calleeCandidatesJson: String(data.calleeCandidatesJson || '[]'),
          endedByUid: String(data.endedByUid || ''),
        };

        setActiveCallSignal(signal);

        if (
          signal.status === 'ringing' &&
          signal.calleeUid === currentUid &&
          signal.callSessionId &&
          signal.callSessionId !== lastRungCallSessionRef.current
        ) {
          lastRungCallSessionRef.current = signal.callSessionId;
          playNotificationSound('driver_new_order', soundEnabled);
          vibrate([320, 140, 320, 140, 320], vibrateEnabled);
        }
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `orders/${activeOrder.id}/calls`,
        );
      },
    );

    return () => unsubCalls();
  }, [
    authReady,
    currentUid,
    hasActiveCustomerDriverOrder,
    activeOrder?.id,
    soundEnabled,
    vibrateEnabled,
  ]);

  // Derived Saved Locations from Firestore (with clean fallbacks)
  const savedPickups = useMemo(() => {
    const list = savedAddressDocs
      .filter((a) => a.kind === 'pickup')
      .map((a) => a.point);
    return list.length > 0 ? list : [DEFAULT_PICKUP_LOCATION];
  }, [savedAddressDocs]);

  const savedFoodAddresses = useMemo(() => {
    const list = savedAddressDocs
      .filter((a) => a.kind === 'food')
      .map((a) => a.point);
    return list.length > 0 ? list : [DEFAULT_PICKUP_LOCATION];
  }, [savedAddressDocs]);

  const savedAddresses = useMemo(() => {
    const list = savedAddressDocs
      .filter((a) => a.kind === 'dropoff')
      .map((a) => a.point);
    return list.length > 0 ? list : PRESET_CUSTOMER_LOCATIONS;
  }, [savedAddressDocs]);

  // Derived Real Driver Profile (100% REAL GPS ONLY — lat & lng inside `drivers`)
  const resolvedOnlineDriverDoc = useMemo(() => {
    if (activeOrder?.driverUid) {
      const assigned = publicDriverLocations.find(
        (d) =>
          d.uid === activeOrder.driverUid &&
          d.isOnline &&
          d.lat !== 0 &&
          d.lng !== 0,
      );
      if (assigned) return assigned;
    }
    return (
      publicDriverLocations.find(
        (d) => d.isOnline && d.lat !== 0 && d.lng !== 0,
      ) ?? null
    );
  }, [activeOrder?.driverUid, publicDriverLocations]);

  const hasAnyOnlineDriver = useMemo(() => {
    if (activeDriverAccount?.isOnline) {
      return Boolean(
        realDriverCoords &&
          realDriverCoords.lat !== 0 &&
          realDriverCoords.lng !== 0,
      );
    }
    return Boolean(
      resolvedOnlineDriverDoc &&
        resolvedOnlineDriverDoc.isOnline &&
        resolvedOnlineDriverDoc.lat !== 0 &&
        resolvedOnlineDriverDoc.lng !== 0,
    );
  }, [activeDriverAccount?.isOnline, realDriverCoords, resolvedOnlineDriverDoc]);

  const driver: DriverProfile = useMemo(() => {
    if (activeDriverAccount) {
      const onlineMatch = publicDriverLocations.find(
        (d) => d.uid === activeDriverAccount.uid,
      );
      const fallbackStoredCoords =
        activeDriverAccount.lat && activeDriverAccount.lng
          ? {lat: activeDriverAccount.lat, lng: activeDriverAccount.lng}
          : {lat: 0, lng: 0};

      const validReal =
        realDriverCoords && realDriverCoords.lat !== 0 && realDriverCoords.lng !== 0
          ? realDriverCoords
          : onlineMatch && onlineMatch.lat !== 0 && onlineMatch.lng !== 0
            ? {lat: onlineMatch.lat, lng: onlineMatch.lng}
            : fallbackStoredCoords;

      return {
        id: activeDriverAccount.uid,
        uid: activeDriverAccount.uid,
        name: `${activeDriverAccount.fullName} - ${activeDriverAccount.vehicleName}`,
        fullName: activeDriverAccount.fullName,
        plateNumber: activeDriverAccount.plateNumber,
        vehicleLabel: activeDriverAccount.vehicleName,
        vehicleName: activeDriverAccount.vehicleName,
        vehicleColor: activeDriverAccount.vehicleColor,
        photoUrl: activeDriverAccount.selfiePhotoUrl || '',
        motorPhotoUrl: activeDriverAccount.motorPhotoUrl || '',
        phone: activeDriverAccount.phone,
        birthPlace: activeDriverAccount.birthPlace,
        birthDate: activeDriverAccount.birthDate,
        email: activeDriverAccount.email,
        rating: activeDriverAccount.rating ?? 4.9,
        isOnline: activeDriverAccount.isOnline === true,
        hasRealGps:
          activeDriverAccount.isOnline === true &&
          validReal.lat !== 0 &&
          validReal.lng !== 0,
        accuracyMeters:
          realGpsAccuracy ?? (onlineMatch?.accuracy ? onlineMatch.accuracy : null),
        lastGpsAt: realGpsTimestamp || onlineMatch?.updatedAtLabel || '',
        location: validReal,
        status: activeDriverAccount.isOnline ? 'aktif' : 'nonaktif',
        isApproved: true,
      };
    }

    if (resolvedOnlineDriverDoc) {
      return {
        id: resolvedOnlineDriverDoc.uid,
        uid: resolvedOnlineDriverDoc.uid,
        name: `${resolvedOnlineDriverDoc.fullName} - ${resolvedOnlineDriverDoc.vehicleName}`,
        fullName: resolvedOnlineDriverDoc.fullName,
        plateNumber: resolvedOnlineDriverDoc.plateNumber,
        vehicleLabel: resolvedOnlineDriverDoc.vehicleName,
        vehicleName: resolvedOnlineDriverDoc.vehicleName,
        vehicleColor: resolvedOnlineDriverDoc.vehicleColor,
        photoUrl: resolvedOnlineDriverDoc.selfiePhotoUrl || '',
        motorPhotoUrl: resolvedOnlineDriverDoc.motorPhotoUrl || '',
        phone: resolvedOnlineDriverDoc.phone || '',
        birthPlace: resolvedOnlineDriverDoc.birthPlace || '',
        birthDate: resolvedOnlineDriverDoc.birthDate || '',
        email: resolvedOnlineDriverDoc.email || '',
        rating: resolvedOnlineDriverDoc.rating,
        isOnline: true,
        hasRealGps: true,
        accuracyMeters: resolvedOnlineDriverDoc.accuracy || null,
        lastGpsAt: resolvedOnlineDriverDoc.updatedAtLabel || '',
        location: {
          lat: resolvedOnlineDriverDoc.lat,
          lng: resolvedOnlineDriverDoc.lng,
        },
        status: 'aktif',
        isApproved: true,
      };
    }

    if (activeOrder?.driverAccepted) {
      return {
        id: activeOrder.driverUid || '',
        uid: activeOrder.driverUid || '',
        name: activeOrder.driverName,
        fullName: activeOrder.driverFullName || activeOrder.driverName,
        plateNumber: activeOrder.driverPlate,
        vehicleLabel: activeOrder.driverVehicleName || 'Motor MUBA DELIVERY FOOD',
        vehicleName: activeOrder.driverVehicleName || '',
        vehicleColor: activeOrder.driverVehicleColor || '',
        photoUrl: activeOrder.driverPhotoUrl || '',
        motorPhotoUrl: activeOrder.driverMotorPhotoUrl || '',
        phone: activeOrder.driverPhone || '',
        birthPlace: activeOrder.driverBirthPlace || '',
        birthDate: activeOrder.driverBirthDate || '',
        email: activeOrder.driverEmail || '',
        rating: activeOrder.driverRating ?? 4.9,
        isOnline: false,
        hasRealGps: false,
        accuracyMeters: null,
        lastGpsAt: '',
        location: {lat: 0, lng: 0},
        status: 'aktif',
        isApproved: true,
      };
    }

    return {
      name: 'BELUM ADA DRIVER ONLINE',
      plateNumber: '-',
      vehicleLabel: 'Belum Ada Driver Online',
      rating: 4.9,
      isOnline: false,
      hasRealGps: false,
      accuracyMeters: null,
      lastGpsAt: '',
      location: {lat: 0, lng: 0},
    };
  }, [
    activeDriverAccount,
    publicDriverLocations,
    realDriverCoords,
    realGpsAccuracy,
    realGpsTimestamp,
    resolvedOnlineDriverDoc,
    activeOrder,
  ]);

  const driverToWarungKm = useMemo(() => {
    if (!hasAnyOnlineDriver || driver.location.lat === 0) return null;
    const targetPickup =
      activeOrder?.pickupLocation?.coords ?? pickupLocation.coords;
    return normalizeDistanceKm(
      haversineDistanceKm(driver.location, targetPickup),
    );
  }, [
    hasAnyOnlineDriver,
    driver.location,
    activeOrder?.pickupLocation?.coords,
    pickupLocation.coords,
  ]);

  const driverToCustomerKm = useMemo(() => {
    if (!hasAnyOnlineDriver || driver.location.lat === 0) return null;
    const targetDropoff =
      activeOrder?.dropoffLocation?.coords ?? dropoffLocation.coords;
    return normalizeDistanceKm(
      haversineDistanceKm(driver.location, targetDropoff),
    );
  }, [
    hasAnyOnlineDriver,
    driver.location,
    activeOrder?.dropoffLocation?.coords,
    dropoffLocation.coords,
  ]);

  // Preferences Handlers (Firestore users/{uid} & customers/{uid})
  const handleChangeCustomerName = useCallback(
    (val: string) => {
      setCustomerName(val);
      if (!currentUid) return;
      if (customerNameDebounceRef.current) {
        window.clearTimeout(customerNameDebounceRef.current);
      }
      customerNameDebounceRef.current = window.setTimeout(() => {
        lastSavedCustomerNameRef.current = val;
        void updateUserPrefsDoc(currentUid, {customerName: val});
      }, 800);
    },
    [currentUid],
  );

  const handleChangeCustomerEmail = useCallback((val: string) => {
    setCustomerEmail(val);
    try {
      window.localStorage.setItem('muba_customer_email', val);
    } catch {}
  }, []);

  const handleSaveCustomerProfile = useCallback(() => {
    if (!currentUid) return;
    if (!customerName.trim() && !customerPhone.trim() && !customerEmail.trim()) {
      return;
    }
    void saveCustomerProfileInFirestore({
      customerId: currentUid,
      nama: customerName.trim() || 'Customer MUBA DELIVERY FOOD',
      noHp: customerPhone.trim(),
      email: customerEmail.trim(),
      alamat: dropoffLocation.address,
    });
  }, [
    currentUid,
    customerName,
    customerPhone,
    customerEmail,
    dropoffLocation.address,
  ]);

  const handleToggleSound = useCallback(() => {
    void requestAlertPermissions();
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        playNotificationSound('customer_order_created', true);
      } else {
        stopNotificationSound();
      }
      if (currentUid) {
        void updateUserPrefsDoc(currentUid, {soundEnabled: next});
      }
      return next;
    });
  }, [currentUid]);

  const handleToggleVibrate = useCallback(() => {
    void requestAlertPermissions();
    setVibrateEnabled((prev) => {
      const next = !prev;
      if (next) {
        vibrate([180], true);
      } else {
        stopVibration();
      }
      if (currentUid) {
        void updateUserPrefsDoc(currentUid, {vibrateEnabled: next});
      }
      return next;
    });
  }, [currentUid]);

  useEffect(() => {
    if (!introCompleted) return;
    void requestAlertPermissions();
  }, [introCompleted]);

  // Suara & getar keras berulang terus di halaman Driver saat driver ONLINE & ada order baru masuk sampai Terima / Tolak ditekan
  const isWaitingDriverDecision = Boolean(
    introCompleted &&
      activeRole === AppRole.DRIVER &&
      !adminSession &&
      activeDriverAccount &&
      activeDriverAccount.isOnline === true &&
      activeDriverAccount.isAvailable !== false &&
      activeDriverAccount.status !== 'offline' &&
      activeOrder?.status === OrderStatus.MENUNGGU_DRIVER,
  );

  useEffect(() => {
    if (!isWaitingDriverDecision || !activeOrder) return;

    const ringNow = () => {
      playNotificationSound('driver_new_order', soundEnabled);
      vibrate([420, 160, 420, 160, 420], vibrateEnabled);
    };

    ringNow();
    const distanceInfoLine = activeOrderDispatchInfo?.notificationLine
      ? ` · ${activeOrderDispatchInfo.notificationLine}`
      : '';
    showSystemBrowserNotification(
      'TUT TUT TUT! Order Baru!',
      `Pesanan dari ${activeOrder.customerName} (${activeOrder.pickupLocation.name})${distanceInfoLine}`,
    );

    const timer = window.setInterval(ringNow, 2300);
    return () => {
      window.clearInterval(timer);
      stopNotificationSound();
      stopVibration();
    };
  }, [
    isWaitingDriverDecision,
    activeOrder?.id,
    activeOrder?.customerName,
    activeOrder?.pickupLocation.name,
    activeOrderDispatchInfo?.notificationLine,
    soundEnabled,
    vibrateEnabled,
  ]);

  // Putar notifikasi Customer yang tertunda saat berpindah kembali ke halaman Customer
  useEffect(() => {
    if (activeRole === AppRole.CUSTOMER && pendingCustomerAlertRef.current) {
      const pending = pendingCustomerAlertRef.current;
      pendingCustomerAlertRef.current = null;
      triggerLoudAlert(
        pending.title,
        pending.message,
        pending.sound,
        pending.pattern,
      );
    }
  }, [activeRole, triggerLoudAlert]);

  useEffect(() => {
    const handleFsQuota = () => setFirestoreQuotaExceeded(true);
    window.addEventListener('firestore-quota-exceeded', handleFsQuota);
    return () => {
      window.removeEventListener('firestore-quota-exceeded', handleFsQuota);
    };
  }, []);

  // Auto-sync pending offline patokan updates when internet & auth are online
  useEffect(() => {
    if (!authReady || !currentUid) return;
    void flushPendingPatokanSyncInFirestore();
    const handleBackOnline = () => {
      void flushPendingPatokanSyncInFirestore();
    };
    window.addEventListener('online', handleBackOnline);
    return () => {
      window.removeEventListener('online', handleBackOnline);
    };
  }, [authReady, currentUid]);

  // REAL GPS 100%: navigator.geolocation.watchPosition + interval 10 detik saat Driver ONLINE
  const lastLocationPushRef = useRef(0);
  const lastPushedCoordsRef = useRef<LatLng | null>(null);
  const latestCoordsRef = useRef<{coords: LatLng; accuracy: number} | null>(
    null,
  );


  const activeDriverUid = activeDriverAccount?.uid || '';
  const activeDriverIsOnline = activeDriverAccount?.isOnline === true;

  useEffect(() => {
    const authEmail = (auth.currentUser?.email || '').toLowerCase();
    const isDriverSession =
      Boolean(activeDriverUid) &&
      activeDriverUid === currentUid &&
      !authEmail.startsWith('cust_') &&
      !authEmail.startsWith('admin_');

    if (
      !introCompleted ||
      !isDriverSession ||
      !activeDriverIsOnline ||
      firestoreQuotaExceeded ||
      isFirestoreWriteQuotaTripped()
    ) {
      latestCoordsRef.current = null;
      lastPushedCoordsRef.current = null;
      return;
    }

    if (!navigator.geolocation) {
      setDriverGpsError(
        'Browser atau perangkat HP tidak mendukung GPS (Geolocation).',
      );
      return;
    }

    setDriverGpsError(null);

    const pushEveryTenSeconds = (
      coords: LatLng,
      forceInterval = false,
    ) => {
      if (isFirestoreWriteQuotaTripped()) return;
      if (coords.lat === 0 && coords.lng === 0) return;
      const driverProfile = activeDriverAccountRef.current;
      if (!driverProfile || !driverProfile.isOnline) return;
      const now = Date.now();
      const elapsedMs = now - lastLocationPushRef.current;
      if (!forceInterval && elapsedMs < 10000) return;
      if (forceInterval && elapsedMs < 9500) return;

      const prevCoords = lastPushedCoordsRef.current;
      const movedMeters = prevCoords
        ? haversineDistanceKm(prevCoords, coords) * 1000
        : Infinity;

      // Update maksimal 1x per 10 detik, HANYA jika driver ONLINE dan bergerak > 50 meter
      if (movedMeters <= 50) {
        return;
      }

      lastLocationPushRef.current = now;
      lastPushedCoordsRef.current = coords;
      void pushRealDriverGpsToFirestore(currentUid, coords);
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const acc = Math.round(pos.coords.accuracy || 0);
        latestCoordsRef.current = {coords: nextCoords, accuracy: acc};
        setRealDriverCoords(nextCoords);
        setRealGpsAccuracy(acc);
        setRealGpsTimestamp(
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        );
        setDriverGpsError(null);
        pushEveryTenSeconds(nextCoords, false);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setDriverGpsError(
            'Izin lokasi GPS ditolak oleh HP/Browser. Aktifkan izin lokasi untuk GO ONLINE.',
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setDriverGpsError(
            'Sinyal GPS HP belum terbaca. Pastikan GPS HP dalam keadaan aktif.',
          );
        } else {
          setDriverGpsError(
            'Sedang mencari sinyal GPS satelit yang lebih akurat...',
          );
        }
      },
      {enableHighAccuracy: true, maximumAge: 5000, timeout: 10000},
    );

    const intervalId = window.setInterval(() => {
      if (latestCoordsRef.current && !isFirestoreWriteQuotaTripped()) {
        pushEveryTenSeconds(latestCoordsRef.current.coords, true);
      }
    }, 10000);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(intervalId);
    };
  }, [
    introCompleted,
    activeDriverUid,
    activeDriverIsOnline,
    currentUid,
    firestoreQuotaExceeded,
  ]);

  // REAL-TIME DELIVERY GPS TRACKING SAAT DRIVER MULAI ANTAR -> CLEARWATCH SAAT SELESAI
  const deliveryGpsWatchIdRef = useRef<number | null>(null);
  const deliveryGpsLastWriteMsRef = useRef<number>(0);

  const stopDeliveryGpsWatch = useCallback(() => {
    if (deliveryGpsWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(deliveryGpsWatchIdRef.current);
      deliveryGpsWatchIdRef.current = null;
    }
    deliveryGpsLastWriteMsRef.current = 0;
  }, []);

  const logDriverActivity = useCallback(
    async (
      orderObj: ActiveOrder,
      driverId: string,
      action:
        | 'driver_accept_order'
        | 'driver_open_maps'
        | 'driver_open_waze'
        | 'driver_start_delivery'
        | 'driver_start_gps'
        | 'driver_complete_delivery'
        | 'driver_stop_gps'
        | 'driver_cancel_order',
    ) => {
      if (!driverId || isFirestoreWriteQuotaTripped()) return;
      try {
        const resolvedDriverName =
          activeDriverAccountRef.current?.fullName ||
          driver.fullName ||
          driver.name ||
          'Driver';
        const resolvedDriverPhone =
          activeDriverAccountRef.current?.phone || driver.phone || '';
        await addDoc(collection(db, 'driver_activities'), {
          orderId: orderObj.id,
          driverId,
          driverName: resolvedDriverName,
          driverPhone: resolvedDriverPhone,
          action,
          paymentMethod: orderObj.paymentMethod || orderObj.metodeBayar || 'COD',
          distanceKm: Number(orderObj.distanceKm || 0),
          deliveryFee: Number(orderObj.deliveryFeeEstimate || 0),
          totalAmount: Number(orderObj.totalEstimate || 0),
          pickupLat: Number(orderObj.pickupLocation?.coords?.lat || 0),
          pickupLng: Number(orderObj.pickupLocation?.coords?.lng || 0),
          dropoffLat: Number(orderObj.dropoffLocation?.coords?.lat || 0),
          dropoffLng: Number(orderObj.dropoffLocation?.coords?.lng || 0),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('[DRIVER_ACTIVITY_LOG_ERR]', err);
      }
    },
    [driver.fullName, driver.name, driver.phone],
  );

  const startDeliveryGpsWatch = useCallback(
    (orderId: string, driverId: string) => {
      if (!orderId || !driverId) return;
      stopDeliveryGpsWatch();

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setDriverGpsError('Izinkan GPS agar customer bisa melacak');
        triggerLoudAlert(
          'Izin GPS Diperlukan',
          'Izinkan GPS agar customer bisa melacak',
          'driver_go_offline',
          [250, 100, 250],
        );
        return;
      }

      deliveryGpsWatchIdRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
            return;
          }
          setRealDriverCoords({lat, lng});
          setDriverGpsError(null);
          if (isFirestoreWriteQuotaTripped()) return;

          const nowMs = Date.now();
          if (
            deliveryGpsLastWriteMsRef.current > 0 &&
            nowMs - deliveryGpsLastWriteMsRef.current < 2500
          ) {
            return;
          }
          deliveryGpsLastWriteMsRef.current = nowMs;

          try {
            await setDoc(
              doc(db, 'driverLocations', driverId),
              {
                orderId,
                driverId,
                lat,
                lng,
                speed: typeof pos.coords.speed === 'number' ? pos.coords.speed : 0,
                heading:
                  typeof pos.coords.heading === 'number' ? pos.coords.heading : 0,
                updatedAt: serverTimestamp(),
              },
              {merge: true},
            );
            await updateDoc(doc(db, 'orders', orderId), {
              driverLat: lat,
              driverLng: lng,
              driverStatus: 'on_delivery',
              lastLocationAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            console.error('[DELIVERY_GPS_PUBLISH_ERR]', err);
          }
        },
        (err) => {
          console.error('[DELIVERY_GPS_WATCH_ERR]', err);
          if (err.code === err.PERMISSION_DENIED) {
            setDriverGpsError('Izinkan GPS agar customer bisa melacak');
            triggerLoudAlert(
              'Izin GPS Diperlukan',
              'Izinkan GPS agar customer bisa melacak',
              'driver_go_offline',
              [250, 100, 250],
            );
          }
        },
        {enableHighAccuracy: true, maximumAge: 5000, timeout: 10000},
      );
    },
    [stopDeliveryGpsWatch, triggerLoudAlert],
  );

  useEffect(() => {
    const isOngoingDelivery =
      activeRole === AppRole.DRIVER &&
      Boolean(currentUid) &&
      Boolean(activeOrder) &&
      activeOrder?.driverUid === currentUid &&
      (activeOrder?.status === OrderStatus.SEDANG_DI_JALAN ||
        activeOrder?.status === OrderStatus.DIANTAR);

    if (isOngoingDelivery && activeOrder && currentUid) {
      if (deliveryGpsWatchIdRef.current === null) {
        startDeliveryGpsWatch(activeOrder.id, currentUid);
      }
    } else {
      stopDeliveryGpsWatch();
    }

    return () => {
      stopDeliveryGpsWatch();
    };
  }, [
    activeRole,
    currentUid,
    activeOrder?.id,
    activeOrder?.driverUid,
    activeOrder?.status,
    startDeliveryGpsWatch,
    stopDeliveryGpsWatch,
  ]);

  useEffect(() => {
    let cancelled = false;
    const targetPickup = pickupLocation.coords;
    const targetDropoff = dropoffLocation.coords;

    const timer = window.setTimeout(async () => {
      setIsCalculatingRoute(true);
      setRouteError(null);
      try {
        const res = await calculateServerRouteAndFee(targetPickup, targetDropoff);
        if (cancelled) return;
        setRoutePath(res.routePath);
        setRouteDistanceKm(res.distanceKm);
        setRouteEtaMinutes(res.etaMinutes);
        setServerDeliveryFeeEstimate(res.deliveryFeeEstimate);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal menghitung rute jalan Geoapify di server.';
        setRouteError(msg);
      } finally {
        if (!cancelled) {
          setIsCalculatingRoute(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    pickupLocation.coords.lat,
    pickupLocation.coords.lng,
    dropoffLocation.coords.lat,
    dropoffLocation.coords.lng,
  ]);

  const activeOrderPickupLat = activeOrder?.pickupLocation?.coords?.lat;
  const activeOrderPickupLng = activeOrder?.pickupLocation?.coords?.lng;
  const activeOrderDropoffLat = activeOrder?.dropoffLocation?.coords?.lat;
  const activeOrderDropoffLng = activeOrder?.dropoffLocation?.coords?.lng;

  useEffect(() => {
    if (
      typeof activeOrderPickupLat !== 'number' ||
      typeof activeOrderPickupLng !== 'number' ||
      typeof activeOrderDropoffLat !== 'number' ||
      typeof activeOrderDropoffLng !== 'number' ||
      !Number.isFinite(activeOrderPickupLat) ||
      !Number.isFinite(activeOrderPickupLng) ||
      !Number.isFinite(activeOrderDropoffLat) ||
      !Number.isFinite(activeOrderDropoffLng)
    ) {
      setActiveOrderRoutePath([]);
      setIsCalculatingActiveOrderRoute(false);
      setActiveOrderRouteError(null);
      return;
    }

    const sameAsDraft =
      Math.abs(activeOrderPickupLat - pickupLocation.coords.lat) < 1e-6 &&
      Math.abs(activeOrderPickupLng - pickupLocation.coords.lng) < 1e-6 &&
      Math.abs(activeOrderDropoffLat - dropoffLocation.coords.lat) < 1e-6 &&
      Math.abs(activeOrderDropoffLng - dropoffLocation.coords.lng) < 1e-6;

    if (sameAsDraft && routePath.length >= 2) {
      setActiveOrderRoutePath(routePath);
      setIsCalculatingActiveOrderRoute(false);
      setActiveOrderRouteError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsCalculatingActiveOrderRoute(true);
      setActiveOrderRouteError(null);
      try {
        const res = await calculateServerRouteAndFee(
          {lat: activeOrderPickupLat, lng: activeOrderPickupLng},
          {lat: activeOrderDropoffLat, lng: activeOrderDropoffLng},
        );
        if (cancelled) return;
        setActiveOrderRoutePath(res.routePath);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal memuat rute jalan Geoapify untuk pesanan aktif.';
        setActiveOrderRouteError(msg);
      } finally {
        if (!cancelled) {
          setIsCalculatingActiveOrderRoute(false);
        }
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeOrderPickupLat,
    activeOrderPickupLng,
    activeOrderDropoffLat,
    activeOrderDropoffLng,
    pickupLocation.coords.lat,
    pickupLocation.coords.lng,
    dropoffLocation.coords.lat,
    dropoffLocation.coords.lng,
    routePath,
  ]);

  const handleChangePickup = useCallback((loc: LocationPoint) => {
    hasCustomPickupRef.current = true;
    setPickupLocation(loc);
  }, []);

  const handleLockDropoffPin = useCallback(
    (loc: LocationPoint) => {
      if (isDropoffPinPermanentlyLocked) return;
      setDropoffLocation(loc);
      setIsDropoffPinLocked(true);
      if (dropoffFixUsedCount >= 1) {
        setIsDropoffPinPermanentlyLocked(true);
      }
      if (currentUid && loc.address.trim() && !isFirestoreWriteQuotaTripped()) {
        void saveCustomerProfileInFirestore({
          customerId: currentUid,
          nama: customerName.trim() || 'Customer MUBA DELIVERY FOOD',
          noHp: customerPhone.trim(),
          email: customerEmail.trim(),
          alamat: loc.address.trim(),
        }).catch(() => {});
      }
    },
    [
      currentUid,
      customerName,
      customerPhone,
      customerEmail,
      dropoffFixUsedCount,
      isDropoffPinPermanentlyLocked,
    ],
  );

  const handleRequestFixDropoffOnce = useCallback(() => {
    if (isDropoffPinPermanentlyLocked || dropoffFixUsedCount >= 1) return;
    setDropoffFixUsedCount(1);
    setIsDropoffPinLocked(false);
  }, [dropoffFixUsedCount, isDropoffPinPermanentlyLocked]);

  const handleSaveLocationPoint = useCallback(
    (kind: 'pickup' | 'food' | 'dropoff', point: LocationPoint) => {
      if (!currentUid) return;
      void saveAddressInFirestore(currentUid, kind, point);
    },
    [currentUid],
  );

  const handleDeleteLocationPoint = useCallback(
    (kind: 'pickup' | 'food' | 'dropoff', point: LocationPoint) => {
      if (!currentUid) return;
      const target =
        point.id ||
        savedAddressDocs.find(
          (d) =>
            d.kind === kind &&
            d.point.name === point.name &&
            d.point.address === point.address,
        )?.id;
      if (target) {
        void deleteSavedAddressInFirestore(currentUid, target);
      }
    },
    [currentUid, savedAddressDocs],
  );

  const handleAddToCart = useCallback((food: FoodItem, notes?: string) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.food.id === food.id);
      if (existing) {
        if (existing.quantity >= food.stock) return prev;
        return prev.map((item) =>
          item.food.id === food.id
            ? {
                ...item,
                quantity: item.quantity + 1,
                notes: notes ?? item.notes,
              }
            : item,
        );
      }
      return [...prev, {food, quantity: 1, notes}];
    });
  }, []);

  const handleSelectMenuFromBook = useCallback((food: FoodItem) => {
    hasCustomPickupRef.current = true;
    setPickupLocation({
      name: food.restaurantName,
      address: food.restaurantAddress,
      coords: food.restaurantCoords,
    });
    setCart((prev) => {
      const sameResto =
        prev.length > 0 &&
        prev[0].food.restaurantName.toLowerCase() ===
          food.restaurantName.toLowerCase();
      if (!sameResto) {
        return [{food, quantity: 1}];
      }
      const existing = prev.find((item) => item.food.id === food.id);
      if (existing) {
        return prev.map((item) =>
          item.food.id === food.id
            ? {...item, quantity: Math.min(food.stock, item.quantity + 1)}
            : item,
        );
      }
      return [...prev, {food, quantity: 1}];
    });
    setCustomerSubTab('order');
  }, []);

  const handleUpdateCartItemNotes = useCallback(
    (foodId: string, notes: string) => {
      setCart((prev) =>
        prev.map((item) =>
          item.food.id === foodId ? {...item, notes} : item,
        ),
      );
    },
    [],
  );

  const handleUpdateCartItemPrice = useCallback(
    (
      foodId: string,
      manualPrice: number,
      nextStatus: ItemPriceStatus = 'MANUAL',
    ) => {
      const safePrice =
        nextStatus === 'MENYUSUL' ? 0 : Math.max(0, Math.round(manualPrice));
      setCart((prev) =>
        prev.map((item) => {
          if (item.food.id !== foodId) return item;
          if (nextStatus === 'MENYUSUL') {
            return {
              ...item,
              food: {
                ...item.food,
                price: 0,
                priceStatus: 'MENYUSUL',
                priceNote: 'Harga menyusul - Driver isi',
                description: 'Menu ketik manual - Harga Menyusul',
              },
            };
          }
          return {
            ...item,
            food: {
              ...item.food,
              price: safePrice,
              priceStatus: 'MANUAL',
              priceNote:
                safePrice > 0
                  ? 'Harga manual diisi Customer'
                  : 'Harga manual belum diisi',
              description:
                safePrice > 0
                  ? 'Menu ketik manual (Harga manual diisi Customer)'
                  : item.food.description,
            },
          };
        }),
      );
    },
    [],
  );

  const handleUpdateOrderItemPrice = useCallback(
    async (
      orderId: string,
      foodId: string,
      manualPrice: number,
      actorRole: 'customer' | 'driver' = 'customer',
    ): Promise<void> => {
      const targetOrder = mergedOrders.find((o) => o.id === orderId);
      if (!targetOrder) {
        throw new Error('Pesanan tidak ditemukan di database.');
      }
      if (
        targetOrder.status === OrderStatus.SAMPAI ||
        targetOrder.status === OrderStatus.DITOLAK ||
        targetOrder.status === OrderStatus.SELESAI
      ) {
        throw new Error(
          'Harga tidak bisa diubah karena pesanan sudah selesai atau ditolak.',
        );
      }

      const targetItem = targetOrder.items.find((i) => i.food.id === foodId);
      if (!targetItem) {
        throw new Error('Item menu tidak ditemukan pada pesanan ini.');
      }

      if (actorRole === 'customer' && !isItemCustomerEditable(targetItem.food)) {
        throw new Error(
          'Harga item menyusul hanya dapat diisi oleh Driver dari warung.',
        );
      }
      if (actorRole === 'driver' && !isItemDriverEditable(targetItem.food)) {
        throw new Error(
          'Harga manual yang diisi Customer bersifat read-only dan tidak dapat diubah Driver.',
        );
      }

      const safePrice = Math.round(manualPrice);
      if (!Number.isFinite(safePrice) || safePrice <= 0) {
        throw new Error('Isi harga dulu bro');
      }

      const nextStatus: ItemPriceStatus =
        actorRole === 'driver' ? 'MANUAL_DRIVER' : 'MANUAL';
      const nextNote =
        actorRole === 'driver'
          ? 'Harga diisi Driver dari warung'
          : 'Harga manual diisi Customer';

      const nextItems = targetOrder.items.map((item) =>
        item.food.id === foodId
          ? {
              ...item,
              food: {
                ...item.food,
                price: safePrice,
                priceStatus: nextStatus,
                priceNote: nextNote,
                description:
                  actorRole === 'driver'
                    ? 'Menu ketik manual (Harga diisi Driver)'
                    : 'Menu ketik manual (Harga manual diisi Customer)',
              },
            }
          : item,
      );
      const nextSubtotal = calculateOrderAndCartSubtotal(nextItems);
      const lockedOngkir =
        targetOrder.deliveryFeeEstimate >= 5000
          ? targetOrder.deliveryFeeEstimate
          : calculateLockedDeliveryFee(targetOrder.distanceKm);
      const nextTotal = nextSubtotal + lockedOngkir;
      await updateOrderManualItemsInFirestore(
        orderId,
        nextItems,
        nextSubtotal,
        nextTotal,
      );
    },
    [mergedOrders],
  );

  const handleUpdateQuantity = useCallback((foodId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.food.id !== foodId) return item;
          const nextQty = Math.min(item.food.stock, item.quantity + delta);
          return {...item, quantity: nextQty};
        })
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const handleRemoveFromCart = useCallback((foodId: string) => {
    setCart((prev) => prev.filter((item) => item.food.id !== foodId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handlePlaceOrder = useCallback(async () => {
    if (cart.length === 0) return;

    if (
      !savedCheckoutPaymentMethod ||
      savedCheckoutPaymentMethod !== selectedCheckoutPaymentMethod
    ) {
      setAlertPopup({
        title: 'Pilih & Simpan Metode Pembayaran',
        message:
          'Silahkan pilih metode pembayaran dulu, klik SIMPAN, baru klik PESAN SEKARANG',
      });
      return;
    }

    if (!authReady || !currentUid) {
      setAlertPopup({
        title: 'Koneksi Firebase Sedang Disiapkan',
        message:
          'Sesi Firebase belum selesai tersambung. Tunggu 1-2 detik lalu pencet PESAN SEKARANG lagi.',
      });
      return;
    }

    if (isFirestoreWriteQuotaTripped()) {
      setAlertPopup({
        title: 'Kuota Tulis Firestore Hari Ini Habis',
        message:
          'Pesanan belum tersimpan ke server karena kuota tulis harian gratis Firestore tercapai (reset otomatis tengah malam UTC-8).',
      });
      return;
    }

    let finalDropoffLocation = dropoffLocation;
    let finalDistanceKm = routeDistanceKm;
    let finalEtaMinutes = routeEtaMinutes;
    let finalDeliveryFeeEstimate =
      serverDeliveryFeeEstimate >= 5000
        ? serverDeliveryFeeEstimate
        : calculateLockedDeliveryFee(routeDistanceKm);

    if (!isDropoffPinLocked && dropoffLocation.address.trim()) {
      try {
        const geo = await geocodeManualAddressOnServer(
          dropoffLocation.address.trim(),
        );
        finalDropoffLocation = {
          ...dropoffLocation,
          coords: geo.best.coords,
        };
      } catch {
        // Keep current dropoff coords if manual geocoding is temporarily unavailable
      }
    }

    try {
      const serverRoute = await calculateServerRouteAndFee(
        pickupLocation.coords,
        finalDropoffLocation.coords,
      );
      finalDropoffLocation = {
        ...finalDropoffLocation,
        coords: serverRoute.snappedDropoff,
      };
      finalDistanceKm = serverRoute.distanceKm;
      finalEtaMinutes = serverRoute.etaMinutes;
      finalDeliveryFeeEstimate = serverRoute.deliveryFeeEstimate;
      setRoutePath(serverRoute.routePath);
      setRouteDistanceKm(serverRoute.distanceKm);
      setRouteEtaMinutes(serverRoute.etaMinutes);
      setServerDeliveryFeeEstimate(serverRoute.deliveryFeeEstimate);
    } catch {
      // Fall back to already computed server/locked pricing
    }

    const safePickupCoords: LatLng = {
      lat: Number.isFinite(pickupLocation.coords.lat)
        ? pickupLocation.coords.lat
        : DEFAULT_PICKUP_LOCATION.coords.lat,
      lng: Number.isFinite(pickupLocation.coords.lng)
        ? pickupLocation.coords.lng
        : DEFAULT_PICKUP_LOCATION.coords.lng,
    };
    const safeDropoffCoords: LatLng = {
      lat: Number.isFinite(finalDropoffLocation.coords.lat)
        ? finalDropoffLocation.coords.lat
        : DEFAULT_DROPOFF_LOCATION.coords.lat,
      lng: Number.isFinite(finalDropoffLocation.coords.lng)
        ? finalDropoffLocation.coords.lng
        : DEFAULT_DROPOFF_LOCATION.coords.lng,
    };

    const safePickupLocation: LocationPoint = {
      ...pickupLocation,
      name: (pickupLocation.name.trim() || 'Warung MUBA DELIVERY FOOD').slice(
        0,
        150,
      ),
      address: (
        pickupLocation.address.trim() || 'Sekayu, Musi Banyuasin'
      ).slice(0, 350),
      coords: safePickupCoords,
    };

    const safeDropoffLocation: LocationPoint = {
      ...finalDropoffLocation,
      name: (
        finalDropoffLocation.name.trim() || 'Rumah Customer MUBA'
      ).slice(0, 150),
      address: (
        finalDropoffLocation.address.trim() ||
        `Koordinat (${safeDropoffCoords.lat.toFixed(5)}, ${safeDropoffCoords.lng.toFixed(5)})`
      ).slice(0, 350),
      landmark: finalDropoffLocation.landmark
        ? finalDropoffLocation.landmark.trim().slice(0, 200)
        : undefined,
      coords: safeDropoffCoords,
    };

    const safeDistanceKm = normalizeDistanceKm(finalDistanceKm);
    const safeEtaMinutes = Math.max(
      1,
      Math.round(Number.isFinite(finalEtaMinutes) ? finalEtaMinutes : 10),
    );
    const deliveryFeeEstimate = Math.max(
      5000,
      Math.round(
        Number.isFinite(finalDeliveryFeeEstimate) && finalDeliveryFeeEstimate > 0
          ? finalDeliveryFeeEstimate
          : calculateLockedDeliveryFee(safeDistanceKm),
      ),
    );

    const orderItems = cart.slice(0, 50).map((ci) => {
      if (!ci.food.isCustom) return ci;
      if (ci.food.priceStatus === 'MENYUSUL' || ci.food.price <= 0) {
        return {
          ...ci,
          food: {
            ...ci.food,
            price: 0,
            priceStatus: 'MENYUSUL' as const,
            priceNote: ci.food.priceNote || 'Harga menyusul - Driver isi',
          },
        };
      }
      return {
        ...ci,
        food: {
          ...ci.food,
          priceStatus: ci.food.priceStatus || ('MANUAL' as const),
          priceNote: ci.food.priceNote || 'Harga manual diisi Customer',
        },
      };
    });
    const subtotal = calculateOrderAndCartSubtotal(orderItems);
    const totalEstimate = subtotal + deliveryFeeEstimate;
    const orderId = `MF-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const warungId = (
      orderItems[0]?.food.warungId || 'warung-amoeba-sekayu'
    ).slice(0, 128);
    const nowLabel = formatNowTime();
    const cleanCustomerName = (
      customerName.trim() || 'Customer MUBA DELIVERY FOOD'
    ).slice(0, 120);
    const cleanCustomerPhone = customerPhone.trim().slice(0, 30);
    const cleanCustomerEmail = customerEmail.trim().slice(0, 160);

    const cleanPatokanWarung = sanitizePatokanText(patokanWarungDraft);
    const cleanPatokanAlamat = sanitizePatokanText(patokanAlamatDraft);
    const chosenPaymentCode: CustomerCheckoutPaymentMethod =
      savedCheckoutPaymentMethod === 'qris_ewallet_driver'
        ? 'qris_ewallet_driver'
        : 'cod';
    const chosenPaymentLabel =
      chosenPaymentCode === 'qris_ewallet_driver'
        ? 'Bayar Via QRIS / E-Wallet Driver'
        : 'Bayar Tunai (COD)';

    const newOrder: ActiveOrder = {
      id: orderId,
      orderId,
      customerUid: currentUid,
      customerId: currentUid,
      warungId,
      customerName: cleanCustomerName,
      customerNama: cleanCustomerName,
      customerPhone: cleanCustomerPhone,
      customerEmail: cleanCustomerEmail || undefined,
      items: orderItems,
      subtotal,
      deliveryFeeEstimate,
      discountAmount: 0,
      totalEstimate,
      totalHarga: totalEstimate,
      ongkir: deliveryFeeEstimate,
      pickupLocation: safePickupLocation,
      dropoffLocation: safeDropoffLocation,
      restoLat: safePickupCoords.lat,
      restoLng: safePickupCoords.lng,
      customerLat: safeDropoffCoords.lat,
      customerLng: safeDropoffCoords.lng,
      status: OrderStatus.MENUNGGU_DRIVER,
      createdAt: nowLabel,
      dateLabel: 'Hari ini',
      createdAtMs: Date.now(),
      driverAccepted: false,
      driverName: 'Menunggu Driver MUBA DELIVERY FOOD',
      driverPlate: '-',
      driverRating: 4.9,
      etaMinutes: safeEtaMinutes,
      distanceKm: safeDistanceKm,
      jarak: safeDistanceKm,
      metodeBayar: chosenPaymentLabel,
      paymentMethod: chosenPaymentCode,
      paymentMethodLabel: chosenPaymentLabel,
      paymentConfirmed: false,
      tampilDiCustomer: true,
      masukRiwayatDriver: false,
      patokanWarungDetail: cleanPatokanWarung || undefined,
      patokanAlamatPemesananDetail: cleanPatokanAlamat || undefined,
    };

    const itemsSummary = orderItems
      .map((c) => `${c.quantity}x ${c.food.name}`)
      .join(', ');

    const stockUpdates = orderItems
      .filter(
        (ci) => !ci.food.isCustom && menuItems.some((m) => m.id === ci.food.id),
      )
      .map((ci) => {
        const latest = menuItems.find((m) => m.id === ci.food.id);
        return {
          id: ci.food.id,
          nextStock: Math.max(
            0,
            (latest?.stock ?? ci.food.stock) - ci.quantity,
          ),
        };
      });

    try {
      try {
        await saveCustomerProfileInFirestore({
          customerId: currentUid,
          nama: cleanCustomerName,
          noHp: cleanCustomerPhone,
          email: cleanCustomerEmail,
          alamat: safeDropoffLocation.address,
        });
      } catch {
        // Jangan gagalkan pengiriman order jika update profil users/customers gagal sementara
      }

      await createOrderInFirestore(newOrder, currentUid);

      if (isFirestoreWriteQuotaTripped()) {
        setAlertPopup({
          title: 'Kuota Tulis Firestore Hari Ini Habis',
          message:
            'Pesanan belum tersimpan ke server karena kuota tulis harian gratis Firestore tercapai (reset otomatis tengah malam UTC-8).',
        });
        return;
      }

      setDropoffLocation(safeDropoffLocation);
      setIsDropoffPinLocked(true);
      setIsDropoffPinPermanentlyLocked(true);
      setPinnedOrderId(orderId);
      setCart([]);
      setSelectedCheckoutPaymentMethod(null);
      setSavedCheckoutPaymentMethod(null);
      setReceiptFallbackOrder(newOrder);
      setReceiptOrderId(orderId);

      bukaEmailCustomer(
        cleanCustomerName,
        safePickupLocation.name,
        itemsSummary,
      );

      try {
        if (stockUpdates.length > 0) {
          await decrementMenuStockBatchInFirestore(stockUpdates);
        }

        await sendChatMessageInFirestore(
          orderId,
          currentUid,
          AppRole.CUSTOMER,
          cleanCustomerName,
          `Pesanan ${orderId} atas nama ${cleanCustomerName} telah dibuat (${itemsSummary}). Mohon konfirmasi ya Pak!`,
          nowLabel,
        );

        await pushNotificationInFirestore(
          currentUid,
          `Pesanan ${orderId} Dibuat`,
          `Pesanan atas nama ${cleanCustomerName} dari ${safePickupLocation.name} telah dikirim ke Driver MUBA DELIVERY FOOD.`,
          nowLabel,
          'order',
        );
      } catch {
        // Order utama sudah aman tersimpan di Firestore
      }

      triggerLoudAlert(
        'TING! Order Berhasil!',
        'Order Berhasil Dikirim ke Driver',
        'customer_order_created',
        [260, 130, 260],
      );
    } catch {
      setAlertPopup({
        title: 'Gagal Mengirim Pesanan ke Firestore',
        message:
          'Pesanan belum tersimpan ke server Firebase. Periksa koneksi internet Anda lalu tekan PESAN SEKARANG lagi.',
      });
    }
  }, [
    authReady,
    cart,
    currentUid,
    customerName,
    customerPhone,
    customerEmail,
    pickupLocation,
    dropoffLocation,
    isDropoffPinLocked,
    menuItems,
    routeEtaMinutes,
    routeDistanceKm,
    serverDeliveryFeeEstimate,
    patokanWarungDraft,
    patokanAlamatDraft,
    selectedCheckoutPaymentMethod,
    savedCheckoutPaymentMethod,
    triggerLoudAlert,
  ]);

  const handleReorderFromHistory = useCallback(
    (order: ActiveOrder) => {
      const freshItems: CartItem[] = order.items
        .map((ci) => {
          const latestFood =
            menuItems.find((m) => m.id === ci.food.id) ?? ci.food;
          return {
            food: latestFood,
            quantity: Math.min(ci.quantity, Math.max(1, latestFood.stock)),
          };
        })
        .filter((ci) => ci.food.stock > 0);

      if (freshItems.length > 0) {
        setCart(freshItems);
        hasCustomPickupRef.current = true;
        setPickupLocation(order.pickupLocation);
        setDropoffLocation(order.dropoffLocation);
        setCustomerSubTab('order');
        if (currentUid) {
          void pushNotificationInFirestore(
            currentUid,
            `Pesan Lagi (${order.id})`,
            `Menu dari ${order.pickupLocation.name} dimasukkan kembali ke keranjang.`,
            formatNowTime(),
            'order',
          );
        }
      }
    },
    [menuItems, currentUid],
  );

  const acceptOrderByTarget = useCallback(
    async (targetOrder: ActiveOrder | null) => {
      stopNotificationSound();
      stopVibration();
      if (!targetOrder || !currentUid) return;
      setDriverOrderError(null);

      if (!isDriverPackageUnlocked(activeDriverAccount)) {
        setDriverOrderError(
          'Akun Driver masih terkunci. Aktifkan paket langganan & tunggu persetujuan Admin sebelum menerima order.',
        );
        return;
      }

      const resolvedFullName =
        activeDriverAccount?.fullName ||
        driver.fullName ||
        driver.name ||
        'Driver MUBA DELIVERY FOOD';
      const resolvedVehicle =
        activeDriverAccount?.vehicleName ||
        driver.vehicleName ||
        'Motor MUBA DELIVERY FOOD';
      const resolvedColor =
        activeDriverAccount?.vehicleColor || driver.vehicleColor || '-';
      const resolvedPlate =
        activeDriverAccount?.plateNumber || driver.plateNumber || '-';
      const resolvedPhoto =
        activeDriverAccount?.selfiePhotoUrl || driver.photoUrl || '';
      const resolvedMotorPhoto =
        activeDriverAccount?.motorPhotoUrl || driver.motorPhotoUrl || '';
      const resolvedPhone = activeDriverAccount?.phone || driver.phone || '';
      const resolvedBirthPlace =
        activeDriverAccount?.birthPlace || driver.birthPlace || '';
      const resolvedBirthDate =
        activeDriverAccount?.birthDate || driver.birthDate || '';
      const resolvedEmail = activeDriverAccount?.email || driver.email || '';
      const nowLabel = formatNowTime();

      try {
        await acceptOrderInFirestore(
          targetOrder.id,
          currentUid,
          {
            fullName: resolvedFullName,
            vehicleName: resolvedVehicle,
            vehicleColor: resolvedColor,
            plateNumber: resolvedPlate,
            photoUrl: resolvedPhoto,
            motorPhotoUrl: resolvedMotorPhoto,
            phone: resolvedPhone,
            birthPlace: resolvedBirthPlace,
            birthDate: resolvedBirthDate,
            email: resolvedEmail,
            rating: activeDriverAccount?.rating ?? driver.rating ?? 4.9,
          },
          nowLabel,
        );
      } catch (err) {
        const errMsg =
          err instanceof Error &&
          err.message.includes('sudah diambil driver lain')
            ? 'Maaf, order ini sudah diambil driver lain'
            : err instanceof Error
              ? err.message
              : 'Maaf, order ini sudah diambil driver lain';
        setDriverOrderError(errMsg);
        triggerLoudAlert(
          'Order Tidak Dapat Diambil',
          errMsg,
          'driver_go_offline',
          [300, 120, 300],
        );
        return;
      }

      if (isFirestoreWriteQuotaTripped()) {
        setDriverOrderError(
          'Kuota tulis harian gratis Firestore habis (reset tengah malam UTC-8).',
        );
        return;
      }

      setPinnedOrderId(targetOrder.id);
      if (isPriorityDriverActive(activeDriverAccount)) {
        setSelectedPriorityOrderId(targetOrder.id);
      }

      if (!isFirestoreWriteQuotaTripped()) {
        try {
          await updateDoc(doc(db, 'orders', targetOrder.id), {
            driverAcceptedAt: serverTimestamp(),
            driverStatus: 'accepted',
            lastDriverAction: 'driver_accept_order',
            lastDriverActionAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.error('[ORDER_ACCEPT_META_UPDATE_ERR]', err);
        }
        void logDriverActivity(targetOrder, currentUid, 'driver_accept_order');
      }

      await sendChatMessageInFirestore(
        targetOrder.id,
        currentUid,
        AppRole.DRIVER,
        `${resolvedFullName} (Driver)`,
        'Orderan MUBA DELIVERY FOOD sudah saya terima. Saya menuju resto sekarang.',
        nowLabel,
      );

      if (targetOrder.customerUid) {
        await pushNotificationInFirestore(
          targetOrder.customerUid,
          'Order Diterima Driver',
          `${resolvedFullName} (${resolvedPlate}${resolvedPhone ? ` · HP ${resolvedPhone}` : ''}) telah menerima pesanan Anda dari ${targetOrder.pickupLocation.name}.`,
          nowLabel,
          'driver',
        );
      }

      if (activeRole === AppRole.DRIVER) {
        triggerLoudAlert(
          'Order Berhasil Dikunci Untuk Anda!',
          'Segera tekan MENUJU RESTO dan ikuti titik GPS menuju warung / resto.',
          'driver_accepted',
          [220, 100, 220],
        );
        pendingCustomerAlertRef.current = {
          title: 'Order Diterima Driver!',
          message: `${resolvedFullName} (${resolvedPlate}${resolvedPhone ? ` · HP ${resolvedPhone}` : ''}) siap menjemput pesanan Anda.`,
          sound: 'customer_driver_accepted',
          pattern: [260, 110, 260],
        };
      } else {
        triggerLoudAlert(
          'Order Diterima Driver!',
          `${resolvedFullName} (${resolvedPlate}${resolvedPhone ? ` · HP ${resolvedPhone}` : ''}) siap menjemput pesanan Anda.`,
          'customer_driver_accepted',
          [260, 110, 260],
        );
      }
    },
    [
      currentUid,
      activeDriverAccount,
      driver,
      activeRole,
      triggerLoudAlert,
      logDriverActivity,
    ],
  );

  const handleAcceptOrder = useCallback(async () => {
    await acceptOrderByTarget(activeOrder);
  }, [acceptOrderByTarget, activeOrder]);

  const handleAcceptSpecificOrder = useCallback(
    async (orderId: string) => {
      const found = mergedOrders.find((o) => o.id === orderId) || null;
      await acceptOrderByTarget(found);
    },
    [acceptOrderByTarget, mergedOrders],
  );

  const rejectOrderByTarget = useCallback(
    async (targetOrder: ActiveOrder | null) => {
      stopNotificationSound();
      stopVibration();
      if (!targetOrder || !currentUid) return;

      const nowLabel = formatNowTime();
      await rejectOrderInFirestore(targetOrder.id, currentUid);
      void logDriverActivity(targetOrder, currentUid, 'driver_cancel_order');

      if (targetOrder.customerUid) {
        await pushNotificationInFirestore(
          targetOrder.customerUid,
          'Orderan Ditolak Driver',
          'Driver tidak dapat mengambil pesanan ini. Silakan pesan ulang.',
          nowLabel,
          'order',
        );
      }
    },
    [currentUid, logDriverActivity],
  );

  const handleRejectOrder = useCallback(async () => {
    await rejectOrderByTarget(activeOrder);
  }, [rejectOrderByTarget, activeOrder]);

  const handleRejectSpecificOrder = useCallback(
    async (orderId: string) => {
      const found = mergedOrders.find((o) => o.id === orderId) || null;
      await rejectOrderByTarget(found);
    },
    [rejectOrderByTarget, mergedOrders],
  );

  const handleUpdateOrderStatus = useCallback(
    async (nextStatus: OrderStatus, targetOrderId?: string) => {
      if (nextStatus === OrderStatus.DIPESAN) {
        await handleAcceptOrder();
        return;
      }
      if (nextStatus === OrderStatus.SELESAI) {
        setDriverOrderError(
          'Hanya Customer yang dapat menekan tombol SELESAI setelah Pembayaran Berhasil.',
        );
        return;
      }
      const targetOrder =
        (targetOrderId
          ? mergedOrders.find((o) => o.id === targetOrderId)
          : null) || activeOrder;
      if (!targetOrder) {
        setDriverOrderError(
          'Order aktif tidak ditemukan. Muat ulang halaman lalu coba lagi.',
        );
        return;
      }

      setDriverOrderError(null);
      const nowLabel = formatNowTime();
      const metodeLabel =
        targetOrder.metodeBayar ||
        targetOrder.paymentMethod ||
        'COD (Bayar di Tempat)';

      try {
        await driverUpdateStatus(targetOrder.id, nextStatus, {
          metodeBayar: metodeLabel,
          paidAtLabel: nowLabel,
          driverUid: currentUid || targetOrder.driverUid,
        });
      } catch (err) {
        setDriverOrderError(
          err instanceof Error
            ? err.message
            : 'Gagal memperbarui status pesanan secara berurutan.',
        );
        return;
      }

      recordOrderStepTime(targetOrder.id, nextStatus, nowLabel);

      if (nextStatus === OrderStatus.SEDANG_DI_JALAN && currentUid) {
        startDeliveryGpsWatch(targetOrder.id, currentUid);
        if (!isFirestoreWriteQuotaTripped()) {
          void updateDoc(doc(db, 'orders', targetOrder.id), {
            driverStatus: 'on_delivery',
            driverStartedAt: serverTimestamp(),
            lastDriverAction: 'driver_start_delivery',
            lastDriverActionAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            console.error('[ORDER_START_DELIVERY_META_ERR]', err);
          });
          void logDriverActivity(targetOrder, currentUid, 'driver_start_delivery');
          void logDriverActivity(targetOrder, currentUid, 'driver_start_gps');
        }
      } else if (nextStatus === OrderStatus.SAMPAI) {
        stopDeliveryGpsWatch();
        if (currentUid && !isFirestoreWriteQuotaTripped()) {
          void logDriverActivity(targetOrder, currentUid, 'driver_stop_gps');
        }
      }

      const stepMeta = getDeliveryStepMeta(nextStatus);
      const label =
        nextStatus === OrderStatus.PEMBAYARAN_BERHASIL
          ? `Transaksi pembayaran dari customer sudah berhasil (${metodeLabel}, ${nowLabel}). Silakan tekan tombol SELESAI.`
          : stepMeta?.customerHeadline || 'Status pesanan diperbarui';

      if (targetOrder.customerUid) {
        void pushNotificationInFirestore(
          targetOrder.customerUid,
          nextStatus === OrderStatus.PEMBAYARAN_BERHASIL
            ? 'Pembayaran Berhasil Dikonfirmasi'
            : stepMeta?.customerNotifTitle ||
              'Update Tracking MUBA DELIVERY FOOD',
          label,
          nowLabel,
          'order',
        ).catch((err) => {
          console.warn('[STEP_NOTIF_PUSH_WARN]', err);
        });
      }

      if (nextStatus === OrderStatus.PEMBAYARAN_BERHASIL) {
        const totalText = new Intl.NumberFormat('id-ID', {
          style: 'currency',
          currency: 'IDR',
          maximumFractionDigits: 0,
        }).format(targetOrder.totalEstimate);
        triggerLoudAlert(
          'Transaksi Pembayaran Berhasil!',
          `Pembayaran ${totalText} (${metodeLabel}) pada ${nowLabel} sudah berhasil dikonfirmasi. Tunggu Customer menekan tombol SELESAI.`,
          'payment_confirmed',
          [350, 120, 350, 120, 450],
        );
        if (activeRole === AppRole.DRIVER) {
          pendingCustomerAlertRef.current = {
            title: 'Transaksi Pembayaran Berhasil!',
            message: `Pembayaran ${totalText} (${metodeLabel}, ${nowLabel}) telah berhasil dikonfirmasi Driver. Tekan SELESAI di aplikasi Anda!`,
            sound: 'payment_confirmed',
            pattern: [350, 120, 350, 120, 450],
          };
        }
      } else if (nextStatus === OrderStatus.SAMPAI) {
        if (activeRole === AppRole.DRIVER) {
          triggerLoudAlert(
            'Sudah Sampai di Lokasi Customer!',
            'Serahkan pesanan lalu tekan 9. PEMBAYARAN BERHASIL setelah Customer membayar.',
            'driver_accepted',
            [240, 100, 240],
          );
          pendingCustomerAlertRef.current = {
            title: 'Makanan Kamu Sudah Sampai!',
            message:
              'Driver sudah tiba di lokasi Anda. Silakan lakukan pembayaran agar Driver mengonfirmasi Pembayaran Berhasil.',
            sound: 'customer_order_completed',
            pattern: [260, 110, 260],
          };
        } else {
          triggerLoudAlert(
            'Makanan Kamu Sudah Sampai!',
            'Driver sudah tiba di lokasi Anda.',
            'customer_order_completed',
            [260, 110, 260],
          );
        }
      }
    },
    [
      activeOrder,
      mergedOrders,
      currentUid,
      activeRole,
      handleAcceptOrder,
      triggerLoudAlert,
      startDeliveryGpsWatch,
      stopDeliveryGpsWatch,
      logDriverActivity,
    ],
  );

  const handleCompleteOrderByCustomer = useCallback(
    async (orderId: string) => {
      const targetOrder = mergedOrders.find((o) => o.id === orderId);
      if (!targetOrder) return;
      const nowLabel = formatNowTime();
      try {
        await customerSelesaikanOrder(orderId);
      } catch (err) {
        setAlertPopup({
          title: 'Belum Bisa Diselesaikan',
          message:
            err instanceof Error
              ? err.message
              : 'Tombol SELESAI hanya aktif setelah Driver mengkonfirmasi PEMBAYARAN BERHASIL.',
        });
        return;
      }
      if (targetOrder.driverUid) {
        await pushNotificationInFirestore(
          targetOrder.driverUid,
          'Pesanan Selesai oleh Customer',
          `Customer ${targetOrder.customerName} telah menekan tombol SELESAI untuk order ${orderId}.`,
          nowLabel,
          'driver',
        );
      }
      if (currentUid) {
        await pushNotificationInFirestore(
          currentUid,
          'Pesanan Selesai',
          `Order ${orderId} telah selesai. Terima kasih telah menggunakan MUBA DELIVERY FOOD!`,
          nowLabel,
          'order',
        );
      }
      triggerLoudAlert(
        'Pesanan Selesai!',
        'Terima kasih! Pesanan telah ditandai SELESAI.',
        'customer_order_completed',
        [260, 110, 260],
      );
    },
    [mergedOrders, currentUid, triggerLoudAlert],
  );

  // Jika Customer menyelesaikan order (SELESAI), Driver aktif otomatis kembali isAvailable = true & terima saldo dompet
  useEffect(() => {
    const authEmail = (auth.currentUser?.email || '').toLowerCase();
    if (
      !currentUid ||
      !activeDriverAccount ||
      activeDriverAccount.uid !== currentUid ||
      authEmail.startsWith('cust_') ||
      authEmail.startsWith('admin_')
    ) {
      prevDriverAssignedStatesRef.current = null;
      return;
    }
    const assigned = mergedOrders.filter((o) => o.driverUid === currentUid);
    if (prevDriverAssignedStatesRef.current === null) {
      const initDict: Record<string, OrderStatus> = {};
      for (const ord of assigned) {
        initDict[ord.id] = ord.status;
      }
      prevDriverAssignedStatesRef.current = initDict;
      return;
    }

    const prevDict = prevDriverAssignedStatesRef.current;
    const nextDict: Record<string, OrderStatus> = {};
    for (const ord of assigned) {
      nextDict[ord.id] = ord.status;
      const prevStatus = prevDict[ord.id];
      if (
        prevStatus &&
        prevStatus !== OrderStatus.SELESAI &&
        ord.status === OrderStatus.SELESAI
      ) {
        stopDeliveryGpsWatch();
        if (!creditedOrderIdsRef.current[ord.id]) {
          creditedOrderIdsRef.current[ord.id] = true;
          void creditDriverWalletInFirestore(
            currentUid,
            ord.deliveryFeeEstimate,
            driverWallet,
          );
        }
        if (!isFirestoreWriteQuotaTripped()) {
          void updateDoc(doc(db, 'orders', ord.id), {
            driverStatus: 'completed',
            driverCompletedAt: serverTimestamp(),
            lastDriverAction: 'driver_complete_delivery',
            lastDriverActionAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          void logDriverActivity(ord, currentUid, 'driver_complete_delivery');
          void logDriverActivity(ord, currentUid, 'driver_stop_gps');
        }
        void setDriverAvailableInFirestore(currentUid, true);
        if (activeRole === AppRole.DRIVER) {
          triggerLoudAlert(
            'Pesanan Selesai!',
            `Customer telah menuntaskan Order ${ord.id}. Ongkir masuk ke Dompet Driver & Anda siap menerima order berikutnya!`,
            'driver_completed',
            [280, 110, 380],
          );
        }
      }
    }
    prevDriverAssignedStatesRef.current = nextDict;
  }, [
    currentUid,
    activeDriverAccount,
    mergedOrders,
    driverWallet,
    activeRole,
    triggerLoudAlert,
    stopDeliveryGpsWatch,
    logDriverActivity,
  ]);

  const handleSubmitRating = useCallback(
    async (orderId: string, stars: number, review: string) => {
      const targetOrder = mergedOrders.find((o) => o.id === orderId);
      await submitOrderRatingInFirestore(orderId, stars, review);

      if (targetOrder?.warungId) {
        const w = warungs.find((x) => x.id === targetOrder.warungId);
        if (w) {
          const totalScore = w.rating * w.reviewCount + stars;
          const newCount = w.reviewCount + 1;
          await updateWarungRatingInFirestore(
            w.id,
            Number((totalScore / newCount).toFixed(2)),
            newCount,
          );
        }
      }

      if (currentUid) {
        await pushNotificationInFirestore(
          currentUid,
          `Rating ${stars} Bintang Terkirim`,
          'Terima kasih sudah menilai warung di MUBA DELIVERY FOOD.',
          formatNowTime(),
          'order',
        );
      }
    },
    [mergedOrders, warungs, currentUid],
  );

  const handleWithdrawBalance = useCallback(
    async (amount: number, bankName: string, accountNumber: string) => {
      if (!currentUid || !activeDriverAccount) return;
      if (amount <= 0 || amount > driverWallet.balance) return;
      const nowLabel = formatNowTime();
      await withdrawDriverWalletInFirestore(
        currentUid,
        driverWallet.balance,
        amount,
        bankName,
        accountNumber,
        nowLabel,
      );
      await pushNotificationInFirestore(
        currentUid,
        'Penarikan Saldo Driver Dicatat',
        `Penarikan ke ${bankName} (${accountNumber}) sebesar Rp ${amount.toLocaleString('id-ID')} telah dicatat di Firestore.`,
        nowLabel,
        'driver',
      );
    },
    [currentUid, activeDriverAccount, driverWallet.balance],
  );

  const handleSubmitDriverWalletRequest = useCallback(
    async (params: {
      type: 'topup' | 'withdraw';
      amount: number;
      bankName: string;
      bankAccountNumber: string;
      bankAccountHolder: string;
      ewalletName: string;
      ewalletNumber: string;
      ewalletHolder: string;
    }) => {
      if (!currentUid || !activeDriverAccount) {
        throw new Error('Akun driver belum aktif.');
      }
      await createDriverWalletRequestInFirestore({
        driverUid: currentUid,
        driverName: activeDriverAccount.fullName,
        driverPhone: activeDriverAccount.phone,
        driverEmail: activeDriverAccount.email,
        ...params,
      });
    },
    [currentUid, activeDriverAccount],
  );

  const handleToggleAdminWalletRequestApproval = useCallback(
    async (req: DriverWalletRequest, nextStatus: 'pending' | 'approved') => {
      if (!adminSession?.uid) return;
      await toggleDriverWalletRequestApprovalInFirestore(
        req,
        nextStatus,
        adminSession.uid,
      );
    },
    [adminSession?.uid],
  );

  const handleSubmitPackageTopupProof = useCallback(
    async (params: {
      packageOption: DriverPackageOption;
      paymentMethod: AdminPaymentMethodId;
      targetNumberSnapshot: string;
      file: File;
    }) => {
      const effectiveUid = (auth.currentUser?.uid || currentUid || '').trim();
      if (!activeDriverAccount || !effectiveUid) {
        throw new Error('Akun Driver belum aktif.');
      }
      await submitDriverTopupProofInFirestore({
        driver: {
          ...activeDriverAccount,
          uid: effectiveUid,
        },
        packageOption: params.packageOption,
        paymentMethod: params.paymentMethod,
        targetNumberSnapshot: params.targetNumberSnapshot,
        file: params.file,
      });
    },
    [activeDriverAccount, currentUid],
  );

  const handleSaveAdminPaymentNumbers = useCallback(
    async (params: {
      dana: string;
      ovo: string;
      shopeepay: string;
      kaspro: string;
      bri: string;
      bca: string;
      mandiri: string;
      sumselBabel: string;
      bni: string;
      bsi: string;
      jago: string;
    }) => {
      if (!adminSession?.uid) {
        throw new Error('Admin belum login.');
      }
      await adminTulisPembayaran({
        ...params,
        adminUid: adminSession.uid,
      });
    },
    [adminSession?.uid],
  );

  const handleApproveDriver = useCallback(
    async (params: {
      driverUid: string;
      paket: DriverPackageId;
      decision: 'DISETUJUI' | 'DITOLAK';
      proof?: DriverTopupProof | null;
      adminNote?: string;
    }) => {
      if (!adminSession?.uid) {
        throw new Error('Admin belum login.');
      }
      await adminApproveDriver(params.driverUid, params.paket, {
        decision: params.decision,
        adminUid: adminSession.uid,
        adminNote: params.adminNote,
        proof: params.proof,
      });
    },
    [adminSession?.uid],
  );

  const handleToggleWarungOpen = useCallback(
    (warungId: string) => {
      const target = warungs.find((w) => w.id === warungId);
      if (!target) return;
      const nextOpen = !target.isOpen;
      void toggleWarungOpenInFirestore(warungId, nextOpen);
      if (currentUid) {
        void pushNotificationInFirestore(
          currentUid,
          `${target.name} ${nextOpen ? 'Buka' : 'Tutup'}`,
          nextOpen
            ? 'Warung aktif dan siap menerima pesanan MUBA DELIVERY FOOD.'
            : 'Warung sedang OFF dan tidak menerima pesanan sementara.',
          formatNowTime(),
          'warung',
        );
      }
    },
    [warungs, currentUid],
  );

  const handleAddMenuItem = useCallback(
    (newItem: FoodItem) => {
      if (!currentUid) return;
      void saveMenuItemInFirestore(newItem, currentUid, true);
      void pushNotificationInFirestore(
        currentUid,
        'Menu Warung Ditambahkan',
        `${newItem.name} tersimpan di Firestore dan tampil di katalog Customer.`,
        formatNowTime(),
        'warung',
      );
    },
    [currentUid],
  );

  const handleUpdateMenuItem = useCallback(
    (updatedItem: FoodItem) => {
      if (!currentUid) return;
      void saveMenuItemInFirestore(updatedItem, currentUid, false);
      void pushNotificationInFirestore(
        currentUid,
        'Menu Warung Diperbarui',
        `${updatedItem.name} (Stok: ${updatedItem.stock}) berhasil diperbarui di Firestore.`,
        formatNowTime(),
        'warung',
      );
    },
    [currentUid],
  );

  const handleDeleteMenuItem = useCallback((foodId: string) => {
    void deleteMenuItemInFirestore(foodId);
    setCart((prev) => prev.filter((c) => c.food.id !== foodId));
  }, []);

  const handleSyncVerifiedResto = useCallback(async () => {
    if (!currentUid) return;
    await syncVerifiedAmoebaToFirestore(currentUid);
    await pushNotificationInFirestore(
      currentUid,
      'Resto Resmi Amoeba Diaktifkan',
      'Data Amoeba Resto & Coffee beserta menu terverifikasi telah disinkronkan ke Firestore.',
      formatNowTime(),
      'warung',
    );
  }, [currentUid]);

  const handleSendMessage = useCallback(
    (text: string) => {
      if (!hasActiveCustomerDriverOrder || !activeOrder?.id || !currentUid) {
        return;
      }
      const realSenderRole =
        activeRole === AppRole.DRIVER ? AppRole.DRIVER : AppRole.CUSTOMER;
      const senderName =
        realSenderRole === AppRole.CUSTOMER
          ? activeOrder.customerName || customerName.trim() || 'Customer'
          : `${driver.fullName || driver.name} (Driver)`;

      void sendChatMessageInFirestore(
        activeOrder.id,
        currentUid,
        realSenderRole,
        senderName,
        text,
        formatNowTime(),
      );
    },
    [
      hasActiveCustomerDriverOrder,
      activeOrder?.id,
      activeOrder?.customerName,
      currentUid,
      activeRole,
      customerName,
      driver.fullName,
      driver.name,
    ],
  );

  const handleConfirmOrderFromCall = useCallback(() => {
    handleSendMessage(
      'Konfirmasi Panggilan selesai: Pesanan MUBA DELIVERY FOOD sudah diverifikasi sesuai.',
    );
  }, [handleSendMessage]);

  const handleToggleDriverOnline = useCallback(async () => {
    if (!activeDriverAccount || !currentUid || isTogglingDriverOnline) return;
    const authEmail = (auth.currentUser?.email || '').toLowerCase();
    if (
      activeDriverAccount.uid !== currentUid ||
      authEmail.startsWith('cust_') ||
      authEmail.startsWith('admin_')
    ) {
      setDriverOrderError(
        'Sesi Firebase Driver belum aktif (sedang menggunakan sesi Customer). Silakan logout lalu login ulang sebagai Driver.',
      );
      return;
    }

    const previousAccount = activeDriverAccount;
    const nextOnline = previousAccount.isOnline !== true;

    if (nextOnline && !isDriverPackageUnlocked(previousAccount)) {
      setDriverOrderError(
        'Menunggu Persetujuan Admin. Pilih paket langganan & unggah bukti transfer untuk disetujui Admin terlebih dahulu.',
      );
      return;
    }

    setDriverOrderError(null);
    setIsTogglingDriverOnline(true);
    void requestAlertPermissions();

    const preservedCoords =
      latestCoordsRef.current?.coords ??
      (realDriverCoords && realDriverCoords.lat !== 0 && realDriverCoords.lng !== 0
        ? realDriverCoords
        : previousAccount.lat && previousAccount.lng
          ? {lat: previousAccount.lat, lng: previousAccount.lng}
          : null);

    setActiveDriverAccount((prev) =>
      prev
        ? {
            ...prev,
            status: nextOnline ? 'online' : 'offline',
            isOnline: nextOnline,
            isAvailable: nextOnline,
            lat: preservedCoords?.lat ?? prev.lat ?? 0,
            lng: preservedCoords?.lng ?? prev.lng ?? 0,
          }
        : prev,
    );

    try {
      await updateDriverOnlineInFirestore(
        currentUid,
        nextOnline,
        previousAccount,
        preservedCoords,
      );
    } catch (err) {
      setActiveDriverAccount(previousAccount);
      setDriverOrderError(
        err instanceof Error
          ? `Gagal mengubah status ke Firestore: ${err.message}`
          : 'Gagal mengubah status ONLINE/OFFLINE di Firestore. Silakan coba lagi.',
      );
      setIsTogglingDriverOnline(false);
      return;
    } finally {
      setIsTogglingDriverOnline(false);
    }

    if (!nextOnline) {
      stopNotificationSound();
      stopVibration();
      playNotificationSound('driver_go_offline', soundEnabled);
      vibrate([700], vibrateEnabled);
      setDriverGpsError(null);
      return;
    }

    playNotificationSound('driver_go_online', soundEnabled);
    vibrate([450, 160, 450], vibrateEnabled);
    lastLocationPushRef.current = Date.now();
    lastPushedCoordsRef.current = preservedCoords;

    if (!navigator.geolocation) {
      setDriverGpsError(
        'Browser/HP tidak mendukung GPS. Izin lokasi wajib diaktifkan untuk memperbarui titik GPS asli.',
      );
      return;
    }

    setDriverGpsError('Mengaktifkan GPS HP asli Anda...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const acc = Math.round(pos.coords.accuracy || 0);
        latestCoordsRef.current = {coords, accuracy: acc};
        setRealDriverCoords(coords);
        setRealGpsAccuracy(acc);
        setRealGpsTimestamp(
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        );
        setDriverGpsError(null);
        const movedFromInitialMeters = preservedCoords
          ? haversineDistanceKm(preservedCoords, coords) * 1000
          : Infinity;
        if (
          !isFirestoreWriteQuotaTripped() &&
          (!preservedCoords || movedFromInitialMeters > 50)
        ) {
          lastLocationPushRef.current = Date.now();
          lastPushedCoordsRef.current = coords;
          void pushRealDriverGpsToFirestore(currentUid, coords);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setDriverGpsError(
            'Izin lokasi HP ditolak! Izinkan akses lokasi di browser agar titik GPS asli Anda tampil.',
          );
        } else {
          setDriverGpsError(
            'Menunggu tangkapan satelit GPS HP Anda...',
          );
        }
      },
      {enableHighAccuracy: true, timeout: 10000},
    );
  }, [
    activeDriverAccount,
    currentUid,
    isTogglingDriverOnline,
    realDriverCoords,
    soundEnabled,
    vibrateEnabled,
  ]);

  const handleUpdateDriverPhotos = useCallback(
    async (files: {
      motorFile?: File | null;
      selfieFile?: File | null;
      simCFile?: File | null;
    }) => {
      if (!activeDriverAccount || !currentUid) {
        return {failedKinds: ['Akun Driver tidak aktif']};
      }
      const res = await uploadFotoDriver(currentUid, {
        motor: files.motorFile,
        selfie: files.selfieFile,
        sim: files.simCFile,
      });
      setActiveDriverAccount((prev) =>
        prev
          ? {
              ...prev,
              motorPhotoUrl: res.motorPhotoUrl || prev.motorPhotoUrl,
              selfiePhotoUrl: res.selfiePhotoUrl || prev.selfiePhotoUrl,
              simCPhotoUrl: res.simCPhotoUrl || prev.simCPhotoUrl,
              fotoMotorId: res.fotoMotorId || prev.fotoMotorId,
              fotoSelfieId: res.fotoSelfieId || prev.fotoSelfieId,
              fotoSimId: res.fotoSimId || prev.fotoSimId,
              fotoSelfieGudang: 'gudang2',
            }
          : prev,
      );
      return {failedKinds: res.failedKinds};
    },
    [activeDriverAccount, currentUid],
  );

  const openChat = useCallback(() => {
    if (!hasActiveCustomerDriverOrder || !activeOrder?.id) return;
    setUnreadMessages(0);
    setIsChatOpen(true);
  }, [hasActiveCustomerDriverOrder, activeOrder?.id]);

  const openVideoCall = useCallback(() => {
    if (!hasActiveCustomerDriverOrder || !activeOrder?.id) return;
    setIsVideoCallOpen(true);
  }, [hasActiveCustomerDriverOrder, activeOrder?.id]);

  const handleIntroComplete = useCallback(() => {
    setIntroCompleted(true);
  }, []);

  const handleDriverRegisterSuccess = useCallback(
    (newAccount: RegisteredDriverAccount, uploadFailures: string[]) => {
      isLoggingOutRef.current = false;
      setIsLoggingOut(false);
      try {
        window.localStorage.setItem(
          DRIVER_ACCOUNT_STORAGE_KEY,
          JSON.stringify(newAccount),
        );
      } catch {}
      setActiveDriverAccount(newAccount);
      setAdminSession(null);
      const baseMsg =
        'Pendaftaran Berhasil! Data driver aktif 100% di Firestore & Firebase Auth. Selamat Datang!';
      const msg =
        uploadFailures.length > 0
          ? `${baseMsg} Catatan: ${uploadFailures.join(', ')} terlalu besar dan bisa dipilih lagi di tab Profil.`
          : baseMsg;
      setDriverWelcomeMsg(msg);
      if (newAccount.uid) {
        void pushNotificationInFirestore(
          newAccount.uid,
          'Pendaftaran Driver Berhasil',
          msg,
          formatNowTime(),
          'driver',
        );
      }
    },
    [],
  );

  const handleDriverLoginSuccess = useCallback(
    (account: RegisteredDriverAccount) => {
      isLoggingOutRef.current = false;
      setIsLoggingOut(false);
      try {
        window.localStorage.setItem(
          DRIVER_ACCOUNT_STORAGE_KEY,
          JSON.stringify(account),
        );
      } catch {}
      setActiveDriverAccount(account);
      setAdminSession(null);
      setDriverWelcomeMsg(`Selamat Datang kembali, ${account.fullName}!`);
    },
    [],
  );

  const handleDriverLogout = useCallback(async () => {
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    driverSelfUnsubRef.current?.();
    driverSelfUnsubRef.current = null;
    try {
      window.localStorage.removeItem(DRIVER_ACCOUNT_STORAGE_KEY);
      window.localStorage.removeItem('role');
      window.localStorage.removeItem('driverUid');
    } catch {}
    try {
      window.sessionStorage.clear();
    } catch {}
    setDriverWelcomeMsg(null);
    setDriverTopupProofs([]);
    setDriverWalletRequests([]);
    setDriverFinanceProfile(null);
    setActiveDriverAccount(null);
    setAdminSession(null);
    setCurrentUid('');
    setAuthReady(false);
    setActiveRole(AppRole.DRIVER);
    try {
      await logoutFirebaseSession();
    } finally {
      isLoggingOutRef.current = false;
      setIsLoggingOut(false);
    }
  }, []);

  const handleAdminLoginSuccess = useCallback((session: AdminAuthSession) => {
    isLoggingOutRef.current = false;
    setIsLoggingOut(false);
    try {
      window.localStorage.removeItem(DRIVER_ACCOUNT_STORAGE_KEY);
    } catch {}
    setAdminSession(session);
    setActiveDriverAccount(null);
    if (session.uid) {
      void pushNotificationInFirestore(
        session.uid,
        'Admin Utama Masuk',
        `Panel Admin Terpadu dibuka oleh ${session.email}.`,
        formatNowTime(),
        'driver',
      );
    }
  }, []);

  const handleAdminLogout = useCallback(() => {
    setAdminSession(null);
    setServer2Photos([]);
    void logoutFirebaseSession();
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length > 0) {
      void markNotificationsReadInFirestore(unreadIds);
    }
  }, [notifications]);

  const canonicalAppUrl = useMemo(
    () => resolveCanonicalAppUrl(shareConfig?.canonicalUrl),
    [shareConfig?.canonicalUrl],
  );

  const publicShareUrl = useMemo(
    () =>
      resolveCanonicalAppUrl(
        shareConfig?.publicShareUrl || shareConfig?.canonicalUrl,
      ),
    [shareConfig?.publicShareUrl, shareConfig?.canonicalUrl],
  );

  const socialShareUrl = useMemo(
    () =>
      resolveCanonicalAppUrl(
        shareConfig?.socialShareUrl || shareConfig?.canonicalUrl,
      ),
    [shareConfig?.socialShareUrl, shareConfig?.canonicalUrl],
  );

  const promoAppText = useMemo(
    () => formatPromoTextWithLink(shareConfig?.promoTemplate, socialShareUrl),
    [shareConfig?.promoTemplate, socialShareUrl],
  );

  // If Firestore canonicalUrl points to a live final host and app is opened top-level on another non-local host, redirect cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const isTopWindow = window.self === window.top;
      const host = window.location.hostname;
      const isLocalHost =
        host === 'localhost' || host === '127.0.0.1' || host === '';
      const targetOrigin = new URL(canonicalAppUrl).origin;
      if (isTopWindow && !isLocalHost && window.location.origin !== targetOrigin) {
        window.location.replace(
          `${targetOrigin}${window.location.pathname}${window.location.search}${window.location.hash}`,
        );
      }
    } catch {
      // Ignore malformed URL
    }
  }, [canonicalAppUrl]);

  const handleRecordAppShareEvent = useCallback(
    (
      eventType: 'pwa_install' | 'public_share' | 'social_share',
      channel: string,
    ) => {
      if (!currentUid) return;
      const isDriverRole =
        activeRole === AppRole.DRIVER && Boolean(activeDriverAccount);
      const userRole: 'CUSTOMER' | 'DRIVER' = isDriverRole
        ? 'DRIVER'
        : 'CUSTOMER';
      const userName = isDriverRole
        ? activeDriverAccount?.fullName || 'Driver MUBA'
        : customerName.trim() || 'Customer MUBA';

      if (eventType === 'pwa_install') {
        setHasPwaInstallInFirestore(true);
      }

      const targetUrl =
        eventType === 'public_share'
          ? publicShareUrl
          : eventType === 'social_share'
            ? socialShareUrl
            : canonicalAppUrl;

      void recordAppShareEventInFirestore({
        uid: currentUid,
        userRole,
        userName,
        eventType,
        channel,
        sharedUrl: targetUrl,
        promoText: promoAppText,
      });
    },
    [
      currentUid,
      activeRole,
      activeDriverAccount,
      customerName,
      canonicalAppUrl,
      publicShareUrl,
      socialShareUrl,
      promoAppText,
    ],
  );

  useEffect(() => {
    if (
      !authReady ||
      !currentUid ||
      !pwaStatusLoaded ||
      hasPwaInstallInFirestore ||
      recordedStandaloneRef.current
    ) {
      return;
    }
    const nav = window.navigator as Navigator & {standalone?: boolean};
    const isStandaloneNow =
      Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches) ||
      nav.standalone === true ||
      document.referrer.startsWith('android-app://');
    if (isStandaloneNow) {
      recordedStandaloneRef.current = true;
      handleRecordAppShareEvent('pwa_install', 'standalone_detected');
    }
  }, [
    authReady,
    currentUid,
    pwaStatusLoaded,
    hasPwaInstallInFirestore,
    handleRecordAppShareEvent,
  ]);

  const appInstallShareProps: AppInstallSharePanelProps = useMemo(
    () => ({
      canonicalUrl: canonicalAppUrl,
      publicShareUrl,
      socialShareUrl,
      promoText: promoAppText,
      publicShareCount: shareConfig?.publicShareCount ?? 0,
      socialShareCount: shareConfig?.socialShareCount ?? 0,
      pwaInstallCount: shareConfig?.pwaInstallCount ?? 0,
      isPwaRecordedInFirestore: hasPwaInstallInFirestore,
      onRecordEvent: handleRecordAppShareEvent,
    }),
    [
      canonicalAppUrl,
      publicShareUrl,
      socialShareUrl,
      promoAppText,
      shareConfig?.publicShareCount,
      shareConfig?.socialShareCount,
      shareConfig?.pwaInstallCount,
      hasPwaInstallInFirestore,
      handleRecordAppShareEvent,
    ],
  );

  return (
    <AnimatePresence mode="wait">
      {!introCompleted ? (
        <IntroGates
          key="intro-gates"
          onComplete={handleIntroComplete}
        />
      ) : (
        <motion.div
          key="main-app"
          initial={{opacity: 0, y: 8}}
          animate={{opacity: 1, y: 0}}
          transition={{duration: 0.6, ease: [0.16, 1, 0.3, 1]}}
          className="min-h-screen bg-white text-slate-900 flex flex-col"
        >
          {firestoreQuotaExceeded && (
            <div className="bg-rose-50 border-b border-rose-200 text-rose-950 px-4 py-2.5 text-xs md:text-sm flex items-center justify-center gap-3 sticky top-0 z-50 shadow-sm">
              <span className="text-center">
                Kuota tulis harian gratis Firebase Firestore untuk hari ini telah
                tercapai (reset otomatis tengah malam waktu Pasifik / UTC-8).{' '}
                <a
                  href="https://console.firebase.google.com/project/rational-net-4pjks/firestore/databases/ai-studio-mubafood-32e1b2da-a5b8-4cb7-86b4-c5b2a478a356/data?openUpgradeDialog=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-bold text-rose-900 hover:text-rose-700"
                >
                  Cek detail database Firestore
                </a>
              </span>
              <button
                type="button"
                onClick={() => setFirestoreQuotaExceeded(false)}
                className="p-1 rounded-lg hover:bg-rose-100 text-rose-800 cursor-pointer shrink-0"
                aria-label="Tutup pemberitahuan kuota"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Top Bar Contract: 3 Zones (Brand, Nav Links, Primary Action + Bell) */}
          <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
              <MubaLogo />

              <nav
                aria-label="Navigasi Utama"
                className="hidden md:flex items-center gap-6 text-sm font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setActiveRole(AppRole.CUSTOMER)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeRole === AppRole.CUSTOMER
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Customer
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRole(AppRole.DRIVER)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeRole === AppRole.DRIVER
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Driver
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRole(AppRole.WARUNG)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeRole === AppRole.WARUNG
                      ? 'border-teal-600 text-teal-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pemilik Warung
                </button>
              </nav>

                <div className="flex items-center gap-2.5 shrink-0">
                  <NotificationBell
                    notifications={notifications}
                    onMarkAllRead={handleMarkAllNotificationsRead}
                  />

                  <button
                    type="button"
                    onClick={openChat}
                    disabled={!hasActiveCustomerDriverOrder}
                    title={
                      hasActiveCustomerDriverOrder
                        ? 'Buka Chat & VC dengan lawan bicara'
                        : 'Chat & VC terkunci — butuh order aktif antara Customer & Driver'
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Chat & VC</span>
                    {unreadMessages > 0 && hasActiveCustomerDriverOrder && (
                      <span className="px-1.5 py-0.5 text-[10px] bg-white text-teal-700 rounded-md font-extrabold tabular-nums">
                        {unreadMessages}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </header>

            {/* Main Content */}
            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5">
              {/* Tombol Setting Suara & Getar di Pojok Kanan Atas (Halaman Customer & Driver) */}
              {(activeRole === AppRole.CUSTOMER ||
                activeRole === AppRole.DRIVER) && (
                <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
                  <button
                    type="button"
                    onClick={handleToggleSound}
                    aria-pressed={soundEnabled}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      soundEnabled
                        ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <VolumeX className="w-4 h-4 shrink-0" />
                    )}
                    <span>{soundEnabled ? 'SUARA ON' : 'SUARA OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleVibrate}
                    aria-pressed={vibrateEnabled}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      vibrateEnabled
                        ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>{vibrateEnabled ? 'GETAR ON' : 'GETAR OFF'}</span>
                  </button>
                </div>
              )}

              {activeRole === AppRole.CUSTOMER && (
                <CustomerView
                  activeSubTab={customerSubTab}
                  onChangeSubTab={setCustomerSubTab}
                  warungs={warungs}
                  menuItems={menuItems}
                  pickupLocation={pickupLocation}
                  dropoffLocation={dropoffLocation}
                  driver={driver}
                  hasAnyOnlineDriver={hasAnyOnlineDriver}
                  onlineDrivers={publicDriverLocations}
                  driverToWarungKm={driverToWarungKm}
                  driverToCustomerKm={driverToCustomerKm}
                  cart={cart}
                  activeOrder={activeOrder}
                  hasActiveOrder={hasActiveCustomerDriverOrder}
                  customerHistory={customerHistory}
                  routePath={activeOrder ? activeOrderRoutePath : routePath}
                  routeDistanceKm={routeDistanceKm}
                  routeEtaMinutes={routeEtaMinutes}
                  serverDeliveryFeeEstimate={serverDeliveryFeeEstimate}
                  isCalculatingRoute={
                    activeOrder
                      ? isCalculatingActiveOrderRoute
                      : isCalculatingRoute
                  }
                  routeError={activeOrder ? activeOrderRouteError : routeError}
                  isDropoffPinLocked={isDropoffPinLocked}
                  dropoffFixUsedCount={dropoffFixUsedCount}
                  isDropoffPinPermanentlyLocked={isDropoffPinPermanentlyLocked}
                  unreadMessages={unreadMessages}
                  customerName={customerName}
                  customerPhone={customerPhone}
                  customerEmail={customerEmail}
                  onChangeCustomerName={handleChangeCustomerName}
                  onChangeCustomerPhone={setCustomerPhone}
                  onChangeCustomerEmail={handleChangeCustomerEmail}
                  onSaveCustomerProfile={handleSaveCustomerProfile}
                  onCompleteOrderByCustomer={(orderId) =>
                    void handleCompleteOrderByCustomer(orderId)
                  }
                  onChangePickup={handleChangePickup}
                  onChangeDropoff={setDropoffLocation}
                  onLockDropoffPin={handleLockDropoffPin}
                  onRequestFixDropoffOnce={handleRequestFixDropoffOnce}
                  onAddToCart={handleAddToCart}
                  onSelectMenuFromBook={handleSelectMenuFromBook}
                  onUpdateCartItemNotes={handleUpdateCartItemNotes}
                  onUpdateCartItemPrice={handleUpdateCartItemPrice}
                  onUpdateOrderItemPrice={(orderId, foodId, manualPrice) =>
                    handleUpdateOrderItemPrice(
                      orderId,
                      foodId,
                      manualPrice,
                      'customer',
                    )
                  }
                  onUpdateQuantity={handleUpdateQuantity}
                  onRemoveFromCart={handleRemoveFromCart}
                  onClearCart={handleClearCart}
                  onPlaceOrder={() => void handlePlaceOrder()}
                  onReorderFromHistory={handleReorderFromHistory}
                  onOpenReceipt={(order) => {
                    setReceiptFallbackOrder(order);
                    setReceiptOrderId(order.id);
                  }}
                  onSubmitRating={(id, s, r) => void handleSubmitRating(id, s, r)}
                  onOpenChat={openChat}
                  onOpenVideoCall={openVideoCall}
                  onOpenFullscreenGps={() => setIsFullscreenGpsOpen(true)}
                  onResetOrder={() => {
                    if (activeOrder) {
                      setDismissedOrderIds((prev) => ({
                        ...prev,
                        [activeOrder.id]: true,
                      }));
                    }
                    setPinnedOrderId(null);
                  }}
                  savedPickups={savedPickups}
                  savedFoodAddresses={savedFoodAddresses}
                  savedAddresses={savedAddresses}
                  onSaveLocationPoint={handleSaveLocationPoint}
                  onDeleteLocationPoint={handleDeleteLocationPoint}
                  patokanWarungDraft={patokanWarungDraft}
                  patokanAlamatDraft={patokanAlamatDraft}
                  onChangePatokanWarungDraft={setPatokanWarungDraft}
                  onChangePatokanAlamatDraft={setPatokanAlamatDraft}
                  selectedCheckoutPaymentMethod={selectedCheckoutPaymentMethod}
                  savedCheckoutPaymentMethod={savedCheckoutPaymentMethod}
                  onSelectCheckoutPaymentMethod={setSelectedCheckoutPaymentMethod}
                  onSaveCheckoutPaymentMethod={(method) => {
                    setSelectedCheckoutPaymentMethod(method);
                    setSavedCheckoutPaymentMethod(method);
                  }}
                  stepBanner={customerStepBanner}
                  onDismissStepBanner={() => setCustomerStepBanner(null)}
                  appInstallShareProps={appInstallShareProps}
                />
              )}

              {activeRole === AppRole.DRIVER && (
                <>
                  {adminSession ? (
                    <AdminDriverPanel
                      adminSession={adminSession}
                      registeredDrivers={registeredDrivers}
                      orders={mergedOrders}
                      driverFinanceProfiles={adminFinanceProfiles}
                      walletRequests={adminWalletRequests}
                      paymentNumbers={paymentNumbers}
                      topupProofs={adminTopupProofs}
                      adminActivities={adminActivities}
                      server2Photos={server2Photos}
                      onSavePaymentNumbers={handleSaveAdminPaymentNumbers}
                      onApproveDriver={handleApproveDriver}
                      onToggleWalletRequestApproval={
                        handleToggleAdminWalletRequestApproval
                      }
                      onLogoutAdmin={handleAdminLogout}
                      onAdminPinChanged={(msg) => {
                        if (currentUid) {
                          void pushNotificationInFirestore(
                            currentUid,
                            'Keamanan Admin',
                            msg,
                            formatNowTime(),
                            'driver',
                          );
                        }
                      }}
                      onSyncVerifiedResto={handleSyncVerifiedResto}
                    />
                  ) : activeDriverAccount ? (
                    <DriverView
                      driver={driver}
                      driverAccount={activeDriverAccount}
                      driverFinanceProfile={driverFinanceProfile}
                      driverWalletRequests={driverWalletRequests}
                      wallet={driverWallet}
                      driverHistory={driverHistory}
                      activeOrder={activeOrder}
                      dispatchInfo={activeOrderDispatchInfo}
                      pendingPriorityNotice={pendingPriorityNotice}
                      driverOrderError={driverOrderError}
                      onClearDriverOrderError={() => setDriverOrderError(null)}
                      pickupLocation={pickupLocation}
                      dropoffLocation={dropoffLocation}
                      routePath={activeOrder ? activeOrderRoutePath : routePath}
                      routeDistanceKm={routeDistanceKm}
                      routeEtaMinutes={routeEtaMinutes}
                      isCalculatingRoute={
                        activeOrder
                          ? isCalculatingActiveOrderRoute
                          : isCalculatingRoute
                      }
                      routeError={
                        activeOrder ? activeOrderRouteError : routeError
                      }
                      driverToWarungKm={driverToWarungKm}
                      driverToCustomerKm={driverToCustomerKm}
                      gpsError={driverGpsError}
                      unreadMessages={unreadMessages}
                      soundEnabled={soundEnabled}
                      vibrateEnabled={vibrateEnabled}
                      isTogglingOnline={isTogglingDriverOnline}
                      onToggleOnline={() => void handleToggleDriverOnline()}
                      onAcceptOrder={() => void handleAcceptOrder()}
                      onRejectOrder={() => void handleRejectOrder()}
                      onUpdateOrderStatus={(next, orderId) =>
                        handleUpdateOrderStatus(next, orderId)
                      }
                      onUpdateOrderItemPrice={(orderId, foodId, manualPrice) =>
                        handleUpdateOrderItemPrice(
                          orderId,
                          foodId,
                          manualPrice,
                          'driver',
                        )
                      }
                      onWithdrawBalance={(amt, bank, accNum) =>
                        void handleWithdrawBalance(amt, bank, accNum)
                      }
                      onSubmitWalletRequest={handleSubmitDriverWalletRequest}
                      onUpdateDriverPhotos={handleUpdateDriverPhotos}
                      onOpenReceipt={(order) => {
                        setReceiptFallbackOrder(order);
                        setReceiptOrderId(order.id);
                      }}
                      onOpenChat={openChat}
                      onOpenVideoCall={openVideoCall}
                      onOpenFullscreenGps={() => setIsFullscreenGpsOpen(true)}
                      onLogout={handleDriverLogout}
                      welcomeMessage={driverWelcomeMsg}
                      onDismissWelcome={() => setDriverWelcomeMsg(null)}
                      appInstallShareProps={appInstallShareProps}
                      paymentNumbers={paymentNumbers}
                      driverTopupProofs={driverTopupProofs}
                      onSubmitPackageTopupProof={handleSubmitPackageTopupProof}
                      driverWaitingOrders={driverDispatchSelection.waitingOrders}
                      driverOngoingOrders={driverDispatchSelection.ongoingOrders}
                      selectedPriorityOrderId={selectedPriorityOrderId}
                      onSelectPriorityOrder={setSelectedPriorityOrderId}
                      onAcceptSpecificOrder={(orderId) =>
                        void handleAcceptSpecificOrder(orderId)
                      }
                      onRejectSpecificOrder={(orderId) =>
                        void handleRejectSpecificOrder(orderId)
                      }
                    />
                  ) : (
                    <DriverAuthGate
                      onRegisterSuccess={handleDriverRegisterSuccess}
                      onLoginSuccess={handleDriverLoginSuccess}
                      onAdminLoginSuccess={handleAdminLoginSuccess}
                    />
                  )}
                </>
              )}

              {activeRole === AppRole.WARUNG && (
                <WarungView
                  warungs={warungs}
                  menuItems={menuItems}
                  incomingOrders={mergedOrders.filter(
                    (o) => o.status !== OrderStatus.DITOLAK,
                  )}
                  currentUid={currentUid}
                  isAdmin={Boolean(adminSession)}
                  onToggleWarungOpen={handleToggleWarungOpen}
                  onAddMenuItem={handleAddMenuItem}
                  onUpdateMenuItem={handleUpdateMenuItem}
                  onDeleteMenuItem={handleDeleteMenuItem}
                  onSyncVerifiedResto={handleSyncVerifiedResto}
                />
              )}
            </main>

            {/* Mobile Bottom Thumb Navigation (<= 56px within 15% cap) */}
            <nav
              aria-label="Navigasi Mobile"
              className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-14"
            >
              <button
                type="button"
                onClick={() => setActiveRole(AppRole.CUSTOMER)}
                className={`flex flex-col items-center justify-center text-[10px] font-bold cursor-pointer ${
                  activeRole === AppRole.CUSTOMER
                    ? 'text-teal-600'
                    : 'text-slate-500'
                }`}
              >
                <User className="w-4 h-4 mb-0.5" />
                <span>Customer</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveRole(AppRole.DRIVER)}
                className={`flex flex-col items-center justify-center text-[10px] font-bold cursor-pointer ${
                  activeRole === AppRole.DRIVER
                    ? 'text-teal-600'
                    : 'text-slate-500'
                }`}
              >
                <ShoppingBag className="w-4 h-4 mb-0.5" />
                <span>Driver</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveRole(AppRole.WARUNG)}
                className={`flex flex-col items-center justify-center text-[10px] font-bold cursor-pointer ${
                  activeRole === AppRole.WARUNG
                    ? 'text-teal-600'
                    : 'text-slate-500'
                }`}
              >
                <Store className="w-4 h-4 mb-0.5" />
                <span>Warung</span>
              </button>
              <button
                type="button"
                onClick={openChat}
                disabled={!hasActiveCustomerDriverOrder}
                className="flex flex-col items-center justify-center text-[10px] font-bold text-slate-600 hover:text-teal-600 disabled:text-slate-300 disabled:cursor-not-allowed cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 mb-0.5" />
                <span>Chat & VC</span>
              </button>
            </nav>

            {/* Fullscreen Rute Pengantaran Geoapify & OpenFreeMap + Profil Lengkap Driver */}
            <FullscreenGpsTrackerModal
              isOpen={isFullscreenGpsOpen}
              onClose={() => setIsFullscreenGpsOpen(false)}
              pickup={activeOrder?.pickupLocation ?? pickupLocation}
              dropoff={activeOrder?.dropoffLocation ?? dropoffLocation}
              routePath={activeOrder ? activeOrderRoutePath : routePath}
              routeDistanceKm={activeOrder?.distanceKm ?? routeDistanceKm}
              routeEtaMinutes={activeOrder?.etaMinutes ?? routeEtaMinutes}
              deliveryFeeEstimate={
                activeOrder?.deliveryFeeEstimate ?? serverDeliveryFeeEstimate
              }
              isCalculatingRoute={
                activeOrder
                  ? isCalculatingActiveOrderRoute
                  : isCalculatingRoute
              }
              routeError={activeOrder ? activeOrderRouteError : routeError}
              isCustomerPinLocked={
                Boolean(activeOrder) ||
                isDropoffPinLocked ||
                isDropoffPinPermanentlyLocked
              }
              driver={driver}
              activeOrder={activeOrder}
              hasActiveOrder={hasActiveCustomerDriverOrder}
              onOpenChat={openChat}
              onOpenVideoCall={openVideoCall}
            />

            {/* Struk / Nota Pesanan Digital */}
            <ReceiptModal
              order={receiptOrder}
              isOpen={Boolean(receiptOrderId || receiptFallbackOrder)}
              onClose={() => {
                setReceiptOrderId(null);
                setReceiptFallbackOrder(null);
              }}
            />

            {/* In-App Chat Modal (Real Firestore per active orderId) */}
            <InAppChatModal
              isOpen={isChatOpen}
              currentRole={
                activeRole === AppRole.WARUNG ? AppRole.CUSTOMER : activeRole
              }
              currentUid={currentUid}
              orderId={activeOrder?.id || ''}
              hasActiveOrder={hasActiveCustomerDriverOrder}
              counterpartName={
                activeRole === AppRole.DRIVER
                  ? activeOrder?.customerName || 'Customer MUBA DELIVERY FOOD'
                  : activeOrder?.driverFullName ||
                    activeOrder?.driverName ||
                    driver.name
              }
              messages={messages}
              onSendMessage={handleSendMessage}
              onSwitchToVideoCall={() => {
                if (!hasActiveCustomerDriverOrder) return;
                setIsChatOpen(false);
                setIsVideoCallOpen(true);
              }}
              onClose={() => setIsChatOpen(false)}
            />

            {/* In-App WebRTC P2P Video/Voice Call Modal */}
            <InAppVideoCallModal
              isOpen={isVideoCallOpen}
              currentRole={
                activeRole === AppRole.WARUNG ? AppRole.CUSTOMER : activeRole
              }
              currentUid={currentUid}
              order={activeOrder}
              hasActiveOrder={hasActiveCustomerDriverOrder}
              counterpartName={
                activeRole === AppRole.DRIVER
                  ? activeOrder?.customerName || 'Customer MUBA DELIVERY FOOD'
                  : activeOrder?.driverFullName ||
                    activeOrder?.driverName ||
                    driver.fullName ||
                    driver.name
              }
              localUserName={
                activeRole === AppRole.DRIVER
                  ? `${driver.fullName || driver.name} (Driver)`
                  : activeOrder?.customerName ||
                    customerName.trim() ||
                    'Customer MUBA DELIVERY FOOD'
              }
              activeCallSignal={activeCallSignal}
              autoAnswerOnOpen={autoAnswerCallOnOpen}
              onAutoAnswerHandled={() => setAutoAnswerCallOnOpen(false)}
              onConfirmOrderFromCall={handleConfirmOrderFromCall}
              onClose={() => setIsVideoCallOpen(false)}
            />

            {/* Incoming WebRTC Call Notification Banner */}
            {!isVideoCallOpen &&
              hasActiveCustomerDriverOrder &&
              activeOrder &&
              activeCallSignal &&
              activeCallSignal.status === 'ringing' &&
              activeCallSignal.calleeUid === currentUid && (
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-label="Panggilan Masuk WebRTC"
                  className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
                >
                  <div className="bg-white border-4 border-teal-600 rounded-3xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
                    <div className="w-16 h-16 rounded-full bg-teal-600 text-white flex items-center justify-center mx-auto animate-pulse">
                      <PhoneIncoming className="w-8 h-8" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold text-teal-700">
                        {activeCallSignal.callType === 'video'
                          ? 'VIDEO CALL MASUK'
                          : 'VOICE CALL MASUK'}
                      </p>
                      <h2 className="font-display text-xl font-extrabold text-slate-900">
                        {activeCallSignal.callerName}
                      </h2>
                      <p className="text-xs text-slate-600">
                        Order {activeOrder.id} · Panggilan langsung MUBA
                        DELIVERY FOOD
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          stopNotificationSound();
                          stopVibration();
                          setAutoAnswerCallOnOpen(true);
                          setIsChatOpen(false);
                          setIsVideoCallOpen(true);
                        }}
                        className="py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PhoneCall className="w-4 h-4" />
                        <span>Angkat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopNotificationSound();
                          stopVibration();
                          if (currentUid) {
                            void endOrderCallSignalInFirestore(
                              activeOrder.id,
                              activeCallSignal.id,
                              currentUid,
                            );
                          }
                        }}
                        className="py-3 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PhoneOff className="w-4 h-4" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

            {/* Popup Notifikasi Keras Customer & Driver */}
            {alertPopup && (
              <div
                role="alertdialog"
                aria-modal="true"
                className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => setAlertPopup(null)}
              >
                <div
                  className="relative bg-white border-4 border-teal-600 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-center"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setAlertPopup(null)}
                    aria-label="Tutup notifikasi"
                    className="absolute top-3.5 right-3.5 p-2 text-slate-400 hover:text-slate-800 rounded-xl cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center mx-auto shadow-md">
                    <BellRing className="w-8 h-8" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
                      {alertPopup.title}
                    </h2>
                    <p className="text-sm sm:text-base font-semibold text-slate-700">
                      {alertPopup.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAlertPopup(null)}
                    className="w-full py-3.5 px-5 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>OKE, MENGERTI</span>
                  </button>
                </div>
              </div>
            )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
