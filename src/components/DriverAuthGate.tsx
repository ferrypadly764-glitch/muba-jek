import React, {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpCircle,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Motorbike,
  Phone,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  ADMIN_PAYMENT_METHODS,
  DRIVER_PACKAGE_CATALOG,
  getPackageOptionById,
  isDriverPackageUnlocked,
  loginAdmin,
  loginDriverWithFirebase,
  normalizePhoneNumber,
  registerDriverWithFirebase,
  updateAdminPinInFirestore,
} from '../services/firebaseService';
import {
  ActiveOrder,
  AdminActivityLog,
  AdminAuthSession,
  AdminPaymentMethodId,
  DriverFinanceProfile,
  DriverPackageId,
  DriverTopupProof,
  DriverWalletRequest,
  OrderStatus,
  PaymentNumbersSettings,
  RegisteredDriverAccount,
  SecondFirestorePhotoRecord,
} from '../types/muba';
import {
  EWALLET_CATALOG,
  EwalletBadgeLogo,
  INDONESIAN_BANK_LIST,
} from './FinancialLogoCatalog';
import {MUBA_LOGO_SRC} from './MubaLogo';
import {ResolvedPhotoImg} from './ResolvedPhotoImg';

export {normalizePhoneNumber};

type GateScreen = 'gate' | 'register' | 'login' | 'admin_login';

interface DriverAuthGateProps {
  onRegisterSuccess: (
    newAccount: RegisteredDriverAccount,
    uploadFailures: string[],
  ) => void;
  onLoginSuccess: (account: RegisteredDriverAccount) => void;
  onAdminLoginSuccess: (session: AdminAuthSession) => void;
}

