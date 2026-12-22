export enum AppRole {
  CUSTOMER = 'CUSTOMER',
  DRIVER = 'DRIVER',
  WARUNG = 'WARUNG',
  ADMIN = 'ADMIN',
}

export enum OrderStatus {
  MENUNGGU_DRIVER = 'MENUNGGU_DRIVER',
  DIPESAN = 'DIPESAN',
  MENUJU_RESTO = 'MENUJU_RESTO',
  SUDAH_DI_WARUNG = 'SUDAH_DI_WARUNG',
  SUDAH_AMBIL_PESANAN = 'SUDAH_AMBIL_PESANAN',
  DISIAPKAN = 'DISIAPKAN',
  SEDANG_DI_JALAN = 'SEDANG_DI_JALAN',
  DIANTAR = 'DIANTAR',
  SAMPAI = 'SAMPAI',
  PEMBAYARAN_BERHASIL = 'PEMBAYARAN_BERHASIL',
  SELESAI = 'SELESAI',
  DITOLAK = 'DITOLAK',
}

export enum FoodCategory {
  SEMUA = 'Semua',
  MAKANAN_BERAT = 'Makanan Berat',
  MIE_BAKSO = 'Mie & Bakso',
  MINUMAN = 'Minuman',
  CAMILAN = 'Camilan',
  SNACK = 'Snack',
  PAKET_HEMAT = 'Paket Hemat',
}

export type MenuBookFilter =
  | 'Semua'
  | 'Nasi Goreng'
  | 'Mie'
  | 'Bebakaran'
  | 'Sop & Soto'
  | 'Burger'
  | 'Rice Bowl'
  | 'Sate'
  | 'Menu Sharing'
  | 'Ayam'
  | 'Pindang'
  | 'Sayuran'
  | 'Pasta & Pizza'
  | 'Snack'
  | 'Sweet Milk Base'
  | 'Sparkling'
  | 'Hot & Ice Coffee'
  | 'Ice Coffee Base'
  | 'Special Blend'
  | 'Juices'
  | 'Tea'
  | 'Others'
  | 'MENU FRIED CHICKEN'
  | 'MENU LAINNYA';

export type MenuBookRestoFilter =
  | 'Semua Resto'
  | 'Amoeba Resto & Coffee'
  | 'Infinity Chicken';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface LocationPoint {
  id?: string;
  name: string;
  address: string;
  coords: LatLng;
  landmark?: string;
}

export interface WarungInfo {
  id: string;
  name: string;
  address: string;
  coords: LatLng;
  category?: string;
  categoryLabel?: string;
  isOpen: boolean;
  isVerified?: boolean;
  rating: number;
  reviewCount: number;
  prepMinutes?: number;
  ownerUid?: string;
  phone?: string;
  landmark?: string;
  bannerPhotoUrl?: string;
  services?: string;
}

export interface FoodItem {
  id: string;
  warungId: string;
  name: string;
  restaurantName: string;
  restaurantAddress: string;
  restaurantCoords: LatLng;
  restaurantPhone?: string;
  restaurantIg?: string;
  category: FoodCategory;
  bookChapter?: string;
  bookFilter?: Exclude<MenuBookFilter, 'Semua'>;
  bookFilters?: Exclude<MenuBookFilter, 'Semua'>[];
  bookResto?: Exclude<MenuBookRestoFilter, 'Semua Resto'>;
  orderIndex?: number;
  price: number;
  stock: number;
  prepTimeMinutes: number;
  rating: number;
  description: string;
  imageUrl: string;
  photoURL?: string;
  merchantName?: string;
  merchantAddress?: string;
  merchantWA?: string;
  isAvailable?: boolean;
  isPopular?: boolean;
  isCustom?: boolean;
  priceStatus?: ItemPriceStatus;
  priceNote?: string;
  ownerUid?: string;
}

export type ItemPriceStatus = 'FIXED' | 'MANUAL' | 'MENYUSUL' | 'MANUAL_DRIVER';

export interface CartItem {
  food: FoodItem;
  quantity: number;
  notes?: string;
}

