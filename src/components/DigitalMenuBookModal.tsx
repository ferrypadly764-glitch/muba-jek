import React, {useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  FullscreenPhotoLightbox,
  LightboxPhotoData,
} from './FullscreenPhotoLightbox';
import {MenuDetailModal} from './MenuDetailModal';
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
  VERIFIED_INFINITY_WARUNG,
} from '../data/infinityMenuData';
import {VERIFIED_AMOEBA_WARUNG} from '../data/menuData';
import {
  CartItem,
  FoodItem,
  MenuBookFilter,
  MenuBookRestoFilter,
} from '../types/muba';

interface DigitalMenuBookModalProps {
  isOpen: boolean;
  menuItems: FoodItem[];
  cart: CartItem[];
  onClose: () => void;
  onSelectMenu: (food: FoodItem) => void;
  onUpdateQuantity: (foodId: string, delta: number) => void;
  onGoToCart?: () => void;
}

const DEFAULT_FALLBACK_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none">
    <rect width="160" height="160" rx="20" fill="#F0FDFA"/>
    <circle cx="80" cy="80" r="44" fill="#FFFFFF" stroke="#0D9488" stroke-width="4"/>
    <circle cx="80" cy="80" r="28" fill="#CCFBF1"/>
    <path d="M58 58v26M52 58v16c0 4 3 7 6 7s6-3 6-7V58M98 58v48M98 58c7 0 11 7 11 16 0 7-4 12-11 12" stroke="#0F766E" stroke-width="5" stroke-linecap="round"/>
  </svg>`,
)}`;

type SelectedRestoKey = Exclude<MenuBookRestoFilter, 'Semua Resto'>;