export const DriverAuthGate: React.FC<DriverAuthGateProps> = ({
  onRegisterSuccess,
  onLoginSuccess,
  onAdminLoginSuccess,
}) => {
  const [screen, setScreen] = useState<GateScreen>('gate');

  // --- STATE DAFTAR DRIVER ---
  const [fullName, setFullName] = useState('');
  const [birthPlace, setBirthPlace] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleName, setVehicleName] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [plateNumber, setPlateNumber] = useState('');

  const [motorFile, setMotorFile] = useState<File | null>(null);
  const [simCFile, setSimCFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [motorPreviewUrl, setMotorPreviewUrl] = useState('');
  const [simCPreviewUrl, setSimCPreviewUrl] = useState('');
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState('');

  const [regPin, setRegPin] = useState('');
  const [regConfirmPin, setRegConfirmPin] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);
  const [showRegConfirmPin, setShowRegConfirmPin] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  // --- STATE DATA KEUANGAN DRIVER (BANK / E-WALLET) ---
  const [financeDrawerOpen, setFinanceDrawerOpen] = useState(false);
  const [showBankPanel, setShowBankPanel] = useState(false);
  const [showEwalletPanel, setShowEwalletPanel] = useState(false);
  const [bankSearchQuery, setBankSearchQuery] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [ewalletName, setEwalletName] = useState('');
  const [ewalletNumber, setEwalletNumber] = useState('');
  const [ewalletHolder, setEwalletHolder] = useState('');

  // --- STATE LOGIN DRIVER ---
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [loginConfirmPin, setLoginConfirmPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);
  const [showLoginConfirmPin, setShowLoginConfirmPin] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // --- STATE LOGIN ADMIN TERPADU ---
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPinInput, setAdminPinInput] = useState('');
  const [showAdminPin, setShowAdminPin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [isAdminLoggingIn, setIsAdminLoggingIn] = useState(false);

  useEffect(() => {
    return () => {
      if (motorPreviewUrl) URL.revokeObjectURL(motorPreviewUrl);
    };
  }, [motorPreviewUrl]);

  useEffect(() => {
    return () => {
      if (simCPreviewUrl) URL.revokeObjectURL(simCPreviewUrl);
    };
  }, [simCPreviewUrl]);

  useEffect(() => {
    return () => {
      if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
    };
  }, [selfiePreviewUrl]);

  const handlePhotoSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'motor' | 'simc' | 'selfie',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRegError(null);
    const preview = URL.createObjectURL(file);
    if (target === 'motor') {
      setMotorFile(file);
      setMotorPreviewUrl(preview);
    }
    if (target === 'simc') {
      setSimCFile(file);
      setSimCPreviewUrl(preview);
    }
    if (target === 'selfie') {
      setSelfieFile(file);
      setSelfiePreviewUrl(preview);
    }
  };

  const regPinMismatch =
    regConfirmPin.length > 0 && regPin !== regConfirmPin;
  const loginPinMismatch =
    loginConfirmPin.length > 0 && loginPin !== loginConfirmPin;

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegistering) return;
    setRegError(null);

    if (!fullName.trim()) {
      setRegError('Nama Lengkap (sesuai KTP) wajib diisi.');
      return;
    }
    if (!birthPlace.trim() || !birthDate) {
      setRegError('Tempat dan Tanggal Lahir (sesuai KTP) wajib diisi.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setRegError('Email Aktif wajib diisi dengan format yang benar.');
      return;
    }
    const normalized = normalizePhoneNumber(phone);
    if (!normalized || normalized.length < 9) {
      setRegError('No. HP / WA Aktif wajib diisi dengan nomor yang benar.');
      return;
    }
    if (!vehicleName.trim()) {
      setRegError('Nama Motor wajib diisi (contoh: Honda Beat, Yamaha NMAX).');
      return;
    }
    if (!vehicleColor.trim()) {
      setRegError('Warna Motor wajib diisi.');
      return;
    }
    if (!plateNumber.trim()) {
      setRegError('Nomor Plat Motor wajib diisi (contoh: BG 1234 XY).');
      return;
    }

    const hasStartedBank = Boolean(
      bankName.trim() || bankAccountNumber.trim() || bankAccountHolder.trim(),
    );
    const hasCompleteBank = Boolean(
      bankName.trim() && bankAccountNumber.trim() && bankAccountHolder.trim(),
    );
    const hasStartedEwallet = Boolean(
      ewalletName.trim() || ewalletNumber.trim() || ewalletHolder.trim(),
    );
    const hasCompleteEwallet = Boolean(
      ewalletName.trim() && ewalletNumber.trim() && ewalletHolder.trim(),
    );

    if (hasStartedBank && !hasCompleteBank) {
      setFinanceDrawerOpen(true);
      setShowBankPanel(true);
      setRegError(
        'Lengkapi Nama Bank, NO. REK. BANK, dan ATAS NAMA PEMILIK BANK.',
      );
      return;
    }
    if (hasStartedEwallet && !hasCompleteEwallet) {
      setFinanceDrawerOpen(true);
      setShowEwalletPanel(true);
      setRegError(
        'Lengkapi pilihan E-Wallet, NOMOR E-WALLET, dan ATAS NAMA PEMILIK E-WALLET.',
      );
      return;
    }
    if (!hasCompleteBank && !hasCompleteEwallet) {
      setFinanceDrawerOpen(true);
      setRegError(
        'Silahkan isi salah satu Data keuangan kamu (PILIH NAMA BANK atau PILIH E-WALLET) secara lengkap.',
      );
      return;
    }

    if (!/^\d{6}$/.test(regPin)) {
      setRegError('Buat PIN Baru wajib tepat 6 angka.');
      return;
    }
    if (regPin !== regConfirmPin) {
      setRegError('PIN tidak sama. Periksa ulang PIN Baru dan Ulangi PIN Baru.');
      return;
    }

    setIsRegistering(true);
    try {
      const {account, uploadFailures} = await registerDriverWithFirebase({
        fullName,
        birthPlace,
        birthDate,
        email,
        phone,
        vehicleName,
        vehicleColor,
        plateNumber,
        pin: regPin,
        bankName,
        bankAccountNumber,
        bankAccountHolder,
        ewalletName,
        ewalletNumber,
        ewalletHolder,
        motorFile,
        selfieFile,
        simCFile,
      });
      onRegisterSuccess(account, uploadFailures);
    } catch (err) {
      setRegError(
        err instanceof Error
          ? err.message
          : 'Gagal mendaftar akun Driver ke Firebase.',
      );
    } finally {
      setIsRegistering(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setLoginError(null);

    const normalized = normalizePhoneNumber(loginPhone);
    if (!normalized || normalized.length < 9) {
      setLoginError('Masukkan Nomor HP / WA Aktif terlebih dahulu.');
      return;
    }
    if (!/^\d{6}$/.test(loginPin)) {
      setLoginError('PIN wajib diisi tepat 6 angka.');
      return;
    }
    if (loginPin !== loginConfirmPin) {
      setLoginError('PIN tidak sama. Pastikan kedua kolom PIN cocok.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const account = await loginDriverWithFirebase(loginPhone, loginPin);
      onLoginSuccess(account);
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk ke akun Driver Firebase.',
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdminLoggingIn) return;
    setAdminError(null);

    if (!adminEmail.trim() || !adminEmail.includes('@')) {
      setAdminError('Masukkan Email Admin yang valid.');
      return;
    }
    if (!adminPinInput.trim()) {
      setAdminError('Masukkan PIN atau Password Admin.');
      return;
    }

    setIsAdminLoggingIn(true);
    try {
      const session = await loginAdmin(adminEmail, adminPinInput);
      onAdminLoginSuccess(session);
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'PIN / Password Admin salah atau gagal login Firebase Admin.',
      );
    } finally {
      setIsAdminLoggingIn(false);
    }
  };

  // ==================== TAMPILAN 1: GERBANG 3 BALOK BESAR ====================
  if (screen === 'gate') {
    return (
      <div className="min-h-[calc(100vh-8.5rem)] flex flex-col justify-between pb-20 sm:pb-8">
        <div className="mb-6 flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <img
            src={MUBA_LOGO_SRC}
            alt="Logo Resmi MUBA DELIVERY FOOD"
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-contain border-2 border-teal-500 bg-white p-1 shadow-md shrink-0"
          />
          <div>
            <p className="text-xs font-bold text-teal-700 uppercase tracking-wider">
              Gerbang Akses Driver MUBA DELIVERY FOOD
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
              Pilih Akses Masuk Halaman Driver
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Terhubung langsung ke Firebase Auth &amp; Firestore. Daftar 1x
              langsung aktif, dan login tersimpan otomatis.
            </p>
          </div>
        </div>

        <div className="flex-1 grid grid-rows-3 gap-4 min-h-[440px]">
          <button
            type="button"
            onClick={() => setScreen('register')}
            className="w-full h-full min-h-[132px] bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white rounded-3xl p-6 sm:p-7 shadow-md transition-all flex items-center justify-between gap-6 text-left cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-teal-100 block">
                Driver Baru MUBA DELIVERY FOOD
              </span>
              <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight block">
                DAFTAR
              </span>
              <span className="text-xs sm:text-sm text-teal-50 block">
                Daftar pakai No HP/WA + PIN 6 angka, langsung aktif tanpa OTP
              </span>
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <UserPlus className="w-9 h-9 sm:w-11 sm:h-11 text-white" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setScreen('login')}
            className="w-full h-full min-h-[132px] bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white rounded-3xl p-6 sm:p-7 shadow-md transition-all flex items-center justify-between gap-6 text-left cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-teal-100 block">
                Sudah Punya Akun Driver
              </span>
              <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight block">
                LOGIN
              </span>
              <span className="text-xs sm:text-sm text-teal-50 block">
                Masuk pakai Nomor HP / WA Aktif dan PIN 6 angka
              </span>
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <LogIn className="w-9 h-9 sm:w-11 sm:h-11 text-white" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setScreen('admin_login')}
            className="w-full h-full min-h-[132px] bg-teal-800 hover:bg-teal-900 active:scale-[0.99] text-white rounded-3xl p-6 sm:p-7 shadow-md border-2 border-teal-400/50 transition-all flex items-center justify-between gap-6 text-left cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-teal-100 block">
                Pengelola Utama (Data Driver &amp; Gudang Foto 2)
              </span>
              <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight block">
                ADMIN
              </span>
              <span className="text-xs sm:text-sm text-teal-50 block">
                Kelola 11 rekening Admin, verifikasi 5 foto Driver, ACC paket &amp;
                Go Online
              </span>
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-9 h-9 sm:w-11 sm:h-11 text-white" />
            </div>
          </button>
        </div>
      </div>
    );
  }

  // ==================== TAMPILAN 2: FORM DAFTAR DRIVER (12 KOLOM) ====================
  if (screen === 'register') {
    return (
      <div className="max-w-3xl mx-auto pb-24 sm:pb-12">
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setScreen('gate')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-teal-600" />
            <span>Kembali ke Pilihan Gerbang</span>
          </button>
        </div>

        <form
          onSubmit={(e) => void handleRegisterSubmit(e)}
          className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-sm space-y-6"
        >
          <div className="pb-4 border-b border-slate-100 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src={MUBA_LOGO_SRC}
                alt="Logo Resmi MUBA DELIVERY FOOD"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-contain border-2 border-teal-500 bg-white p-1 shadow-sm shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-teal-700">
                  Pendaftaran Driver MUBA DELIVERY FOOD
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                  Formulir Daftar Driver Baru
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tanpa OTP — data tersimpan real-time di Firestore &amp; akun
                  langsung AKTIF.
                </p>
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <UserPlus className="w-6 h-6" />
            </div>
          </div>

          {regError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-800 text-xs sm:text-sm font-semibold">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <span>{regError}</span>
            </div>
          )}

          {/* 1. Nama Lengkap */}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-900">
              1. Nama Lengkap (sesuai KTP) <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>

          {/* 2. Tempat / Tanggal Lahir */}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-900">
              2. Tempat / Tanggal Lahir (sesuai KTP){' '}
              <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                placeholder="Tempat Lahir (Contoh: Sekayu)"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
              />
              <div className="relative">
                <Calendar className="w-4 h-4 text-teal-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 3. Email & 4. No HP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                3. Email Aktif <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Contoh: budi.driver@gmail.com"
                  className="w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                4. No. HP / WA Aktif <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 5, 6, 7 Motor */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                5. Nama Motor <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Motorbike className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={vehicleName}
                  onChange={(e) => setVehicleName(e.target.value)}
                  placeholder="Honda Beat, Yamaha NMAX"
                  className="w-full pl-10 pr-3 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                6. Warna Motor <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={vehicleColor}
                onChange={(e) => setVehicleColor(e.target.value)}
                placeholder="Contoh: Hitam Putih"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                7. Nomor Plat Motor <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="Contoh: BG 1234 XY"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm uppercase text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 tabular-nums"
              />
            </div>
          </div>

          {/* 8, 9, 10 Foto Preview Lokal & Simpan Ringkas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  8. Pilih Foto Motor (Opsional)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Preview lokal &amp; simpan ringkas
                </p>
              </div>
              {motorPreviewUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-teal-200 bg-white">
                  <img
                    src={motorPreviewUrl}
                    alt="Preview Foto Motor"
                    className="w-full h-36 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMotorFile(null);
                      setMotorPreviewUrl('');
                    }}
                    aria-label="Hapus foto motor"
                    className="absolute top-2 right-2 p-1.5 bg-slate-900/75 text-white rounded-lg hover:bg-rose-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center h-36 border-2 border-dashed border-teal-300 hover:border-teal-600 bg-white rounded-xl cursor-pointer transition-colors p-3 text-center">
                  <ImagePlus className="w-7 h-7 text-teal-600 mb-1.5" />
                  <span className="text-xs font-bold text-teal-700">
                    Pilih / Foto Motor
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoSelect(e, 'motor')}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  9. Upload SIM C
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Opsional (boleh kosong)
                </p>
              </div>
              {simCPreviewUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-teal-200 bg-white">
                  <img
                    src={simCPreviewUrl}
                    alt="Preview Foto SIM C"
                    className="w-full h-36 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSimCFile(null);
                      setSimCPreviewUrl('');
                    }}
                    aria-label="Hapus foto SIM C"
                    className="absolute top-2 right-2 p-1.5 bg-slate-900/75 text-white rounded-lg hover:bg-rose-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center h-36 border-2 border-dashed border-slate-300 hover:border-teal-600 bg-white rounded-xl cursor-pointer transition-colors p-3 text-center">
                  <CreditCard className="w-7 h-7 text-slate-500 mb-1.5" />
                  <span className="text-xs font-bold text-slate-700">
                    Upload SIM C (Opsional)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoSelect(e, 'simc')}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  10. Pilih Foto Selfie (Opsional)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Preview lokal &amp; simpan ringkas
                </p>
              </div>
              {selfiePreviewUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-teal-200 bg-white">
                  <img
                    src={selfiePreviewUrl}
                    alt="Preview Foto Selfie Driver"
                    className="w-full h-36 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSelfieFile(null);
                      setSelfiePreviewUrl('');
                    }}
                    aria-label="Hapus foto selfie"
                    className="absolute top-2 right-2 p-1.5 bg-slate-900/75 text-white rounded-lg hover:bg-rose-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center h-36 border-2 border-dashed border-teal-300 hover:border-teal-600 bg-white rounded-xl cursor-pointer transition-colors p-3 text-center">
                  <Camera className="w-7 h-7 text-teal-600 mb-1.5" />
                  <span className="text-xs font-bold text-teal-700">
                    Pilih / Foto Selfie
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoSelect(e, 'selfie')}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* DATA KEUANGAN DRIVER (PILIH NAMA BANK / PILIH E-WALLET) */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <p className="text-sm font-extrabold text-slate-900">
              Silahkan isi salah satu Data keuangan kamu untuk keperluan transaksi
              online Muba Delivery Food
            </p>

            <button
              type="button"
              onClick={() => setFinanceDrawerOpen((prev) => !prev)}
              className="w-full px-4 py-3.5 bg-teal-50 hover:bg-teal-100 border-2 border-teal-400 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-sm font-extrabold text-teal-950">
                    Pilih Data Keuangan (Nama Bank / E-Wallet)
                  </span>
                  <span className="block text-xs text-teal-800 truncate">
                    {bankName && bankAccountNumber
                      ? `Bank: ${bankName} · ${bankAccountNumber}`
                      : ewalletName && ewalletNumber
                        ? `E-Wallet: ${ewalletName} · ${ewalletNumber}`
                        : 'Ketuk kolom ini untuk memilih Nama Bank atau E-Wallet'}
                  </span>
                </div>
              </div>
              {financeDrawerOpen ? (
                <ChevronUp className="w-5 h-5 text-teal-700 shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-teal-700 shrink-0" />
              )}
            </button>

            {financeDrawerOpen && (
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/80 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setShowBankPanel((prev) => !prev)}
                    className={`px-4 py-3.5 rounded-xl border-2 font-display font-extrabold text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      showBankPanel || (bankName && bankAccountNumber)
                        ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                        : 'bg-white text-slate-900 border-slate-300 hover:border-teal-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Building2 className="w-4 h-4 shrink-0" />
                      <span>1. PILIH NAMA BANK</span>
                    </span>
                    {showBankPanel ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowEwalletPanel((prev) => !prev)}
                    className={`px-4 py-3.5 rounded-xl border-2 font-display font-extrabold text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      showEwalletPanel || (ewalletName && ewalletNumber)
                        ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                        : 'bg-white text-slate-900 border-slate-300 hover:border-teal-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Wallet className="w-4 h-4 shrink-0" />
                      <span>2. PILIH E-WALLET</span>
                    </span>
                    {showEwalletPanel ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                </div>

                {/* PILIHAN 1: NAMA BANK */}
                {showBankPanel && (
                  <div className="bg-white border border-teal-200 rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <p className="text-xs font-extrabold text-teal-800 uppercase">
                        Data Rekening Bank Pemilik Driver
                      </p>
                      {bankName && (
                        <span className="text-xs font-extrabold text-emerald-700">
                          Terpilih: {bankName}
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-800">
                        Cari / Pilih Nama Bank
                      </label>
                      <input
                        type="text"
                        value={bankSearchQuery}
                        onChange={(e) => setBankSearchQuery(e.target.value)}
                        placeholder="Ketik nama bank (BRI, BCA, Sumsel Babel, Mandiri...)"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                      <div className="max-h-44 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1">
                        {INDONESIAN_BANK_LIST.filter((b) =>
                          b
                            .toLowerCase()
                            .includes(bankSearchQuery.trim().toLowerCase()),
                        ).map((bankItem) => {
                          const isSelected = bankName === bankItem;
                          return (
                            <button
                              key={bankItem}
                              type="button"
                              onClick={() => setBankName(bankItem)}
                              className={`px-2.5 py-2 rounded-xl border text-[11px] font-extrabold text-left transition-colors cursor-pointer flex items-center justify-between gap-1 ${
                                isSelected
                                  ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                                  : 'bg-slate-50 hover:bg-teal-50 text-slate-800 border-slate-200'
                              }`}
                            >
                              <span className="truncate">{bankItem}</span>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          NO. REK. BANK <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={bankAccountNumber}
                          onChange={(e) =>
                            setBankAccountNumber(
                              e.target.value.replace(/[^0-9\-\s]/g, ''),
                            )
                          }
                          placeholder="Masukkan nomor rekening bank"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          ATAS NAMA PEMILIK BANK{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={bankAccountHolder}
                          onChange={(e) => setBankAccountHolder(e.target.value)}
                          placeholder="Nama sesuai buku tabungan"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* PILIHAN 2: E-WALLET DENGAN LAMBANG & NAMA */}
                {showEwalletPanel && (
                  <div className="bg-white border border-teal-200 rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <p className="text-xs font-extrabold text-teal-800 uppercase">
                        Data E-Wallet Pemilik Driver (Lambang &amp; Nama)
                      </p>
                      {ewalletName && (
                        <span className="text-xs font-extrabold text-emerald-700">
                          Terpilih: {ewalletName}
                        </span>
                      )}
                    </div>

                    <div className="max-h-56 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 p-1">
                      {EWALLET_CATALOG.map((ew) => {
                        const isSelected = ewalletName === ew.name;
                        return (
                          <button
                            key={ew.id}
                            type="button"
                            onClick={() => setEwalletName(ew.name)}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                              isSelected
                                ? 'bg-teal-50 border-teal-600 ring-2 ring-teal-500/30 shadow-xs'
                                : 'bg-slate-50 hover:bg-white border-slate-200'
                            }`}
                          >
                            <EwalletBadgeLogo name={ew.name} size="sm" />
                            <div className="min-w-0 flex-1">
                              <span className="block text-xs font-extrabold text-slate-900 truncate">
                                {ew.name}
                              </span>
                              <span className="block text-[10px] text-slate-500 truncate">
                                {ew.subtitle}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          NOMOR E-WALLET{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          value={ewalletNumber}
                          onChange={(e) =>
                            setEwalletNumber(
                              e.target.value.replace(/[^0-9+\-\s]/g, ''),
                            )
                          }
                          placeholder="Contoh: 081234567890"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          ATAS NAMA PEMILIK E-WALLET{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={ewalletHolder}
                          onChange={(e) => setEwalletHolder(e.target.value)}
                          placeholder="Nama akun pemilik e-wallet"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 11 & 12 PIN */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                11. Buat PIN Baru (6 angka){' '}
                <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showRegPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={regPin}
                  onChange={(e) =>
                    setRegPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="6 angka PIN baru"
                  className="w-full pl-10 pr-12 py-3 bg-white border border-slate-300 rounded-xl text-sm font-bold tracking-widest text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPin((prev) => !prev)}
                  aria-label="Lihat atau sembunyikan PIN Baru"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-teal-700 cursor-pointer"
                >
                  {showRegPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                12. Ulangi PIN Baru <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showRegConfirmPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={regConfirmPin}
                  onChange={(e) =>
                    setRegConfirmPin(
                      e.target.value.replace(/\D/g, '').slice(0, 6),
                    )
                  }
                  placeholder="Ketik ulang 6 angka PIN"
                  className={`w-full pl-10 pr-12 py-3 bg-white border rounded-xl text-sm font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 tabular-nums ${
                    regPinMismatch
                      ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-teal-600 focus:ring-teal-500/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowRegConfirmPin((prev) => !prev)}
                  aria-label="Lihat atau sembunyikan Ulangi PIN Baru"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-teal-700 cursor-pointer"
                >
                  {showRegConfirmPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {regPinMismatch && (
                <p className="text-xs font-bold text-rose-600 flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>PIN tidak sama</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isRegistering}
            className="w-full py-4 px-6 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white font-display text-base sm:text-lg font-extrabold rounded-2xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            {isRegistering && <Loader2 className="w-5 h-5 animate-spin" />}
            <span>
              {isRegistering
                ? 'MENYIMPAN DATA DRIVER...'
                : 'DAFTAR SEKARANG'}
            </span>
          </button>
        </form>
      </div>
    );
  }

  // ==================== TAMPILAN 3: FORM LOGIN DRIVER ====================
  if (screen === 'login') {
    return (
      <div className="max-w-xl mx-auto pb-24 sm:pb-12">
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setScreen('gate')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-teal-600" />
            <span>Kembali ke Pilihan Gerbang</span>
          </button>
        </div>

        <form
          onSubmit={(e) => void handleLoginSubmit(e)}
          className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="pb-4 border-b border-slate-100 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src={MUBA_LOGO_SRC}
                alt="Logo Resmi MUBA DELIVERY FOOD"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-contain border-2 border-teal-500 bg-white p-1 shadow-sm shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-teal-700">
                  Masuk Akun Driver MUBA DELIVERY FOOD
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                  Login Driver
                </h2>
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <LogIn className="w-6 h-6" />
            </div>
          </div>

          {loginError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-800 text-xs sm:text-sm font-semibold">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-900">
              1. Masukkan Nomor HP / WA Aktif{' '}
              <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                required
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-900">
              2. Masukkan PIN (6 angka) <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showLoginPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                required
                value={loginPin}
                onChange={(e) =>
                  setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="Masukkan 6 angka PIN"
                className="w-full pl-10 pr-12 py-3 bg-white border border-slate-300 rounded-xl text-sm font-bold tracking-widest text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 tabular-nums"
              />
              <button
                type="button"
                onClick={() => setShowLoginPin((prev) => !prev)}
                aria-label="Lihat atau sembunyikan PIN"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-teal-700 cursor-pointer"
              >
                {showLoginPin ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-900">
              3. Ulangi PIN (6 angka) <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showLoginConfirmPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                required
                value={loginConfirmPin}
                onChange={(e) =>
                  setLoginConfirmPin(
                    e.target.value.replace(/\D/g, '').slice(0, 6),
                  )
                }
                placeholder="Ketik ulang 6 angka PIN"
                className={`w-full pl-10 pr-12 py-3 bg-white border rounded-xl text-sm font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 tabular-nums ${
                  loginPinMismatch
                    ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/20'
                    : 'border-slate-300 focus:border-teal-600 focus:ring-teal-500/20'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowLoginConfirmPin((prev) => !prev)}
                aria-label="Lihat atau sembunyikan Ulangi PIN"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-teal-700 cursor-pointer"
              >
                {showLoginConfirmPin ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {loginPinMismatch && (
              <p className="text-xs font-bold text-rose-600 flex items-center gap-1 mt-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>PIN tidak sama</span>
              </p>
            )}
          </div>

          <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-900">
            Sesi login Firebase tersimpan otomatis di perangkat ini sampai Anda
            menekan LOGOUT.
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-4 px-6 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white font-display text-base sm:text-lg font-extrabold rounded-2xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            {isLoggingIn && <Loader2 className="w-5 h-5 animate-spin" />}
            <span>{isLoggingIn ? 'MEMVERIFIKASI...' : 'MASUK'}</span>
          </button>

          <p className="text-center text-xs text-slate-500 pt-1">
            Belum terdaftar sebagai Driver?{' '}
            <button
              type="button"
              onClick={() => setScreen('register')}
              className="font-bold text-teal-700 hover:underline cursor-pointer"
            >
              Daftar di sini
            </button>
          </p>
        </form>
      </div>
    );
  }

  // ==================== TAMPILAN 4: FORM LOGIN ADMIN TERPADU ====================
  return (
    <div className="max-w-xl mx-auto pb-24 sm:pb-12">
      <div className="mb-4">
        <button
          type="button"
          onClick={() => setScreen('gate')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-teal-600" />
          <span>Kembali ke Pilihan Gerbang</span>
        </button>
      </div>

      <form
        onSubmit={(e) => void handleAdminSubmit(e)}
        className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5"
      >
        <div className="pb-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={MUBA_LOGO_SRC}
              alt="Logo Resmi MUBA DELIVERY FOOD"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-contain border-2 border-teal-500 bg-white p-1 shadow-sm shrink-0"
            />
            <div>
              <p className="text-xs font-bold text-teal-700">
                Akses Admin Terpadu (Server 1 &amp; Gudang Foto 2)
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                Login Admin MUBA DELIVERY FOOD
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Terhubung otomatis untuk akun Admin utama (`admins`) maupun
                Admin Server 2 (`admins_server2`).
              </p>
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>

        {adminError && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-800 text-xs sm:text-sm font-semibold">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <span>{adminError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-sm font-bold text-slate-900">
            1. Email Admin <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="Contoh: admin@mubadeliveryfood.app"
              className="w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-bold text-slate-900">
            2. PIN / Password Admin <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={showAdminPin ? 'text' : 'password'}
              required
              value={adminPinInput}
              onChange={(e) => setAdminPinInput(e.target.value)}
              placeholder="Masukkan PIN 6 angka atau Password Admin"
              className="w-full pl-10 pr-12 py-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
            />
            <button
              type="button"
              onClick={() => setShowAdminPin((prev) => !prev)}
              aria-label="Lihat atau sembunyikan PIN Admin"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-teal-700 cursor-pointer"
            >
              {showAdminPin ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-900">
          Login Admin tersimpan otomatis via Firebase Auth sampai menekan tombol
          LOGOUT.
        </div>

        <button
          type="submit"
          disabled={isAdminLoggingIn}
          className="w-full py-4 px-6 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white font-display text-base sm:text-lg font-extrabold rounded-2xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2"
        >
          {isAdminLoggingIn && <Loader2 className="w-5 h-5 animate-spin" />}
          <span>{isAdminLoggingIn ? 'MEMVERIFIKASI...' : 'MASUK ADMIN'}</span>
        </button>
      </form>
    </div>
  );
};

// ==================== HALAMAN ADMIN DRIVER PANEL ====================
type AdminDashboardFilter =
  | 'all'
  | 'packages'
  | 'activities'
  | 'topup'
  | 'withdraw'
  | 'orders'
  | 'drivers';

interface AdminSlideApprovalSwitchProps {
  isApproved: boolean;
  isBusy: boolean;
  pendingText: string;
  approvedText: string;
  onToggle: (nextApproved: boolean) => void;
}

const AdminSlideApprovalSwitch: React.FC<AdminSlideApprovalSwitchProps> = ({
  isApproved,
  isBusy,
  pendingText,
  approvedText,
  onToggle,
}) => {
  const startXRef = React.useRef<number | null>(null);

  return (
    <div className="space-y-2 pt-2">
      <button
        type="button"
        role="switch"
        aria-checked={isApproved}
        disabled={isBusy}
        onClick={() => onToggle(!isApproved)}
        onPointerDown={(e) => {
          startXRef.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (startXRef.current === null) return;
          const deltaX = e.clientX - startXRef.current;
          startXRef.current = null;
          if (deltaX > 24 && !isApproved) {
            onToggle(true);
          } else if (deltaX < -24 && isApproved) {
            onToggle(false);
          }
        }}
        className={`relative w-full min-h-[58px] rounded-2xl border-2 p-2 flex items-center transition-all duration-300 select-none cursor-pointer disabled:opacity-60 ${
          isApproved
            ? 'bg-emerald-500 border-emerald-600 text-white shadow-md shadow-emerald-500/25'
            : 'bg-slate-200 border-slate-300 text-slate-800 hover:border-slate-400'
        }`}
      >
        {/* Sliding Knob */}
        <span
          className={`w-11 h-11 rounded-xl bg-white shadow-md flex items-center justify-center shrink-0 transition-transform duration-300 ${
            isApproved ? 'translate-x-0 order-2 ml-3' : 'translate-x-0 order-1 mr-3'
          }`}
        >
          {isBusy ? (
            <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
          ) : isApproved ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          ) : (
            <span className="text-[11px] font-black text-slate-500">OFF</span>
          )}
        </span>

        {/* Label Inside Track */}
        <span
          className={`flex-1 text-xs sm:text-sm font-extrabold leading-snug ${
            isApproved ? 'order-1 text-left pl-2' : 'order-2 text-left pr-2'
          }`}
        >
          {isApproved ? approvedText : pendingText}
        </span>
      </button>
      <p className="text-[11px] font-semibold text-slate-500 text-right">
        {isApproved
          ? 'Posisi Kanan (Hijau) · Ketuk / geser ke kiri untuk batalkan ACC'
          : 'Posisi Kiri (Abu-abu) · Ketuk / geser ke kanan untuk ACC Admin Utama'}
      </p>
    </div>
  );
};

type PaymentFieldKey = keyof Omit<
  PaymentNumbersSettings,
  'id' | 'updatedByUid' | 'updatedAtLabel'
>;

const METHOD_ID_TO_FIELD: Record<AdminPaymentMethodId, PaymentFieldKey> = {
  DANA: 'dana',
  OVO: 'ovo',
  SHOPEEPAY: 'shopeepay',
  KASPRO: 'kaspro',
  BRI: 'bri',
  BCA: 'bca',
  MANDIRI: 'mandiri',
  SUMSEL_BABEL: 'sumselBabel',
  BNI: 'bni',
  BSI: 'bsi',
  JAGO: 'jago',
};

const EWALLET_METHOD_IDS = new Set<AdminPaymentMethodId>([
  'DANA',
  'OVO',
  'SHOPEEPAY',
  'KASPRO',
]);

interface AdminDriverPanelProps {
  adminSession: AdminAuthSession;
  registeredDrivers: RegisteredDriverAccount[];
  orders?: ActiveOrder[];
  driverFinanceProfiles?: Record<string, DriverFinanceProfile>;
  walletRequests?: DriverWalletRequest[];
  paymentNumbers?: PaymentNumbersSettings | null;
  topupProofs?: DriverTopupProof[];
  adminActivities?: AdminActivityLog[];
  server2Photos?: SecondFirestorePhotoRecord[];
  onSavePaymentNumbers?: (
    params: Record<PaymentFieldKey, string>,
  ) => Promise<void>;
  onApproveDriver?: (params: {
    driverUid: string;
    paket: DriverPackageId;
    decision: 'DISETUJUI' | 'DITOLAK';
    proof?: DriverTopupProof | null;
    adminNote?: string;
  }) => Promise<void>;
  onToggleWalletRequestApproval?: (
    req: DriverWalletRequest,
    nextStatus: 'pending' | 'approved',
  ) => Promise<void>;
  onLogoutAdmin: () => void;
  onAdminPinChanged?: (message: string) => void;
  onSyncVerifiedResto?: () => Promise<void>;
}

const buildInitialPaymentInputs = (
  paymentNumbers?: PaymentNumbersSettings | null,
): Record<PaymentFieldKey, string> => ({
  dana: paymentNumbers?.dana || '',
  ovo: paymentNumbers?.ovo || '',
  shopeepay: paymentNumbers?.shopeepay || '',
  kaspro: paymentNumbers?.kaspro || '',
  bri: paymentNumbers?.bri || '',
  bca: paymentNumbers?.bca || '',
  mandiri: paymentNumbers?.mandiri || '',
  sumselBabel: paymentNumbers?.sumselBabel || '',
  bni: paymentNumbers?.bni || '',
  bsi: paymentNumbers?.bsi || '',
  jago: paymentNumbers?.jago || '',
});

export const AdminDriverPanel: React.FC<AdminDriverPanelProps> = ({
  adminSession,
  registeredDrivers,
  orders = [],
  driverFinanceProfiles = {},
  walletRequests = [],
  paymentNumbers = null,
  topupProofs = [],
  adminActivities = [],
  server2Photos = [],
  onSavePaymentNumbers,
  onApproveDriver,
  onToggleWalletRequestApproval,
  onLogoutAdmin,
  onAdminPinChanged,
  onSyncVerifiedResto,
}) => {
  const [newAdminPin, setNewAdminPin] = useState('');
  const [confirmAdminPin, setConfirmAdminPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [isSyncingResto, setIsSyncingResto] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);
  const [pinFeedback, setPinFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [adminSectionFilter, setAdminSectionFilter] =
    useState<AdminDashboardFilter>('all');
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [busyDriverUid, setBusyDriverUid] = useState<string | null>(null);
  const [driverEnableFeedback, setDriverEnableFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [selectedPkgByDriver, setSelectedPkgByDriver] = useState<
    Record<string, DriverPackageId>
  >({});
  const [walletActionError, setWalletActionError] = useState<string | null>(
    null,
  );
  const [previewPhoto, setPreviewPhoto] = useState<{
    title: string;
    url: string;
  } | null>(null);

  // State Setting 11 Nomor Pembayaran Top Up Admin
  const [paymentInputs, setPaymentInputs] = useState<
    Record<PaymentFieldKey, string>
  >(() => buildInitialPaymentInputs(paymentNumbers));
  const [isSavingPaymentNumbers, setIsSavingPaymentNumbers] = useState(false);
  const [paymentNumbersFeedback, setPaymentNumbersFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // State Verifikasi Bukti Transfer Paket Driver
  const [adminNoteByProofId, setAdminNoteByProofId] = useState<
    Record<string, string>
  >({});
  const [approvingProofId, setApprovingProofId] = useState<string | null>(null);
  const [rejectingProofId, setRejectingProofId] = useState<string | null>(null);
  const [proofActionError, setProofActionError] = useState<string | null>(null);

  useEffect(() => {
    setPaymentInputs(buildInitialPaymentInputs(paymentNumbers));
  }, [paymentNumbers]);

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  const topUpRequests = useMemo(
    () => walletRequests.filter((r) => r.type === 'topup'),
    [walletRequests],
  );
  const withdrawRequests = useMemo(
    () => walletRequests.filter((r) => r.type === 'withdraw'),
    [walletRequests],
  );
  const pendingProofsCount = useMemo(
    () =>
      topupProofs.filter((p) => p.status === 'MENUNGGU_PERSETUJUAN_ADMIN')
        .length,
    [topupProofs],
  );

  const photosByDriverUid = useMemo(() => {
    const map: Record<string, SecondFirestorePhotoRecord[]> = {};
    for (const p of server2Photos) {
      const uidKey = p.userId || 'unknown';
      if (!map[uidKey]) map[uidKey] = [];
      map[uidKey].push(p);
    }
    Object.values(map).forEach((arr) =>
      arr.sort((a, b) => b.createdAtMs - a.createdAtMs),
    );
    return map;
  }, [server2Photos]);

  const proofsByDriverUid = useMemo(() => {
    const map: Record<string, DriverTopupProof[]> = {};
    for (const pr of topupProofs) {
      if (!map[pr.driverUid]) map[pr.driverUid] = [];
      map[pr.driverUid].push(pr);
    }
    Object.values(map).forEach((arr) =>
      arr.sort((a, b) => b.createdAtMs - a.createdAtMs),
    );
    return map;
  }, [topupProofs]);

  const handleSavePaymentNumbersForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSavePaymentNumbers || isSavingPaymentNumbers) return;
    setPaymentNumbersFeedback(null);
    setIsSavingPaymentNumbers(true);
    try {
      const cleaned = {} as Record<PaymentFieldKey, string>;
      for (const m of ADMIN_PAYMENT_METHODS) {
        const fieldKey = METHOD_ID_TO_FIELD[m.id];
        cleaned[fieldKey] = (paymentInputs[fieldKey] || '').trim();
      }
      await onSavePaymentNumbers(cleaned);
      setPaymentNumbersFeedback({
        type: 'success',
        text: '11 Nomor pembayaran Admin berhasil disimpan & langsung tampil real-time di halaman Driver.',
      });
    } catch (err) {
      setPaymentNumbersFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan nomor pembayaran Admin ke Firestore.',
      });
    } finally {
      setIsSavingPaymentNumbers(false);
    }
  };

  const handleReviewProofAction = async (
    proof: DriverTopupProof,
    decision: 'DISETUJUI' | 'DITOLAK',
  ) => {
    if (
      !onApproveDriver ||
      approvingProofId === proof.id ||
      rejectingProofId === proof.id
    ) {
      return;
    }
    setProofActionError(null);
    if (decision === 'DISETUJUI') {
      setApprovingProofId(proof.id);
    } else {
      setRejectingProofId(proof.id);
    }
    try {
      await onApproveDriver({
        driverUid: proof.driverUid,
        paket: proof.packageId,
        decision,
        proof,
        adminNote: adminNoteByProofId[proof.id] || '',
      });
    } catch (err) {
      setProofActionError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses verifikasi bukti pembayaran Driver.',
      );
    } finally {
      if (decision === 'DISETUJUI') {
        setApprovingProofId((prev) => (prev === proof.id ? null : prev));
      } else {
        setRejectingProofId((prev) => (prev === proof.id ? null : prev));
      }
    }
  };

  const handleDriverEnableToggle = async (
    drv: RegisteredDriverAccount,
    nextEnabled: boolean,
    proof: DriverTopupProof | null,
  ) => {
    if (!onApproveDriver || busyDriverUid) return;
    setDriverEnableFeedback(null);
    setBusyDriverUid(drv.uid);
    try {
      const chosenPaket = (selectedPkgByDriver[drv.uid] ||
        proof?.packageId ||
        (drv.activePackage as DriverPackageId | '') ||
        'GEMINI') as DriverPackageId;
      await onApproveDriver({
        driverUid: drv.uid,
        paket: chosenPaket,
        decision: nextEnabled ? 'DISETUJUI' : 'DITOLAK',
        proof,
        adminNote: nextEnabled
          ? `Disetujui Admin (${chosenPaket})`
          : 'Dinonaktifkan Admin',
      });
      setDriverEnableFeedback({
        type: 'success',
        text: nextEnabled
          ? `GO ONLINE berhasil DIBUKA untuk ${drv.fullName} (Paket ${chosenPaket}).`
          : `GO ONLINE dikunci untuk ${drv.fullName}.`,
      });
    } catch (err) {
      setDriverEnableFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal mengubah status persetujuan Driver.',
      });
    } finally {
      setBusyDriverUid((prev) => (prev === drv.uid ? null : prev));
    }
  };

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return registeredDrivers;
    return registeredDrivers.filter(
      (d) =>
        d.fullName.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        d.plateNumber.toLowerCase().includes(q) ||
        d.vehicleName.toLowerCase().includes(q) ||
        d.uid.toLowerCase().includes(q),
    );
  }, [registeredDrivers, searchQuery]);

  const handleToggleRequest = async (
    req: DriverWalletRequest,
    nextApproved: boolean,
  ) => {
    if (!onToggleWalletRequestApproval || busyRequestId) return;
    setWalletActionError(null);
    setBusyRequestId(req.id);
    try {
      await onToggleWalletRequestApproval(
        req,
        nextApproved ? 'approved' : 'pending',
      );
    } catch (err) {
      setWalletActionError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status persetujuan Admin.',
      );
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleSaveNewAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPin) return;
    setPinFeedback(null);
    if (!/^\d{6}$/.test(newAdminPin)) {
      setPinFeedback({
        type: 'error',
        text: 'PIN Admin baru wajib tepat 6 angka.',
      });
      return;
    }
    if (newAdminPin !== confirmAdminPin) {
      setPinFeedback({
        type: 'error',
        text: 'PIN tidak sama. Periksa ulang kedua kolom PIN Admin.',
      });
      return;
    }

    setIsSavingPin(true);
    try {
      await updateAdminPinInFirestore(newAdminPin, adminSession.uid || '');
      setNewAdminPin('');
      setConfirmAdminPin('');
      setPinFeedback({
        type: 'success',
        text: 'PIN Admin baru berhasil disimpan di Firestore.',
      });
      onAdminPinChanged?.('PIN Admin berhasil diperbarui.');
    } catch (err) {
      setPinFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan PIN Admin baru.',
      });
    } finally {
      setIsSavingPin(false);
    }
  };

  const handleSyncRestoClick = async () => {
    if (!onSyncVerifiedResto || isSyncingResto) return;
    setIsSyncingResto(true);
    setSyncSuccessMsg(null);
    try {
      await onSyncVerifiedResto();
      setSyncSuccessMsg(
        'Data resmi Amoeba Resto & Coffee berhasil disinkronkan ke Firestore.',
      );
    } finally {
      setIsSyncingResto(false);
    }
  };

  const getOrderAdminStatusBadge = (order: ActiveOrder) => {
    if (order.status === OrderStatus.DITOLAK) {
      return {
        label: 'DITOLAK',
        cls: 'bg-rose-100 text-rose-800 border-rose-200',
      };
    }
    if (order.status === OrderStatus.SELESAI) {
      return {
        label: 'SELESAI (DIKONFIRMASI CUSTOMER)',
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      };
    }
    if (order.status === OrderStatus.PEMBAYARAN_BERHASIL) {
      return {
        label: 'PEMBAYARAN BERHASIL',
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    }
    if (order.status === OrderStatus.SAMPAI) {
      return {
        label: 'SAMPAI DI LOKASI',
        cls: 'bg-teal-50 text-teal-800 border-teal-200',
      };
    }
    if (order.driverAccepted) {
      return {
        label: `DITERIMA DRIVER (${order.status})`,
        cls: 'bg-teal-100 text-teal-900 border-teal-200',
      };
    }
    return {
      label: order.status,
      cls: 'bg-amber-100 text-amber-900 border-amber-200',
    };
  };

  const renderPhotoTile = (params: {
    label: string;
    icon: React.ReactNode;
    photoRecord?: SecondFirestorePhotoRecord | null;
    fallbackUrl?: string;
    highlight?: boolean;
    extraCount?: number;
    driverName: string;
  }) => {
    const src = params.photoRecord?.base64 || params.fallbackUrl || '';
    const hasSrc = Boolean(src.trim());
    return (
      <div
        className={`rounded-2xl border p-3 flex flex-col justify-between gap-2 ${
          params.highlight
            ? hasSrc
              ? 'bg-teal-50/70 border-teal-400'
              : 'bg-amber-50/70 border-amber-300'
            : 'bg-slate-50/80 border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800">
            {params.icon}
            <span>{params.label}</span>
          </span>
          {params.extraCount && params.extraCount > 1 ? (
            <span className="px-1.5 py-0.5 rounded-md bg-teal-700 text-white text-[10px] font-black tabular-nums">
              {params.extraCount}x
            </span>
          ) : null}
        </div>

        {hasSrc ? (
          <button
            type="button"
            onClick={() =>
              setPreviewPhoto({
                title: `${params.label} · ${params.driverName}`,
                url: src,
              })
            }
            className="w-full text-left group cursor-pointer"
          >
            <ResolvedPhotoImg
              src={src}
              alt={`${params.label} ${params.driverName}`}
              referrerPolicy="no-referrer"
              className="w-full h-28 object-cover rounded-xl border border-slate-200 group-hover:border-teal-600 transition-colors bg-white"
            />
            <span className="block text-[10px] font-bold text-teal-800 mt-1.5 truncate">
              {params.photoRecord?.createdAtLabel &&
              params.photoRecord.createdAtLabel !== '-'
                ? `Gudang 2 · ${params.photoRecord.createdAtLabel}`
                : 'Ketuk untuk perbesar'}
            </span>
          </button>
        ) : (
          <div className="w-full h-28 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center p-2 text-center">
            <span className="text-[11px] font-semibold text-slate-400">
              Belum diunggah
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-24 sm:pb-12">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={MUBA_LOGO_SRC}
            alt="Logo Resmi MUBA DELIVERY FOOD"
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-contain border-2 border-teal-500 bg-white p-1 shadow-sm shrink-0"
          />
          <div>
            <p className="text-xs font-bold text-teal-700">
              ADMIN TERPADU (SERVER 1 &amp; GUDANG FOTO 2) · MUBA DELIVERY FOOD
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              Pusat Verifikasi Driver, 11 Pembayaran &amp; ACC Go Online
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Masuk sebagai {adminSession.email} · {registeredDrivers.length}{' '}
              driver · {orders.length} order · {server2Photos.length} foto
              Gudang 2
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onSyncVerifiedResto && (
            <button
              type="button"
              disabled={isSyncingResto}
              onClick={() => void handleSyncRestoClick()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${isSyncingResto ? 'animate-spin' : ''}`}
              />
              <span>
                {isSyncingResto
                  ? 'Menyinkronkan...'
                  : 'Sinkronkan Resto Amoeba'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogoutAdmin}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>LOGOUT ADMIN</span>
          </button>
        </div>
      </section>

      {syncSuccessMsg && (
        <div className="p-4 bg-teal-50 border border-teal-200 rounded-2xl text-xs sm:text-sm font-semibold text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          <span>{syncSuccessMsg}</span>
        </div>
      )}

      {walletActionError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs sm:text-sm font-bold text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{walletActionError}</span>
        </div>
      )}

      {driverEnableFeedback && (
        <div
          className={`p-4 rounded-2xl text-xs sm:text-sm font-bold border flex items-center gap-2 ${
            driverEnableFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {driverEnableFeedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span>{driverEnableFeedback.text}</span>
        </div>
      )}

      {/* Navigasi Filter Kategori Halaman Admin */}
      <div className="flex flex-wrap gap-2 bg-white border border-slate-200 rounded-2xl p-3 shadow-sm">
        {(
          [
            {id: 'all', label: 'Semua Aktivitas'},
            {
              id: 'packages',
              label:
                pendingProofsCount > 0
                  ? `Verifikasi Paket (${pendingProofsCount} Baru)`
                  : `Verifikasi Paket (${topupProofs.length})`,
            },
            {
              id: 'activities',
              label: `Aktivitas Real-Time (${adminActivities.length})`,
            },
            {id: 'topup', label: `Top Up Saldo (${topUpRequests.length})`},
            {
              id: 'withdraw',
              label: `Tarik Tunai Driver (${withdrawRequests.length})`,
            },
            {id: 'orders', label: `Order Customer (${orders.length})`},
            {
              id: 'drivers',
              label: `Driver & 5 Foto (${registeredDrivers.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setAdminSectionFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
              adminSectionFilter === tab.id
                ? 'bg-teal-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 0A. KOTAK BESAR SETTING 11 NOMOR PEMBAYARAN TOP UP ADMIN */}
      {(adminSectionFilter === 'all' || adminSectionFilter === 'packages') && (
        <section className="bg-white border-2 border-teal-500 rounded-2xl p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold text-teal-700 uppercase tracking-wide">
                  PENGATURAN REAL-TIME FIRESTORE · 11 METODE PEMBAYARAN ADMIN
                </p>
                <h2 className="font-display text-lg sm:text-xl font-black text-slate-900">
                  Setting Nomor Pembayaran Top Up Admin (11 Channel)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur nomor DANA, OVO, ShopeePay, KasPro, BRI, BCA, Mandiri,
                  Sumsel Babel, BNI, BSI, dan Bank JAGO. Tersimpan ke
                  admin_payments/admin_server1 dan langsung tampil di halaman
                  Driver.
                </p>
              </div>
            </div>
            {paymentNumbers?.updatedAtLabel && (
              <span className="text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-xl">
                Terakhir disimpan: {paymentNumbers.updatedAtLabel}
              </span>
            )}
          </div>

          {paymentNumbersFeedback && (
            <div
              className={`p-3.5 rounded-xl text-xs sm:text-sm font-bold border flex items-center gap-2 ${
                paymentNumbersFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {paymentNumbersFeedback.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span>{paymentNumbersFeedback.text}</span>
            </div>
          )}

          <form
            onSubmit={(e) => void handleSavePaymentNumbersForm(e)}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ADMIN_PAYMENT_METHODS.map((methodMeta) => {
                const fieldKey = METHOD_ID_TO_FIELD[methodMeta.id];
                const isEwallet = EWALLET_METHOD_IDS.has(methodMeta.id);
                const currentVal = paymentInputs[fieldKey] || '';
                return (
                  <div
                    key={methodMeta.id}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`admin-pay-${methodMeta.id}`}
                        className="text-xs sm:text-sm font-extrabold text-slate-900"
                      >
                        {methodMeta.label}
                      </label>
                      {currentVal.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentInputs((prev) => ({
                              ...prev,
                              [fieldKey]: '',
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                    <input
                      id={`admin-pay-${methodMeta.id}`}
                      type="text"
                      value={currentVal}
                      onChange={(e) =>
                        setPaymentInputs((prev) => ({
                          ...prev,
                          [fieldKey]: e.target.value,
                        }))
                      }
                      placeholder={
                        isEwallet
                          ? 'Contoh: 0812xxxxxxxx'
                          : 'Contoh: 012301xxxxxx'
                      }
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-extrabold tracking-wide text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                    />
                    <p className="text-[11px] text-slate-500">
                      {isEwallet ? 'E-Wallet' : 'Bank'} ·{' '}
                      {currentVal.trim()
                        ? `Aktif (${currentVal.trim()})`
                        : 'Kosong (belum diisi Admin)'}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-500">
                Kolom yang dikosongkan lalu disimpan akan menonaktifkan nomor
                tujuan metode tersebut di aplikasi Driver.
              </p>
              <button
                type="submit"
                disabled={isSavingPaymentNumbers}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white text-xs sm:text-sm font-black rounded-xl shadow-sm transition-colors cursor-pointer shrink-0"
              >
                {isSavingPaymentNumbers ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>MENYIMPAN KE FIRESTORE...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>SIMPAN 11 NOMOR PEMBAYARAN ADMIN</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 0B. VERIFIKASI BUKTI PEMBAYARAN PAKET LANGGANAN DRIVER */}
      {(adminSectionFilter === 'all' || adminSectionFilter === 'packages') && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-teal-600 shrink-0" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Verifikasi Bukti Pembayaran Paket Driver ({topupProofs.length})
              </h2>
            </div>
            {pendingProofsCount > 0 && (
              <span className="px-3 py-1 rounded-xl bg-amber-100 border border-amber-300 text-xs font-extrabold text-amber-900">
                {pendingProofsCount} Menunggu Persetujuan Admin
              </span>
            )}
          </div>

          {proofActionError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs sm:text-sm font-bold text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{proofActionError}</span>
            </div>
          )}

          {topupProofs.length === 0 ? (
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 shadow-sm">
              Belum ada bukti pembayaran paket langganan yang diunggah Driver.
            </div>
          ) : (
            <div className="space-y-4">
              {topupProofs.map((proof) => {
                const isPending =
                  proof.status === 'MENUNGGU_PERSETUJUAN_ADMIN';
                const isApproved = proof.status === 'DISETUJUI';
                const isPdf =
                  proof.proofMimeType === 'application/pdf' ||
                  proof.proofFileName.toLowerCase().endsWith('.pdf') ||
                  proof.proofUrl.toLowerCase().includes('.pdf');
                const pkgMeta = getPackageOptionById(proof.packageId);
                const isApproving = approvingProofId === proof.id;
                const isRejecting = rejectingProofId === proof.id;
                const isActionPending = isApproving || isRejecting;

                return (
                  <article
                    key={proof.id}
                    className={`w-full bg-white border-2 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 ${
                      isPending
                        ? 'border-amber-400'
                        : isApproved
                          ? 'border-emerald-300'
                          : 'border-rose-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                              proof.packageId === 'PRIORITAS'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-teal-50 text-teal-800 border-teal-200'
                            }`}
                          >
                            {proof.packageId === 'PRIORITAS' && (
                              <Crown className="w-3.5 h-3.5 text-amber-600" />
                            )}
                            <span>{proof.packageName}</span>
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {proof.createdAtLabel || '-'}
                          </span>
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                          {proof.driverName}
                        </h3>
                        <p className="text-xs text-slate-600 tabular-nums">
                          HP: <strong>{proof.driverPhone || '-'}</strong> ·
                          Plat: <strong>{proof.driverPlate || '-'}</strong>
                        </p>
                      </div>

                      <div className="text-right space-y-1">
                        <p className="font-display text-xl font-black text-teal-700 tabular-nums">
                          {formatRupiah(proof.packagePrice)}
                        </p>
                        <p className="text-xs font-bold text-slate-600">
                          Durasi:{' '}
                          {pkgMeta?.durationLabel || `${proof.durationHours} Jam`}{' '}
                          · Metode: <strong>{proof.paymentMethod}</strong>
                        </p>
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                            isPending
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : isApproved
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : 'bg-rose-100 text-rose-900 border-rose-300'
                          }`}
                        >
                          {isPending
                            ? 'MENUNGGU PERSETUJUAN ADMIN'
                            : isApproved
                              ? 'DISETUJUI · GO ONLINE TERBUKA'
                              : 'DITOLAK'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-5 space-y-2">
                        <p className="text-xs font-bold text-slate-700">
                          Bukti Transfer ({proof.proofFileName || 'Dokumen'})
                        </p>
                        {isPdf ? (
                          <a
                            href={proof.proofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-teal-500 transition-colors text-xs font-extrabold text-teal-800"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <FileText className="w-5 h-5 text-rose-600 shrink-0" />
                              <span className="truncate">
                                {proof.proofFileName || 'Buka Bukti PDF'}
                              </span>
                            </span>
                            <ExternalLink className="w-4 h-4 shrink-0" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                title: `Bukti Transfer ${proof.packageName} - ${proof.driverName}`,
                                url: proof.proofUrl,
                              })
                            }
                            className="w-full text-left group cursor-pointer"
                          >
                            <ResolvedPhotoImg
                              src={proof.proofUrl}
                              alt={`Bukti Transfer ${proof.driverName}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-44 object-cover rounded-xl border border-slate-200 group-hover:border-teal-500 transition-colors bg-slate-100"
                            />
                            <span className="block text-[11px] font-bold text-teal-700 mt-1.5">
                              Ketuk gambar untuk perbesar bukti transfer
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="md:col-span-7 space-y-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                          <p className="font-extrabold text-slate-800">
                            Rincian Transfer ke Rekening Admin
                          </p>
                          <p>
                            <span className="text-slate-500">
                              Metode Pembayaran:
                            </span>{' '}
                            <strong>{proof.paymentMethod}</strong>
                          </p>
                          <p className="tabular-nums">
                            <span className="text-slate-500">
                              Nomor Tujuan Admin:
                            </span>{' '}
                            <strong>{proof.targetNumberSnapshot || '-'}</strong>
                          </p>
                          {proof.reviewedAtLabel && (
                            <p>
                              <span className="text-slate-500">
                                Waktu Verifikasi:
                              </span>{' '}
                              <strong>{proof.reviewedAtLabel}</strong>
                            </p>
                          )}
                          {proof.adminNote && (
                            <p>
                              <span className="text-slate-500">
                                Catatan Admin:
                              </span>{' '}
                              <strong>{proof.adminNote}</strong>
                            </p>
                          )}
                        </div>

                        {isPending ? (
                          <div className="space-y-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Catatan Admin (opsional, diisi jika perlu alasan
                                penolakan)
                              </label>
                              <input
                                type="text"
                                value={adminNoteByProofId[proof.id] || ''}
                                onChange={(e) =>
                                  setAdminNoteByProofId((prev) => ({
                                    ...prev,
                                    [proof.id]: e.target.value,
                                  }))
                                }
                                placeholder="Contoh: Dana sudah masuk / nominal tidak sesuai"
                                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:border-teal-600"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                disabled={isActionPending}
                                onClick={() =>
                                  void handleReviewProofAction(
                                    proof,
                                    'DISETUJUI',
                                  )
                                }
                                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-black text-xs sm:text-sm cursor-pointer transition-colors"
                              >
                                {isApproving ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4" />
                                )}
                                <span>SETUJUI &amp; BUKA GO ONLINE</span>
                              </button>
                              <button
                                type="button"
                                disabled={isActionPending}
                                onClick={() =>
                                  void handleReviewProofAction(proof, 'DITOLAK')
                                }
                                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white font-black text-xs sm:text-sm cursor-pointer transition-colors"
                              >
                                {isRejecting ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <XCircle className="w-4 h-4" />
                                )}
                                <span>TOLAK BUKTI</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`p-3 rounded-xl border font-bold flex items-center gap-2 ${
                              isApproved
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}
                          >
                            {isApproved ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            )}
                            <span>
                              {isApproved
                                ? `Paket ${proof.packageName} telah aktif & tombol GO ONLINE Driver sudah terbuka.`
                                : 'Bukti transfer ditolak oleh Admin.'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 0C. AKTIVITAS REAL-TIME CUSTOMER & DRIVER */}
      {(adminSectionFilter === 'all' || adminSectionFilter === 'activities') && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-teal-600 shrink-0" />
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Log Aktivitas Real-Time Sistem ({adminActivities.length})
            </h2>
          </div>

          {adminActivities.length === 0 ? (
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 shadow-sm">
              Belum ada aktivitas real-time tercatat di Firestore.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 shadow-sm overflow-hidden">
              {adminActivities.slice(0, 30).map((act) => (
                <div
                  key={act.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          act.type === 'TOPUP_APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : act.type === 'TOPUP_REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : act.type === 'TOPUP_PROOF_UPLOADED'
                                ? 'bg-amber-100 text-amber-900'
                                : act.type === 'PAYMENT_NUMBERS_UPDATED'
                                  ? 'bg-slate-200 text-slate-800'
                                  : 'bg-teal-100 text-teal-900'
                        }`}
                      >
                        {act.type.replace(/_/g, ' ')}
                      </span>
                      <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                        {act.title}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600">{act.description}</p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-[11px] font-bold text-slate-700">
                      {act.actorName}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {act.createdAtLabel || '-'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 1. NOTIFIKASI AKTIVITAS TOP UP DRIVER (KOTAK BESAR FULL WIDTH + SWITCH GESER) */}
      {(adminSectionFilter === 'all' || adminSectionFilter === 'topup') && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ArrowUpCircle className="w-5 h-5 text-teal-600 shrink-0" />
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Notifikasi Aktivitas Top Up Driver ({topUpRequests.length})
            </h2>
          </div>

          {topUpRequests.length === 0 ? (
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 shadow-sm">
              Belum ada notifikasi permintaan Top Up saldo dari Driver.
            </div>
          ) : (
            <div className="space-y-4">
              {topUpRequests.map((req) => (
                <article
                  key={req.id}
                  className="w-full bg-white border-2 border-teal-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <p className="text-[11px] font-bold text-teal-700 uppercase">
                        TOP UP SALDO DRIVER · {req.createdAtLabel || req.id}
                      </p>
                      <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                        {req.driverName}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        HP: {req.driverPhone || '-'}
                        {req.driverEmail ? ` · Email: ${req.driverEmail}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] font-bold text-slate-500 block">
                        Nominal / Jumlah Top Up
                      </span>
                      <span className="font-display text-xl sm:text-2xl font-black text-teal-700 tabular-nums">
                        {formatRupiah(req.amount)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <p className="font-extrabold text-slate-800">
                        Data Bank Pemilik Driver
                      </p>
                      <p>
                        <span className="text-slate-500">Nama Bank:</span>{' '}
                        <strong>{req.bankName || '-'}</strong>
                      </p>
                      <p className="tabular-nums">
                        <span className="text-slate-500">No. Rekening:</span>{' '}
                        <strong>{req.bankAccountNumber || '-'}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Atas Nama Pemilik:</span>{' '}
                        <strong>{req.bankAccountHolder || '-'}</strong>
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <p className="font-extrabold text-slate-800">
                        Data E-Wallet Pemilik Driver
                      </p>
                      <div className="flex items-center gap-2">
                        {req.ewalletName && (
                          <EwalletBadgeLogo name={req.ewalletName} size="sm" />
                        )}
                        <p>
                          <span className="text-slate-500">Nama E-Wallet:</span>{' '}
                          <strong>{req.ewalletName || '-'}</strong>
                        </p>
                      </div>
                      <p className="tabular-nums">
                        <span className="text-slate-500">Nomor E-Wallet:</span>{' '}
                        <strong>{req.ewalletNumber || '-'}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Atas Nama Pemilik:</span>{' '}
                        <strong>{req.ewalletHolder || '-'}</strong>
                      </p>
                    </div>
                  </div>

                  <AdminSlideApprovalSwitch
                    isApproved={req.status === 'approved'}
                    isBusy={busyRequestId === req.id}
                    pendingText="status top up driver belum di setujui admin (pending)."
                    approvedText="status top up driver di setujui admin / di ACC oleh admin"
                    onToggle={(next) => void handleToggleRequest(req, next)}
                  />
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. NOTIFIKASI AKTIVITAS TARIK TUNAI DRIVER (KOTAK BESAR FULL WIDTH + SWITCH GESER) */}
      {(adminSectionFilter === 'all' || adminSectionFilter === 'withdraw') && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ArrowDownToLine className="w-5 h-5 text-amber-600 shrink-0" />
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Notifikasi Aktivitas Tarik Tunai Driver ({withdrawRequests.length})
            </h2>
          </div>

          {withdrawRequests.length === 0 ? (
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 shadow-sm">
              Belum ada notifikasi permintaan Tarik Tunai saldo dari Driver.
            </div>
          ) : (
            <div className="space-y-4">
              {withdrawRequests.map((req) => (
                <article
                  key={req.id}
                  className="w-full bg-white border-2 border-amber-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <p className="text-[11px] font-bold text-amber-700 uppercase">
                        TARIK TUNAI SALDO DRIVER · {req.createdAtLabel || req.id}
                      </p>
                      <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                        {req.driverName}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        HP: {req.driverPhone || '-'}
                        {req.driverEmail ? ` · Email: ${req.driverEmail}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] font-bold text-slate-500 block">
                        Nominal / Jumlah Tarik Tunai
                      </span>
                      <span className="font-display text-xl sm:text-2xl font-black text-amber-700 tabular-nums">
                        {formatRupiah(req.amount)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <p className="font-extrabold text-slate-800">
                        Rekening Bank Pencairan Driver
                      </p>
                      <p>
                        <span className="text-slate-500">Nama Bank Pemilik:</span>{' '}
                        <strong>{req.bankName || '-'}</strong>
                      </p>
                      <p className="tabular-nums">
                        <span className="text-slate-500">
                          Nomor Rekening Pemilik:
                        </span>{' '}
                        <strong>{req.bankAccountNumber || '-'}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">
                          Atas Nama Nomor Rekening:
                        </span>{' '}
                        <strong>{req.bankAccountHolder || '-'}</strong>
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <p className="font-extrabold text-slate-800">
                        E-Wallet Pencairan Driver
                      </p>
                      <div className="flex items-center gap-2">
                        {req.ewalletName && (
                          <EwalletBadgeLogo name={req.ewalletName} size="sm" />
                        )}
                        <p>
                          <span className="text-slate-500">
                            Nama E-Wallet Pemilik:
                          </span>{' '}
                          <strong>{req.ewalletName || '-'}</strong>
                        </p>
                      </div>
                      <p className="tabular-nums">
                        <span className="text-slate-500">
                          Nomor E-Wallet Pemilik:
                        </span>{' '}
                        <strong>{req.ewalletNumber || '-'}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">
                          Atas Nama Nomor E-Wallet:
                        </span>{' '}
                        <strong>{req.ewalletHolder || '-'}</strong>
                      </p>
                    </div>
                  </div>

                  <AdminSlideApprovalSwitch
                    isApproved={req.status === 'approved'}
                    isBusy={busyRequestId === req.id}
                    pendingText="belum mendapat persetujuan admin (belum di ACC)."
                    approvedText="tarik tunai saldo driver dari aplikasi Muba Delivery Food ke pencairan no. Rek. Pribadi / no. E-wallet pemilik driver telah disetujui oleh admin utama."
                    onToggle={(next) => void handleToggleRequest(req, next)}
                  />
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. AKTIVITAS CUSTOMER PESAN ORDER */}
      {(adminSectionFilter === 'all' || adminSectionFilter === 'orders') && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-teal-600 shrink-0" />
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Aktivitas Customer Pesan Order ({orders.length})
            </h2>
          </div>

          {orders.length === 0 ? (
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 shadow-sm">
              Belum ada aktivitas pesanan customer di Firestore.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((ord) => {
                const badge = getOrderAdminStatusBadge(ord);
                return (
                  <article
                    key={ord.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                      <div>
                        <p className="text-[11px] font-bold text-teal-700 tabular-nums">
                          {ord.id} · {ord.dateLabel}, {ord.createdAt}
                        </p>
                        <h3 className="font-display text-base font-extrabold text-slate-900 mt-0.5">
                          Customer: {ord.customerName}
                        </h3>
                        {ord.driverAccepted && ord.driverName && (
                          <p className="text-xs text-slate-600 mt-0.5">
                            Driver: <strong>{ord.driverName}</strong> (
                            {ord.driverPlate || '-'})
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        {ord.priorityOnly && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[10px] font-black text-amber-900">
                            <Crown className="w-3 h-3 text-amber-600" />
                            <span>JALUR PRIORITAS</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <p className="font-bold text-slate-700">
                        Menu Makanan &amp; Minuman:
                      </p>
                      <ul className="space-y-1 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                        {ord.items.map((item) => (
                          <li
                            key={item.food.id}
                            className="flex justify-between items-center gap-2 text-slate-800"
                          >
                            <span>
                              {item.food.name}{' '}
                              <strong className="text-teal-700 tabular-nums">
                                x{item.quantity}
                              </strong>
                            </span>
                            <span className="font-bold tabular-nums shrink-0">
                              {item.food.price > 0
                                ? formatRupiah(item.food.price * item.quantity)
                                : 'Harga Menyusul'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500 truncate max-w-[55%]">
                        {ord.pickupLocation?.name} → {ord.dropoffLocation?.address}
                      </span>
                      <span className="font-extrabold text-teal-700 tabular-nums">
                        Total: {formatRupiah(ord.totalEstimate)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4. AKTIVITAS PENDAFTARAN DRIVER & SETTING GANTI PIN ADMIN */}
      {(adminSectionFilter === 'all' || adminSectionFilter === 'drivers') && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSaveNewAdminPin(e)}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <KeyRound className="w-5 h-5 text-teal-600" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Setting Ganti PIN Admin
              </h2>
            </div>

            {pinFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                  pinFeedback.type === 'success'
                    ? 'bg-teal-50 border-teal-200 text-teal-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {pinFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{pinFeedback.text}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PIN Admin Baru (6 angka)
                </label>
                <div className="relative">
                  <input
                    type={showNewPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={newAdminPin}
                    onChange={(e) =>
                      setNewAdminPin(
                        e.target.value.replace(/\D/g, '').slice(0, 6),
                      )
                    }
                    placeholder="6 angka PIN Admin baru"
                    className="w-full px-3.5 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold tracking-widest focus:outline-none focus:border-teal-600 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPin((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-teal-700 cursor-pointer"
                    aria-label="Lihat PIN Admin Baru"
                  >
                    {showNewPin ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ulangi PIN Admin Baru
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={confirmAdminPin}
                    onChange={(e) =>
                      setConfirmAdminPin(
                        e.target.value.replace(/\D/g, '').slice(0, 6),
                      )
                    }
                    placeholder="Ketik ulang 6 angka PIN"
                    className="w-full px-3.5 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold tracking-widest focus:outline-none focus:border-teal-600 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPin((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-teal-700 cursor-pointer"
                    aria-label="Lihat Ulangi PIN Admin Baru"
                  >
                    {showConfirmPin ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {confirmAdminPin.length > 0 && newAdminPin !== confirmAdminPin && (
                  <p className="text-xs font-bold text-rose-600 mt-1">
                    PIN tidak sama
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingPin}
              className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
            >
              {isSavingPin ? 'Menyimpan...' : 'Simpan PIN Admin Baru'}
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-600" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Aktivitas Pendaftaran Akun Baru Driver (
                  {registeredDrivers.length})
                </h2>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, HP, plat..."
                className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-teal-600 sm:w-64"
              />
            </div>

            {filteredDrivers.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                <UserCheck className="w-10 h-10 text-teal-600 mx-auto mb-2" />
                <p className="font-display text-base font-bold text-slate-900">
                  Belum Ada Driver Terdaftar
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Driver yang mendaftar lewat tombol DAFTAR akan otomatis aktif dan
                  muncul di sini secara real-time dari Firestore.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredDrivers.map((drv) => {
                  const fin = driverFinanceProfiles[drv.uid];
                  const photos = photosByDriverUid[drv.uid] || [];
                  const proofs = proofsByDriverUid[drv.uid] || [];
                  const buktiPhotos = photos.filter(
                    (p) => p.photoType === 'bukti_bayar',
                  );
                  const selfiePhotos = photos.filter(
                    (p) => p.photoType === 'selfie',
                  );
                  const motorPhotos = photos.filter(
                    (p) => p.photoType === 'motor',
                  );
                  const simcPhotos = photos.filter(
                    (p) => p.photoType === 'simc',
                  );
                  const qrisPhotos = photos.filter(
                    (p) => p.photoType === 'qris',
                  );
                  const pendingProof =
                    proofs.find(
                      (pr) => pr.status === 'MENUNGGU_PERSETUJUAN_ADMIN',
                    ) ||
                    proofs[0] ||
                    null;
                  const isUnlocked = isDriverPackageUnlocked(drv);
                  const chosenPkgId = (selectedPkgByDriver[drv.uid] ||
                    pendingProof?.packageId ||
                    (drv.activePackage as DriverPackageId | '') ||
                    'GEMINI') as DriverPackageId;
                  const pkgMeta =
                    getPackageOptionById(chosenPkgId) ||
                    DRIVER_PACKAGE_CATALOG[0];

                  return (
                    <article
                      key={drv.id}
                      className={`bg-white border-2 rounded-2xl p-5 shadow-sm space-y-4 ${
                        isUnlocked ? 'border-teal-500' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-teal-700 tabular-nums">
                            Motor: {drv.vehicleName} · Warna: {drv.vehicleColor}{' '}
                            · Plat: {drv.plateNumber}
                          </p>
                          <h3 className="font-display text-lg font-extrabold text-slate-900">
                            {drv.fullName}
                          </h3>
                          <p className="text-xs text-slate-600 tabular-nums">
                            No. HP: <strong>{drv.phone}</strong> · Email:{' '}
                            <strong>{drv.email}</strong>
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            TTL: {drv.birthPlace}, {drv.birthDate} · Saldo:{' '}
                            <strong className="text-teal-700">
                              {formatRupiah(drv.walletBalance)}
                            </strong>
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <span className="text-xs font-bold text-emerald-700">
                            Status: {drv.status === 'aktif' ? 'Aktif' : drv.status}
                          </span>
                          {(() => {
                            const pkgOpt = getPackageOptionById(
                              drv.activePackage,
                            );
                            return (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                                  isUnlocked
                                    ? drv.activePackage === 'PRIORITAS'
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {drv.activePackage === 'PRIORITAS' &&
                                isUnlocked ? (
                                  <Crown className="w-3.5 h-3.5 text-amber-600" />
                                ) : isUnlocked ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                                )}
                                <span>
                                  {isUnlocked && pkgOpt
                                    ? `${pkgOpt.name} (Aktif s/d ${new Date(
                                        drv.packageExpiredAtMs || 0,
                                      ).toLocaleDateString('id-ID', {
                                        day: '2-digit',
                                        month: 'short',
                                      })})`
                                    : drv.packageStatus === 'pending'
                                      ? 'GO ONLINE Terkunci · Menunggu Verifikasi'
                                      : drv.packageStatus === 'expired'
                                        ? 'GO ONLINE Terkunci · Paket Kadaluarsa'
                                        : 'GO ONLINE Terkunci'}
                                </span>
                              </span>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Data Bank & E-Wallet Pemilik Driver */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-teal-50/50 border border-teal-100 space-y-1">
                          <p className="font-extrabold text-teal-900">
                            Rekening Bank Driver
                          </p>
                          <p>
                            <span className="text-slate-500">Nama Bank:</span>{' '}
                            <strong>{fin?.bankName || '-'}</strong>
                          </p>
                          <p className="tabular-nums">
                            <span className="text-slate-500">
                              No. Rekening:
                            </span>{' '}
                            <strong>{fin?.bankAccountNumber || '-'}</strong>
                          </p>
                          <p>
                            <span className="text-slate-500">
                              Atas Nama Pemilik:
                            </span>{' '}
                            <strong>{fin?.bankAccountHolder || '-'}</strong>
                          </p>
                        </div>

                        <div className="p-3 rounded-xl bg-teal-50/50 border border-teal-100 space-y-1">
                          <p className="font-extrabold text-teal-900">
                            E-Wallet Driver
                          </p>
                          <div className="flex items-center gap-2">
                            {fin?.ewalletName && (
                              <EwalletBadgeLogo
                                name={fin.ewalletName}
                                size="sm"
                              />
                            )}
                            <p>
                              <span className="text-slate-500">
                                Nama E-Wallet:
                              </span>{' '}
                              <strong>{fin?.ewalletName || '-'}</strong>
                            </p>
                          </div>
                          <p className="tabular-nums">
                            <span className="text-slate-500">
                              No. E-Wallet:
                            </span>{' '}
                            <strong>{fin?.ewalletNumber || '-'}</strong>
                          </p>
                          <p>
                            <span className="text-slate-500">
                              Atas Nama Pemilik:
                            </span>{' '}
                            <strong>{fin?.ewalletHolder || '-'}</strong>
                          </p>
                        </div>
                      </div>

                      {/* 5 FOTO DRIVER DARI GUDANG 2 + DATA PROFIL */}
                      <div className="space-y-2">
                        <p className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide">
                          5 Foto Driver (Gudang Foto 2)
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                          {renderPhotoTile({
                            label: '1. Bukti Bayar',
                            icon: (
                              <Receipt className="w-3.5 h-3.5 text-teal-700" />
                            ),
                            photoRecord: buktiPhotos[0] || null,
                            fallbackUrl: pendingProof?.proofUrl || '',
                            highlight: true,
                            extraCount: buktiPhotos.length,
                            driverName: drv.fullName,
                          })}
                          {renderPhotoTile({
                            label: '2. Foto Selfie',
                            icon: (
                              <Camera className="w-3.5 h-3.5 text-slate-700" />
                            ),
                            photoRecord: selfiePhotos[0] || null,
                            fallbackUrl:
                              drv.selfiePhotoUrl || drv.fotoSelfieId || '',
                            driverName: drv.fullName,
                          })}
                          {renderPhotoTile({
                            label: '3. Foto Motor',
                            icon: (
                              <Motorbike className="w-3.5 h-3.5 text-slate-700" />
                            ),
                            photoRecord: motorPhotos[0] || null,
                            fallbackUrl:
                              drv.motorPhotoUrl || drv.fotoMotorId || '',
                            driverName: drv.fullName,
                          })}
                          {renderPhotoTile({
                            label: '4. Foto SIM C',
                            icon: (
                              <CreditCard className="w-3.5 h-3.5 text-slate-700" />
                            ),
                            photoRecord: simcPhotos[0] || null,
                            fallbackUrl:
                              drv.simCPhotoUrl || drv.fotoSimId || '',
                            driverName: drv.fullName,
                          })}
                          {renderPhotoTile({
                            label: '5. Foto QRIS',
                            icon: (
                              <QrCode className="w-3.5 h-3.5 text-slate-700" />
                            ),
                            photoRecord: qrisPhotos[0] || null,
                            fallbackUrl:
                              drv.driverQrisImageUrl || drv.fotoQrisId || '',
                            driverName: drv.fullName,
                          })}
                        </div>
                      </div>

                      {/* KONTROL LANGSUNG ENABLE GO ONLINE TERPADU */}
                      {onApproveDriver && (
                        <div className="pt-3 border-t border-slate-100 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <label className="text-xs font-bold text-slate-700">
                              Pilih Paket Driver untuk ACC / Buka GO ONLINE:
                            </label>
                            <select
                              value={pkgMeta.id}
                              onChange={(e) =>
                                setSelectedPkgByDriver((prev) => ({
                                  ...prev,
                                  [drv.uid]: e.target.value as DriverPackageId,
                                }))
                              }
                              className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                            >
                              {DRIVER_PACKAGE_CATALOG.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.name} — {opt.durationLabel} (Rp{' '}
                                  {opt.priceRp.toLocaleString('id-ID')})
                                </option>
                              ))}
                            </select>
                          </div>

                          <AdminSlideApprovalSwitch
                            isApproved={isUnlocked}
                            isBusy={busyDriverUid === drv.uid}
                            pendingText="ENABLE OFF · Ketuk atau geser untuk SETUJUI & buka GO ONLINE Driver"
                            approvedText={`ENABLE ON (${pkgMeta.name}) · GO ONLINE Terbuka — geser ke kiri untuk mengunci`}
                            onToggle={(nextVal) =>
                              void handleDriverEnableToggle(
                                drv,
                                nextVal,
                                pendingProof,
                              )
                            }
                          />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <p className="font-display text-sm font-bold text-slate-900 truncate">
                {previewPhoto.title}
              </p>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-xl cursor-pointer"
                aria-label="Tutup pratinjau foto"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ResolvedPhotoImg
              src={previewPhoto.url}
              alt={previewPhoto.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
};