export interface DriverProfile {
  id?: string;
  uid?: string;
  name: string;
  fullName?: string;
  vehicleLabel?: string;
  vehicleName?: string;
  vehicleColor?: string;
  plateNumber: string;
  phone?: string;
  birthPlace?: string;
  birthDate?: string;
  email?: string;
  photoUrl?: string;
  motorPhotoUrl?: string;
  rating: number;
  isOnline: boolean;
  hasRealGps?: boolean;
  accuracyMeters?: number | null;
  lastGpsAt?: string;
  location: LatLng;
  status?: 'aktif' | 'nonaktif';
  isApproved?: boolean;
}

export interface DriverWallet {
  balance: number;
  todayEarnings: number;
  weekEarnings: number;
  totalDelivered: number;
  lastWithdrawal?: {
    amount: number;
    bankName: string;
    accountNumber: string;
    timestamp: string;
  };
}

export interface RegisteredDriverAccount {
  id: string;
  uid: string;
  nama?: string;
  noHp?: string;
  fullName: string;
  birthPlace: string;
  birthDate: string;
  email: string;
  phone: string;
  normalizedPhone: string;
  vehicleName: string;
  vehicleColor: string;
  plateNumber: string;
  motorPhotoUrl: string;
  selfiePhotoUrl: string;
  simCPhotoUrl?: string;
  fotoSelfieId?: string;
  fotoSimId?: string;
  fotoMotorId?: string;
  fotoQrisId?: string;
  fotoSelfieGudang?: 'gudang2';
  pinHash?: string;
  rememberLogin: boolean;
  role: 'driver';
  status: 'aktif' | 'online' | 'offline' | 'disetujui';
  isApproved: boolean;
  isEnabled?: boolean;
  isOnline: boolean;
  goOnline?: boolean;
  isAvailable?: boolean;
  rating: number;
  walletBalance: number;
  todayEarnings: number;
  weekEarnings: number;
  totalDelivered: number;
  lastWithdrawalAmount?: number;
  lastWithdrawalBank?: string;
  lastWithdrawalAccount?: string;
  lastWithdrawalAt?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  activePackage?: DriverPackageId | '';
  paketAktif?: DriverPackageId | '';
  packageStatus?: 'none' | 'pending' | 'active' | 'rejected' | 'expired';
  packageActivatedAtMs?: number;
  packageExpiredAtMs?: number;
  goOnlineUnlocked?: boolean;
  goOnlineExpiresAt?: number;
  adminApprovedAt?: number;
  adminApprovedBy?: string;
  driverQrisImageUrl?: string;
  driverQrisOwnerName?: string;
  driverQrisUpdatedAt?: string;
  danaNumber?: string;
  danaOwnerName?: string;
  danaUpdatedAt?: string;
  ovoNumber?: string;
  ovoOwnerName?: string;
  ovoUpdatedAt?: string;
  gopayNumber?: string;
  gopayOwnerName?: string;
  gopayUpdatedAt?: string;
  shopeepayNumber?: string;
  shopeepayOwnerName?: string;
  shopeepayUpdatedAt?: string;
  linkajaNumber?: string;
  linkajaOwnerName?: string;
  linkajaUpdatedAt?: string;
  kasproNumber?: string;
  kasproOwnerName?: string;
  kasproUpdatedAt?: string;
  sakukuNumber?: string;
  sakukuOwnerName?: string;
  sakukuUpdatedAt?: string;
  dokuNumber?: string;
  dokuOwnerName?: string;
  dokuUpdatedAt?: string;
  isakuNumber?: string;
  isakuOwnerName?: string;
  isakuUpdatedAt?: string;
  jagoNumber?: string;
  jagoOwnerName?: string;
  jagoUpdatedAt?: string;
  brimoNumber?: string;
  brimoOwnerName?: string;
  brimoUpdatedAt?: string;
  bcaNumber?: string;
  bcaOwnerName?: string;
  bcaUpdatedAt?: string;
  seabankNumber?: string;
  seabankOwnerName?: string;
  seabankUpdatedAt?: string;
  bluNumber?: string;
  bluOwnerName?: string;
  bluUpdatedAt?: string;
  bniNumber?: string;
  bniOwnerName?: string;
  bniUpdatedAt?: string;
  mandiriNumber?: string;
  mandiriOwnerName?: string;
  mandiriUpdatedAt?: string;
  bsiNumber?: string;
  bsiOwnerName?: string;
  bsiUpdatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicDriverLocationDoc {
  uid: string;
  fullName: string;
  vehicleName: string;
  vehicleColor: string;
  plateNumber: string;
  selfiePhotoUrl: string;
  motorPhotoUrl: string;
  phone: string;
  birthPlace: string;
  birthDate: string;
  email: string;
  rating: number;
  isOnline: boolean;
  isAvailable?: boolean;
  lat: number;
  lng: number;
  accuracy: number;
  updatedAtLabel: string;
}

export interface OrderDispatchInfo {
  driverToRestoKm: number;
  restoToCustomerKm: number;
  totalKm: number;
  priorityTier: 1 | 2 | 3;
  priorityLabel: string;
  notificationLine: string;
  isEligibleNow: boolean;
  blockedByMaxDistance: boolean;
  waitRemainingSec: number;
  isClosestDriver: boolean;
}

export interface AdminAuthSession {
  uid: string;
  email: string;
  rememberMe: boolean;
  loggedInAt: string;
}

export interface SecondFirestorePhotoRecord {
  id: string;
  referenceUrl: string;
  userId: string;
  userType: 'driver' | 'customer';
  photoType: 'selfie' | 'motor' | 'simc' | 'ktp' | 'bukti_bayar' | 'qris' | 'profil';
  base64: string;
  createdAtMs: number;
  createdAtLabel: string;
}

export interface AppNotification {
  id: string;
  recipientUid?: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  category: 'order' | 'promo' | 'warung' | 'driver';
}

export interface ChatMessage {
  id: string;
  senderUid?: string;
  senderRole: AppRole;
  senderName: string;
  text: string;
  timestamp: string;
  quickReplyTag?: string;
}

export interface ActiveOrder {
  id: string;
  orderId?: string;
  customerUid?: string;
  customerId?: string;
  customerName: string;
  customerNama?: string;
  customerPhone?: string;
  customerEmail?: string;
  warungId: string;
  pickupLocation: LocationPoint;
  dropoffLocation: LocationPoint;
  restoLat?: number;
  restoLng?: number;
  customerLat?: number;
  customerLng?: number;
  items: CartItem[];
  subtotal: number;
  deliveryFeeEstimate: number;
  discountAmount?: number;
  totalEstimate: number;
  totalHarga?: number;
  ongkir?: number;
  distanceKm: number;
  jarak?: number;
  etaMinutes: number;
  paymentMethod?: string;
  paymentMethodLabel?: string;
  paymentMethodSavedAt?: string;
  metodeBayar?: string;
  paymentConfirmed?: boolean;
  paidAtLabel?: string;
  acceptedAtLabel?: string;
  createdAtMs?: number;
  status: OrderStatus;
  tampilDiCustomer?: boolean;
  masukRiwayatDriver?: boolean;
  driverUid?: string;
  driverId?: string;
  driverAccepted?: boolean;
  driverName: string;
  driverNama?: string;
  driverFullName?: string;
  driverVehicleName?: string;
  driverVehicleColor?: string;
  driverPlate: string;
  driverPhone?: string;
  driverPhotoUrl?: string;
  driverMotorPhotoUrl?: string;
  driverBirthPlace?: string;
  driverBirthDate?: string;
  driverEmail?: string;
  driverRating?: number;
  driverNotes?: string;
  rejectedReason?: string;
  alasanTolak?: string;
  createdAt: string;
  dateLabel: string;
  updatedAtLabel?: string;
  customerRating?: number;
  customerReview?: string;
  patokanWarungDetail?: string;
  patokanWarungDetailUpdatedAt?: string;
  patokanAlamatPemesananDetail?: string;
  patokanAlamatPemesananDetailUpdatedAt?: string;
  priorityOnly?: boolean;
  priorityExpiresAtMs?: number;
  dispatchMode?: 'NORMAL' | 'PRIORITAS_ONLY';
  targetPriorityUids?: string[];
}

export type MapPinTarget = 'pickup' | 'dropoff' | null;

export interface ActiveCallSession {
  callerName: string;
  calleeName: string;
  callerRole: AppRole;
  status: 'ringing' | 'connected';
  startedAt: string;
}

export interface OrderCallSignal {
  id: string;
  orderId: string;
  callSessionId: string;
  callerUid: string;
  callerRole: 'CUSTOMER' | 'DRIVER';
  callerName: string;
  calleeUid: string;
  callType: 'video' | 'voice';
  status: 'ringing' | 'connected' | 'ended';
  offerType: string;
  offerSdp: string;
  callerCandidatesJson: string;
  answerType: string;
  answerSdp: string;
  calleeCandidatesJson: string;
  endedByUid: string;
}

export interface AppShareConfig {
  id: string;
  canonicalUrl: string;
  publicShareUrl: string;
  socialShareUrl: string;
  publicLinkLabel: string;
  socialLinkLabel: string;
  promoTemplate: string;
  publicShareCount: number;
  socialShareCount: number;
  pwaInstallCount: number;
}

export interface AppShareEvent {
  id: string;
  uid: string;
  userRole: 'CUSTOMER' | 'DRIVER';
  userName: string;
  eventType: 'pwa_install' | 'public_share' | 'social_share';
  channel: string;
  sharedUrl: string;
  promoText: string;
}

export interface DriverFinanceProfile {
  driverUid: string;
  fullName: string;
  phone: string;
  email: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  ewalletName: string;
  ewalletNumber: string;
  ewalletHolder: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DriverWalletRequest {
  id: string;
  driverUid: string;
  driverName: string;
  driverPhone: string;
  driverEmail: string;
  type: 'topup' | 'withdraw';
  amount: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  ewalletName: string;
  ewalletNumber: string;
  ewalletHolder: string;
  status: 'pending' | 'approved';
  balanceApplied: boolean;
  approvedByUid: string;
  approvedAtMs: number;
  approvedAtLabel: string;
  createdAtLabel: string;
  createdAt?: string;
  updatedAt?: string;
}

export type DriverPackageId = 'GEMINI' | 'HEMAT' | 'MUBA' | 'PRIORITAS';

export type AdminPaymentMethodId =
  | 'DANA'
  | 'OVO'
  | 'SHOPEEPAY'
  | 'KASPRO'
  | 'BRI'
  | 'BCA'
  | 'MANDIRI'
  | 'SUMSEL_BABEL'
  | 'BNI'
  | 'BSI'
  | 'JAGO';

export interface DriverPackageOption {
  id: DriverPackageId;
  name: string;
  priceRp: number;
  durationLabel: string;
  durationHours: number;
  tagline: string;
  benefits: string[];
  isPriority?: boolean;
}

export interface PaymentNumbersSettings {
  id: string;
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
  updatedByUid: string;
  updatedAtLabel: string;
}

export type DriverTopupProofStatus =
  | 'MENUNGGU_PERSETUJUAN_ADMIN'
  | 'DISETUJUI'
  | 'DITOLAK';

export interface DriverTopupProof {
  id: string;
  driverUid: string;
  driverName: string;
  driverPhone: string;
  driverPlate: string;
  packageId: DriverPackageId;
  packageName: string;
  packagePrice: number;
  durationHours: number;
  paymentMethod: AdminPaymentMethodId;
  targetNumberSnapshot: string;
  proofUrl: string;
  proofStoragePath: string;
  proofFileName: string;
  proofMimeType: string;
  status: DriverTopupProofStatus;
  adminNote: string;
  reviewedByUid: string;
  reviewedAtMs: number;
  reviewedAtLabel: string;
  createdAtMs: number;
  createdAtLabel: string;
}

export interface AdminActivityLog {
  id: string;
  type:
    | 'ORDER_CREATED'
    | 'TOPUP_PROOF_UPLOADED'
    | 'TOPUP_APPROVED'
    | 'TOPUP_REJECTED'
    | 'PAYMENT_NUMBERS_UPDATED';
  actorUid: string;
  actorName: string;
  title: string;
  description: string;
  relatedOrderId?: string;
  relatedProofId?: string;
  createdAtMs: number;
  createdAtLabel: string;
}

export interface GuideBookContent {
  id: string;
  title: string;
  coverImageUrl: string;
  contentText: string;
  updatedAt?: string;
}
