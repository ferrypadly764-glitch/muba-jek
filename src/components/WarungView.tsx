import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Edit3,
  ImagePlus,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Star,
  Store,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  FullscreenPhotoLightbox,
  LightboxPhotoData,
} from './FullscreenPhotoLightbox';
import {compressMenuPhotoForFirestore} from '../services/firebaseService';
import {
  ActiveOrder,
  FoodCategory,
  FoodItem,
  OrderStatus,
  WarungInfo,
} from '../types/muba';

interface WarungViewProps {
  warungs: WarungInfo[];
  menuItems: FoodItem[];
  incomingOrders?: ActiveOrder[];
  currentUid?: string;
  isAdmin?: boolean;
  onToggleWarungOpen: (warungId: string) => void;
  onAddMenuItem: (item: FoodItem) => void;
  onUpdateMenuItem: (item: FoodItem) => void;
  onDeleteMenuItem: (foodId: string) => void;
  onSyncVerifiedResto?: () => Promise<void>;
}

const DEFAULT_SAMPLE_IMAGE =
  '/assets/aistudio/Screenshot_20261208-141816_Maps_d7f6ab36.jpg';

const MENU_CATEGORIES: FoodCategory[] = [
  FoodCategory.MAKANAN_BERAT,
  FoodCategory.MIE_BAKSO,
  FoodCategory.MINUMAN,
  FoodCategory.CAMILAN,
];