export const DigitalMenuBookModal: React.FC<DigitalMenuBookModalProps> = ({
  isOpen,
  menuItems,
  cart,
  onClose,
  onSelectMenu,
  onUpdateQuantity,
  onGoToCart,
}) => {
  const [selectedResto, setSelectedResto] = useState<SelectedRestoKey | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<MenuBookFilter>('Semua');
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [selectedToast, setSelectedToast] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<LightboxPhotoData | null>(
    null,
  );
  const [detailItem, setDetailItem] = useState<FoodItem | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const chapterRefs = useRef<Record<string, HTMLElement | null>>({});

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  const cartQtyMap = useMemo(() => {
    const dict: Record<string, number> = {};
    for (const item of cart) {
      dict[item.food.id] = (dict[item.food.id] || 0) + item.quantity;
    }
    return dict;
  }, [cart]);

  const totalCartQty = cart.reduce((sum, item) => sum + item.quantity, 0);

  const amoebaCount = useMemo(
    () =>
      menuItems.filter(
        (m) =>
          m.warungId === VERIFIED_AMOEBA_WARUNG.id ||
          m.restaurantName === AMOEBA_OFFICIAL_INFO.name,
      ).length,
    [menuItems],
  );

  const infinityCount = useMemo(
    () =>
      menuItems.filter(
        (m) =>
          m.warungId === VERIFIED_INFINITY_WARUNG.id ||
          m.restaurantName === INFINITY_OFFICIAL_INFO.name,
      ).length,
    [menuItems],
  );

  const restoScopedItems = useMemo(() => {
    if (!selectedResto) return [];
    const targetWarungId =
      selectedResto === 'Infinity Chicken'
        ? VERIFIED_INFINITY_WARUNG.id
        : VERIFIED_AMOEBA_WARUNG.id;
    const targetName =
      selectedResto === 'Infinity Chicken'
        ? INFINITY_OFFICIAL_INFO.name
        : AMOEBA_OFFICIAL_INFO.name;
    return menuItems.filter(
      (item) =>
        item.warungId === targetWarungId || item.restaurantName === targetName,
    );
  }, [menuItems, selectedResto]);

  const currentChaptersDef =
    selectedResto === 'Infinity Chicken'
      ? INFINITY_CHAPTERS
      : DIGITAL_MENU_CHAPTERS;

  const currentFilters =
    selectedResto === 'Infinity Chicken'
      ? INFINITY_MENU_FILTERS
      : MENU_BOOK_FILTERS;

  // Bangun daftar kategori resmi untuk resto yang dipilih + pencarian
  const filteredChapters = useMemo(() => {
    if (!selectedResto) return [];
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...restoScopedItems].sort(
      (a, b) => (a.orderIndex ?? 9999) - (b.orderIndex ?? 9999),
    );
    const matching = q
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
    for (const chapter of currentChaptersDef) {
      const items = matching.filter(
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

    const extra = matching.filter((i) => !matchedIds.has(i.id));
    if (extra.length > 0) {
      groups.push({
        id: `chap-extra-${selectedResto}`,
        filterKey:
          selectedResto === 'Infinity Chicken' ? 'MENU LAINNYA' : 'Others',
        shortTitle:
          selectedResto === 'Infinity Chicken' ? 'Menu Lainnya' : 'Others',
        title: `Menu Tambahan ${selectedResto}`,
        subtitle: 'Menu tambahan resmi di Firestore',
        items: extra,
      });
    }

    return groups;
  }, [restoScopedItems, searchQuery, selectedResto, currentChaptersDef]);

  const handleJumpCategory = (filter: MenuBookFilter) => {
    setActiveFilter(filter);
    if (filter === 'Semua') {
      scrollContainerRef.current?.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    const targetChapter = currentChaptersDef.find(
      (c) => c.filterKey === filter,
    );
    if (targetChapter) {
      const el = chapterRefs.current[targetChapter.id];
      if (el) {
        el.scrollIntoView({behavior: 'smooth', block: 'start'});
      }
    }
  };

  const handleChooseResto = (resto: SelectedRestoKey) => {
    setSelectedResto(resto);
    setActiveFilter('Semua');
    setSearchQuery('');
    scrollContainerRef.current?.scrollTo({top: 0});
  };

  const handleSelectItem = (item: FoodItem) => {
    onSelectMenu(item);
    setSelectedToast(
      `Ditambahkan: ${item.name} (${formatRupiah(item.price)}) dari ${item.restaurantName} ke KERANJANG!`,
    );
    window.setTimeout(() => setSelectedToast(null), 4000);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buku Menu Digital Resmi MUBA DELIVERY FOOD"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full h-full sm:h-[94vh] sm:max-w-5xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col border border-teal-600">
        {/* Header Atas Buku Menu */}
        <header className="bg-teal-700 text-white px-4 py-3.5 sm:px-6 sm:py-4 shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-teal-100 text-[11px] sm:text-xs font-extrabold tracking-widest uppercase">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>
                  BUKU MENU DIGITAL · MUBA DELIVERY FOOD ·{' '}
                  {selectedResto ? selectedResto.toUpperCase() : '2 RESTO RESMI'}
                </span>
              </div>
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white mt-0.5 truncate">
                {selectedResto === 'Infinity Chicken'
                  ? INFINITY_OFFICIAL_INFO.subtitle
                  : selectedResto === 'Amoeba Resto & Coffee'
                    ? AMOEBA_OFFICIAL_INFO.name
                    : 'Pilih Restoran Resmi Sekayu'}
              </h2>
              {selectedResto === 'Amoeba Resto & Coffee' ? (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-teal-100">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{AMOEBA_OFFICIAL_INFO.address}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-white">
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>WA: {AMOEBA_OFFICIAL_INFO.phone}</span>
                  </span>
                  <span className="font-bold text-teal-200">
                    IG: {AMOEBA_OFFICIAL_INFO.ig}
                  </span>
                </div>
              ) : selectedResto === 'Infinity Chicken' ? (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-teal-100">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {INFINITY_OFFICIAL_INFO.address} (
                      {INFINITY_OFFICIAL_INFO.landmark})
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-white">
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>WA: {INFINITY_OFFICIAL_INFO.phone}</span>
                  </span>
                  <span className="font-bold text-amber-300">
                    {INFINITY_OFFICIAL_INFO.services}
                  </span>
                </div>
              ) : (
                <p className="mt-1 text-xs text-teal-100">
                  Pilih salah satu restoran resmi di bawah ini untuk melihat
                  daftar menu lengkap, foto, harga asli, dan langsung pesan.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedResto && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedResto(null);
                    setSearchQuery('');
                    setActiveFilter('Semua');
                  }}
                  className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Ganti Resto</span>
                </button>
              )}
              {totalCartQty > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToCart?.();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Keranjang ({totalCartQty})</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup Buku Menu Digital"
                className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Search Menu + Filter Lompat Kategori (Saat Resto Sudah Dipilih) */}
          {selectedResto && (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-teal-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    selectedResto === 'Infinity Chicken'
                      ? 'Cari menu Infinity Chicken (Sayap, Dada, Lele Crispy, Nasi Geprek, Soto Ayam)...'
                      : 'Cari menu Amoeba Resto & Coffee (Nasi Goreng, Bebakaran, Burger, Pizza, Kopi, Tea)...'
                  }
                  className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-white text-slate-900 placeholder:text-slate-400 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-300"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label={`Filter Kategori ${selectedResto}`}
                className="flex items-center gap-1.5 overflow-x-auto pb-1"
              >
                {currentFilters.map((filter) => {
                  const active = activeFilter === filter;
                  return (
                    <button
                      key={filter}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleJumpCategory(filter)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-teal-800 shadow-xs'
                          : 'bg-teal-800/75 text-teal-100 hover:bg-teal-600'
                      }`}
                    >
                      {filter}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </header>

        {selectedToast && (
          <div className="bg-teal-50 border-b border-teal-200 px-4 py-2.5 text-xs sm:text-sm font-bold text-teal-900 flex items-center justify-between gap-2 shrink-0">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
              <span>{selectedToast}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToCart?.();
              }}
              className="px-3 py-1 bg-teal-600 text-white text-xs font-extrabold rounded-lg cursor-pointer shrink-0"
            >
              Checkout
            </button>
          </div>
        )}

        {/* Area Konten Utama Modal */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto bg-slate-50"
        >
          {/* MODE 1: PILIH RESTO (2 RESTO RESMI) */}
          {!selectedResto ? (
            <div className="p-4 sm:p-6 space-y-5">
              <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 flex items-center gap-3">
                <Store className="w-6 h-6 text-teal-700 shrink-0" />
                <div>
                  <p className="font-display text-sm sm:text-base font-extrabold text-teal-950">
                    Tersedia 2 Resto Resmi Terverifikasi Sekayu
                  </p>
                  <p className="text-xs text-teal-800">
                    Ketuk salah satu kartu restoran di bawah untuk membuka Buku
                    Menu lengkap dan langsung pesan antar.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Resto 1: Amoeba Resto & Coffee */}
                <div className="text-left bg-white border-2 border-teal-500 hover:border-teal-700 rounded-3xl overflow-hidden shadow-md hover:shadow-xl transition-all flex flex-col group">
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
                    className="relative h-48 w-full bg-slate-200 overflow-hidden cursor-zoom-in block text-left"
                  >
                    <img
                      src={AMOEBA_VENUE_GALLERY[0].url}
                      alt={AMOEBA_OFFICIAL_INFO.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-3 left-3 px-3 py-1 bg-teal-700 text-white text-xs font-extrabold rounded-xl shadow">
                      1 · RESTO &amp; COFFEE
                    </span>
                    <span className="absolute top-3 right-3 px-2.5 py-1 bg-black/70 text-white text-[11px] font-bold rounded-xl inline-flex items-center gap-1 shadow">
                      <ZoomIn className="w-3.5 h-3.5 text-teal-300" />
                      <span>Zoom</span>
                    </span>
                    <span className="absolute bottom-3 right-3 px-3 py-1 bg-white/95 text-teal-900 text-xs font-extrabold rounded-xl shadow tabular-nums">
                      {amoebaCount || 140} Menu · 21 Kategori
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChooseResto('Amoeba Resto & Coffee')}
                    className="p-5 flex-1 flex flex-col justify-between space-y-3 text-left cursor-pointer"
                  >
                    <div className="space-y-1.5">
                      <h3 className="font-display text-xl font-extrabold text-slate-900">
                        {AMOEBA_OFFICIAL_INFO.name}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {AMOEBA_OFFICIAL_INFO.address}
                      </p>
                      <p className="text-xs font-bold text-teal-700">
                        WA: {AMOEBA_OFFICIAL_INFO.phone} · IG:{' '}
                        {AMOEBA_OFFICIAL_INFO.ig}
                      </p>
                    </div>
                    <div className="pt-2 w-full">
                      <span className="w-full min-h-[44px] py-2.5 px-4 bg-teal-600 group-hover:bg-teal-700 text-white font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-2">
                        <BookOpen className="w-4 h-4" />
                        <span>Buka Buku Menu Amoeba ({amoebaCount || 140} Menu)</span>
                      </span>
                    </div>
                  </button>
                </div>

                {/* Resto 2: Infinity Chicken */}
                <div className="text-left bg-white border-2 border-red-500 hover:border-red-700 rounded-3xl overflow-hidden shadow-md hover:shadow-xl transition-all flex flex-col group">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxPhoto({
                        src: INFINITY_OFFICIAL_INFO.bannerPhotoUrl,
                        title: INFINITY_OFFICIAL_INFO.subtitle,
                        subtitle: `${INFINITY_OFFICIAL_INFO.address} · Patokan: ${INFINITY_OFFICIAL_INFO.landmark}`,
                        badge: 'Foto Cover Resto',
                      })
                    }
                    aria-label={`Perbesar foto resto ${INFINITY_OFFICIAL_INFO.subtitle}`}
                    className="relative h-48 w-full bg-slate-200 overflow-hidden cursor-zoom-in block text-left"
                  >
                    <img
                      src={INFINITY_OFFICIAL_INFO.bannerPhotoUrl}
                      alt={INFINITY_OFFICIAL_INFO.subtitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-3 left-3 px-3 py-1 bg-red-600 text-white text-xs font-extrabold rounded-xl shadow">
                      2 · FRIED CHICKEN &amp; TAKEAWAY
                    </span>
                    <span className="absolute top-3 right-3 px-2.5 py-1 bg-black/70 text-white text-[11px] font-bold rounded-xl inline-flex items-center gap-1 shadow">
                      <ZoomIn className="w-3.5 h-3.5 text-teal-300" />
                      <span>Zoom</span>
                    </span>
                    <span className="absolute bottom-3 right-3 px-3 py-1 bg-white/95 text-red-900 text-xs font-extrabold rounded-xl shadow tabular-nums">
                      {infinityCount || 13} Menu · 2 Kategori
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChooseResto('Infinity Chicken')}
                    className="p-5 flex-1 flex flex-col justify-between space-y-3 text-left cursor-pointer"
                  >
                    <div className="space-y-1.5">
                      <h3 className="font-display text-xl font-extrabold text-slate-900">
                        {INFINITY_OFFICIAL_INFO.subtitle}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {INFINITY_OFFICIAL_INFO.address} · Patokan:{' '}
                        {INFINITY_OFFICIAL_INFO.landmark}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {INFINITY_OFFICIAL_INFO.features}
                      </p>
                      <p className="text-xs font-bold text-red-700">
                        WA: {INFINITY_OFFICIAL_INFO.phone} ·{' '}
                        {INFINITY_OFFICIAL_INFO.services}
                      </p>
                    </div>
                    <div className="pt-2 w-full">
                      <span className="w-full min-h-[44px] py-2.5 px-4 bg-red-600 group-hover:bg-red-700 text-white font-display font-extrabold text-sm rounded-xl flex items-center justify-center gap-2">
                        <BookOpen className="w-4 h-4" />
                        <span>
                          Buka Buku Menu Infinity Chicken ({infinityCount || 13}{' '}
                          Menu)
                        </span>
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* MODE 2: BUKU MENU DIGITAL RESTO TERPILIH */
            <div className="divide-y divide-slate-200 bg-white">
              {/* Banner Foto & Info Resto Terpilih */}
              {selectedResto === 'Amoeba Resto & Coffee' ? (
                <div className="p-4 sm:p-5 bg-teal-50/70">
                  <p className="text-xs font-extrabold text-teal-800 mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                    <span>
                      Foto Asli {AMOEBA_OFFICIAL_INFO.name} (Ketuk foto untuk
                      perbesar) · {restoScopedItems.length} Menu Asli Tersedia
                    </span>
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                        className="relative rounded-xl overflow-hidden border border-teal-200 h-20 sm:h-24 bg-slate-100 cursor-zoom-in group text-left"
                      >
                        <img
                          src={vp.url}
                          alt={vp.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                        <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[10px] font-bold px-2 py-0.5 truncate">
                          {vp.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-4 sm:p-5 bg-red-50/60 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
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
                    className="relative w-full sm:w-44 h-28 rounded-2xl overflow-hidden border-2 border-red-300 shrink-0 cursor-zoom-in group block"
                  >
                    <img
                      src={INFINITY_OFFICIAL_INFO.bannerPhotoUrl}
                      alt={INFINITY_OFFICIAL_INFO.subtitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-black/70 text-white text-[10px] font-bold inline-flex items-center gap-1">
                      <ZoomIn className="w-3 h-3 text-teal-300" />
                      <span>Zoom</span>
                    </span>
                  </button>
                  <div className="space-y-1 text-xs">
                    <p className="font-extrabold text-red-700 uppercase">
                      Gerai Resmi Sekayu · Takeaway &amp; Delivery
                    </p>
                    <p className="font-display text-base font-extrabold text-slate-900">
                      {INFINITY_OFFICIAL_INFO.subtitle}
                    </p>
                    <p className="text-slate-700">
                      <strong>Patokan:</strong> {INFINITY_OFFICIAL_INFO.landmark}
                    </p>
                    <p className="text-slate-600">
                      {INFINITY_OFFICIAL_INFO.features}
                    </p>
                    <p className="font-bold text-red-800">
                      WA / Pesan: {INFINITY_OFFICIAL_INFO.phone} ·{' '}
                      {INFINITY_OFFICIAL_INFO.services}
                    </p>
                  </div>
                </div>
              )}

              {/* Daftar Kategori & Item Menu */}
              {filteredChapters.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="font-display text-lg font-extrabold text-slate-900">
                    Menu tidak ditemukan
                  </p>
                  <p className="text-sm text-slate-600">
                    Tidak ada menu yang cocok dengan kata kunci &ldquo;
                    {searchQuery}
                    &rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveFilter('Semua');
                    }}
                    className="px-4 py-2 bg-teal-600 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Tampilkan Semua Menu {selectedResto}
                  </button>
                </div>
              ) : (
                filteredChapters.map((chapter) => (
                  <section
                    key={chapter.id}
                    ref={(el) => {
                      chapterRefs.current[chapter.id] = el;
                    }}
                    className="scroll-mt-2"
                  >
                    <div className="sticky top-0 z-10 bg-slate-100 border-y border-slate-200 px-4 py-3 sm:px-6 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                          {chapter.title}
                        </h3>
                        <p className="text-xs font-medium text-slate-600">
                          {chapter.subtitle}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 bg-teal-600 text-white text-xs font-extrabold rounded-lg tabular-nums shrink-0">
                        {chapter.items.length} Menu
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {chapter.items.map((item) => {
                        const qtyInCart = cartQtyMap[item.id] || 0;
                        const hasError = imgErrors[item.id];
                        return (
                          <div
                            key={item.id}
                            className="px-4 py-3 sm:px-6 flex items-center justify-between gap-3 hover:bg-teal-50/40 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxPhoto({
                                    src: item.imageUrl || DEFAULT_FALLBACK_SVG,
                                    title: item.name,
                                    subtitle: `${item.restaurantName} · ${chapter.shortTitle || chapter.filterKey}`,
                                    price: item.price,
                                    badge: item.restaurantName,
                                    fallbackSrc: DEFAULT_FALLBACK_SVG,
                                  })
                                }
                                aria-label={`Perbesar foto ${item.name}`}
                                className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0 cursor-zoom-in group"
                              >
                                <img
                                  src={
                                    hasError
                                      ? DEFAULT_FALLBACK_SVG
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
                                <h4 className="font-display text-sm sm:text-base font-extrabold text-slate-900 leading-snug hover:text-teal-700 transition-colors">
                                  {item.name}
                                </h4>
                                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                                  {item.description}
                                </p>
                                <p className="font-display text-sm sm:text-base font-extrabold text-teal-700 tabular-nums mt-1">
                                  {formatRupiah(item.price)}
                                </p>
                              </button>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {qtyInCart > 0 ? (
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
                                    {qtyInCart}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateQuantity(item.id, 1)}
                                    aria-label={`Tambah ${item.name}`}
                                    className="w-8 h-8 rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSelectItem(item)}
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
                  </section>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal Detail Menu (dengan foto yang bisa diklik zoom) */}
      <MenuDetailModal
        item={detailItem}
        qtyInCart={detailItem ? cartQtyMap[detailItem.id] || 0 : 0}
        onClose={() => setDetailItem(null)}
        onOrder={handleSelectItem}
        onUpdateQuantity={onUpdateQuantity}
        onOpenPhoto={(photo) => setLightboxPhoto(photo)}
      />

      {/* Lightbox Foto Layar Penuh + Pinch/Double-Tap Zoom */}
      <FullscreenPhotoLightbox
        photo={lightboxPhoto}
        onClose={() => setLightboxPhoto(null)}
      />
    </div>
  );
};