export const WarungView: React.FC<WarungViewProps> = ({
  warungs,
  menuItems,
  incomingOrders = [],
  currentUid,
  isAdmin = false,
  onToggleWarungOpen,
  onAddMenuItem,
  onUpdateMenuItem,
  onDeleteMenuItem,
  onSyncVerifiedResto,
}) => {
  const [selectedWarungId, setSelectedWarungId] = useState<string>(
    warungs[0]?.id ?? '',
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftMenuId, setDraftMenuId] = useState<string>(
    () => `menu-${Date.now()}`,
  );

  const [name, setName] = useState('');
  const [price, setPrice] = useState('25000');
  const [stock, setStock] = useState('15');
  const [category, setCategory] = useState<FoodCategory>(
    FoodCategory.MAKANAN_BERAT,
  );
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string>(DEFAULT_SAMPLE_IMAGE);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadImageError, setUploadImageError] = useState<string | null>(null);
  const [isSyncingResto, setIsSyncingResto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<LightboxPhotoData | null>(
    null,
  );

  const selectedWarung = useMemo(
    () => warungs.find((w) => w.id === selectedWarungId) ?? warungs[0],
    [warungs, selectedWarungId],
  );

  const warungMenus = useMemo(
    () => menuItems.filter((m) => m.warungId === selectedWarung?.id),
    [menuItems, selectedWarung?.id],
  );

  const warungOrders = useMemo(() => {
    const active = incomingOrders.filter(
      (o) =>
        o.status !== OrderStatus.DITOLAK && o.status !== OrderStatus.SELESAI,
    );
    if (!selectedWarung) return active;
    const matched = active.filter(
      (o) =>
        o.warungId === selectedWarung.id ||
        o.pickupLocation.name
          .toLowerCase()
          .includes(selectedWarung.name.toLowerCase().split(' ')[0]),
    );
    return matched.length > 0 ? matched : active;
  }, [incomingOrders, selectedWarung]);

  const canManageSelectedWarung = useMemo(() => {
    if (!selectedWarung) return false;
    if (isAdmin) return true;
    if (!selectedWarung.ownerUid || !currentUid) return true;
    return selectedWarung.ownerUid === currentUid;
  }, [selectedWarung, isAdmin, currentUid]);

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  const resetForm = () => {
    setEditingId(null);
    setDraftMenuId(`menu-${Date.now()}`);
    setName('');
    setPrice('25000');
    setStock('15');
    setCategory(FoodCategory.MAKANAN_BERAT);
    setDescription('');
    setImageUrl(DEFAULT_SAMPLE_IMAGE);
    setUploadImageError(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedWarung) return;
    setIsUploadingImage(true);
    setUploadImageError(null);
    try {
      const compactUrl = await compressMenuPhotoForFirestore(file);
      setImageUrl(compactUrl);
    } catch {
      setUploadImageError(
        'Foto gagal diproses. Coba pilih gambar JPG/PNG lain dengan ukuran lebih kecil.',
      );
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleStartEdit = (item: FoodItem) => {
    setEditingId(item.id);
    setName(item.name);
    setPrice(String(item.price));
    setStock(String(item.stock));
    setCategory(item.category);
    setDescription(item.description);
    setImageUrl(item.imageUrl || DEFAULT_SAMPLE_IMAGE);
    setUploadImageError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWarung || !name.trim() || isUploadingImage) return;
    const parsedPrice = Math.max(1000, Number(price) || 15000);
    const parsedStock = Math.max(0, Number(stock) || 0);

    if (editingId) {
      const existing = menuItems.find((m) => m.id === editingId);
      if (!existing) return;
      onUpdateMenuItem({
        ...existing,
        name: name.trim(),
        price: parsedPrice,
        stock: parsedStock,
        category,
        description:
          description.trim() ||
          `Menu spesial dari ${selectedWarung.name}, siap diantar MUBA DELIVERY FOOD.`,
        imageUrl,
      });
    } else {
      onAddMenuItem({
        id: draftMenuId,
        warungId: selectedWarung.id,
        name: name.trim(),
        restaurantName: selectedWarung.name,
        restaurantAddress: selectedWarung.address,
        restaurantCoords: selectedWarung.coords,
        category,
        price: parsedPrice,
        stock: parsedStock,
        prepTimeMinutes: 12,
        rating: selectedWarung.rating,
        description:
          description.trim() ||
          `Menu baru dari ${selectedWarung.name}, segar dibuat saat dipesan.`,
        imageUrl,
      });
    }

    resetForm();
  };

  const handleSyncClick = async () => {
    if (!onSyncVerifiedResto || isSyncingResto) return;
    setIsSyncingResto(true);
    try {
      await onSyncVerifiedResto();
    } finally {
      setIsSyncingResto(false);
    }
  };

  if (!selectedWarung) {
    return (
      <div className="space-y-6 pb-24 sm:pb-12">
        <section className="bg-white border-2 border-teal-200 rounded-3xl p-6 sm:p-8 text-center shadow-sm space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
            <Store className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-teal-700 uppercase tracking-wide">
              Halaman Pemilik Warung · MUBA DELIVERY FOOD
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
              Belum ada resto terverifikasi di Firestore
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-lg mx-auto">
              Data warung dan menu saat ini kosong di database Firestore.
              Aktifkan 2 resto resmi terverifikasi{' '}
              <strong>Amoeba Resto &amp; Coffee</strong> &amp;{' '}
              <strong>Infinity Chicken</strong> sekarang untuk mulai menerima
              pesanan Customer.
            </p>
          </div>
          {onSyncVerifiedResto && (
            <button
              type="button"
              disabled={isSyncingResto}
              onClick={() => void handleSyncClick()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white text-sm font-extrabold rounded-2xl shadow-md cursor-pointer"
            >
              {isSyncingResto ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>
                {isSyncingResto
                  ? 'Mengaktifkan ke Firestore...'
                  : 'Aktifkan Resto Resmi (Amoeba & Infinity Chicken)'}
              </span>
            </button>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24 sm:pb-12">
      {/* Header Halaman Warung & Toggle ON/OFF */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-teal-700">
                Halaman Pemilik Warung · MUBA DELIVERY FOOD
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                {selectedWarung.name}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  {selectedWarung.rating.toFixed(1)} (
                  {selectedWarung.reviewCount} ulasan)
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedWarung.address}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Pilih warung yang dikelola"
              value={selectedWarung.id}
              onChange={(e) => {
                setSelectedWarungId(e.target.value);
                resetForm();
              }}
              className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-teal-500"
            >
              {warungs.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.isOpen ? 'Buka' : 'Tutup'})
                </option>
              ))}
            </select>

            {onSyncVerifiedResto && canManageSelectedWarung && (
              <button
                type="button"
                disabled={isSyncingResto}
                onClick={() => void handleSyncClick()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingResto ? 'animate-spin' : ''}`}
                />
                <span>
                  {isSyncingResto ? 'Menyinkronkan...' : 'Muat Ulang Menu Resmi'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={!canManageSelectedWarung}
              onClick={() => onToggleWarungOpen(selectedWarung.id)}
              aria-pressed={selectedWarung.isOpen}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                selectedWarung.isOpen
                  ? 'bg-teal-600 hover:bg-teal-700 text-white'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>
                {selectedWarung.isOpen
                  ? 'Status Warung: ON (Buka)'
                  : 'Status Warung: OFF (Tutup)'}
              </span>
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-600 pt-3 border-t border-slate-100">
          {selectedWarung.isOpen
            ? 'Warung sedang BUKA. Menu warung Anda aktif dan bisa dipesan Customer melalui MUBA DELIVERY FOOD.'
            : 'Warung sedang TUTUP (OFF). Customer tidak dapat memesan menu dari warung ini sampai Anda menyalakan kembali.'}{' '}
          · Kelola status buka/tutup, konfirmasi pesanan masuk, dan menu resmi
          resto Anda.
        </p>

        {!canManageSelectedWarung && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Resto ini disinkronkan oleh akun Admin/Pemilik. Login sebagai
              Admin di tab Driver untuk mengubah menu atau status buka/tutup.
            </span>
          </div>
        )}
      </section>

      {/* PESANAN MASUK WARUNG (REAL-TIME FIRESTORE) */}
      <section className="bg-white border-2 border-teal-500 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-teal-600" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                Pesanan Masuk Warung ({warungOrders.length})
              </h2>
              <p className="text-xs text-slate-500">
                Pantau pesanan customer secara real-time yang sedang diproses
                Driver.
              </p>
            </div>
          </div>
        </div>

        {warungOrders.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            Belum ada pesanan aktif yang masuk untuk warung saat ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {warungOrders.map((order) => (
              <article
                key={order.id}
                className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-3"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <p className="text-[11px] font-extrabold text-teal-700 tabular-nums">
                      {order.id} · {order.createdAt}
                    </p>
                    <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900">
                      Customer: {order.customerName}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Resto: {order.pickupLocation.name}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 ${
                      order.driverAccepted
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {order.status}
                  </span>
                </div>

                <ul className="space-y-1 text-xs text-slate-800">
                  {order.items.map((item) => (
                    <li
                      key={item.food.id}
                      className="flex items-start justify-between gap-2"
                    >
                      <span>
                        <strong className="tabular-nums">
                          {item.quantity}x
                        </strong>{' '}
                        {item.food.name}
                        {item.notes ? ` (${item.notes})` : ''}
                      </span>
                      <span className="font-bold tabular-nums shrink-0">
                        {item.food.price > 0
                          ? formatRupiah(item.food.price * item.quantity)
                          : 'Harga Menyusul'}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 tabular-nums">
                    Total Bayar: {formatRupiah(order.totalEstimate)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-teal-700 font-extrabold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {order.driverAccepted && order.driverName
                        ? `Driver: ${order.driverName}`
                        : 'Mencari Driver'}
                    </span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Grid Form Tambah / Edit Menu + Daftar Menu Warung */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="font-display text-base font-bold text-slate-900">
              {editingId ? 'Edit Menu Makanan' : 'Tambah Menu Baru'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal Edit</span>
              </button>
            )}
          </div>

          {/* Kompres Foto Menu Ringkas (Gratis Spark Plan) */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Foto Makanan (Kompres Ringkas · Gratis Spark Plan)
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setLightboxPhoto({
                    src: imageUrl || DEFAULT_SAMPLE_IMAGE,
                    title: name.trim() || 'Preview Foto Menu',
                    subtitle: selectedWarung?.name,
                    price: Number(price) || undefined,
                    badge: 'Preview Menu Warung',
                    fallbackSrc: DEFAULT_SAMPLE_IMAGE,
                  })
                }
                aria-label="Perbesar preview foto menu"
                className="relative w-24 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 cursor-zoom-in group"
              >
                <img
                  src={imageUrl}
                  alt="Preview menu"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
                <span className="absolute bottom-1 right-1 w-5 h-5 rounded-md bg-black/60 text-white flex items-center justify-center">
                  <ZoomIn className="w-3 h-3" />
                </span>
              </button>
              <label className="flex-1 flex flex-col items-center justify-center px-3 py-3 border border-dashed border-teal-400 bg-teal-50/50 hover:bg-teal-50 rounded-xl text-xs font-semibold text-teal-800 cursor-pointer text-center">
                {isUploadingImage ? (
                  <Loader2 className="w-4 h-4 mb-1 text-teal-600 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4 mb-1 text-teal-600" />
                )}
                <span>
                  {isUploadingImage
                    ? 'Memproses Foto...'
                    : 'Pilih Foto dari Perangkat'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={!canManageSelectedWarung || isUploadingImage}
                  onChange={(e) => void handlePhotoUpload(e)}
                  className="hidden"
                />
              </label>
            </div>
            {uploadImageError && (
              <p className="text-[11px] font-semibold text-rose-700">
                {uploadImageError}
              </p>
            )}
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nama Makanan
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Nasi Goreng Amoeba"
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Harga (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={500}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Stok Porsi
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FoodCategory)}
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              >
                {MENU_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Deskripsi Singkat
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Penjelasan rasa, porsi, atau pelengkap menu..."
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!canManageSelectedWarung || isUploadingImage}
            className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {editingId ? 'Simpan Perubahan Menu' : 'Tambah Menu ke Warung'}
            </span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Daftar Menu {selectedWarung.name} ({warungMenus.length})
            </h2>
          </div>

          {warungMenus.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">
                Belum ada menu di warung ini
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Tambahkan menu baru menggunakan formulir di sebelah kiri atau
                muat ulang menu resmi Amoeba.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {warungMenus.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxPhoto({
                          src: item.imageUrl || DEFAULT_SAMPLE_IMAGE,
                          title: item.name,
                          subtitle: `${item.restaurantName} · ${item.category}`,
                          price: item.price,
                          badge: item.restaurantName,
                          fallbackSrc: DEFAULT_SAMPLE_IMAGE,
                        })
                      }
                      aria-label={`Perbesar foto ${item.name}`}
                      className="relative w-20 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0 cursor-zoom-in group"
                    >
                      <img
                        src={item.imageUrl || DEFAULT_SAMPLE_IMAGE}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <span className="absolute bottom-1 right-1 w-5 h-5 rounded-md bg-black/60 text-white flex items-center justify-center">
                        <ZoomIn className="w-3 h-3" />
                      </span>
                    </button>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                        {item.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {formatRupiah(item.price)} · Stok: {item.stock} ·{' '}
                        {item.category}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  {canManageSelectedWarung && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMenuItem(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <FullscreenPhotoLightbox
        photo={lightboxPhoto}
        onClose={() => setLightboxPhoto(null)}
      />
    </div>
  );
};
