import React, {useState} from 'react';
import {
  Clock,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  X,
  ZoomIn,
} from 'lucide-react';
import {FoodItem} from '../types/muba';
import {LightboxPhotoData} from './FullscreenPhotoLightbox';

interface MenuDetailModalProps {
  item: FoodItem | null;
  qtyInCart: number;
  onClose: () => void;
  onOrder: (item: FoodItem) => void;
  onUpdateQuantity: (foodId: string, delta: number) => void;
  onOpenPhoto: (photo: LightboxPhotoData) => void;
}

const DEFAULT_FALLBACK_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180" fill="none">
    <rect width="240" height="180" rx="20" fill="#F0FDFA"/>
    <circle cx="120" cy="90" r="46" fill="#FFFFFF" stroke="#0D9488" stroke-width="4"/>
    <path d="M100 68v26M94 68v16c0 4 3 7 6 7s6-3 6-7V68M138 68v48M138 68c7 0 11 7 11 16 0 7-4 12-11 12" stroke="#0F766E" stroke-width="5" stroke-linecap="round"/>
  </svg>`,
)}`;

export const MenuDetailModal: React.FC<MenuDetailModalProps> = ({
  item,
  qtyInCart,
  onClose,
  onOrder,
  onUpdateQuantity,
  onOpenPhoto,
}) => {
  const [hasImgError, setHasImgError] = useState(false);

  if (!item) return null;

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  const resolvedImg = hasImgError
    ? DEFAULT_FALLBACK_SVG
    : item.imageUrl || DEFAULT_FALLBACK_SVG;

  const handleOpenFullscreenPhoto = () => {
    onOpenPhoto({
      src: item.imageUrl || DEFAULT_FALLBACK_SVG,
      title: item.name,
      subtitle: `${item.restaurantName}${item.bookFilter ? ` · ${item.bookFilter}` : ''}`,
      price: item.price,
      badge: item.restaurantName,
      fallbackSrc: DEFAULT_FALLBACK_SVG,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detail menu ${item.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-teal-500 max-h-[92dvh] flex flex-col"
      >
        {/* Foto Besar di Detail Menu (WAJIB bisa diklik & zoom fullscreen) */}
        <div className="relative bg-slate-900 shrink-0">
          <button
            type="button"
            onClick={handleOpenFullscreenPhoto}
            aria-label={`Perbesar foto ${item.name}`}
            className="block w-full h-60 sm:h-72 overflow-hidden relative cursor-zoom-in group"
          >
            <img
              src={resolvedImg}
              alt={item.name}
              referrerPolicy="no-referrer"
              onError={() => {
                if (!hasImgError) setHasImgError(true);
              }}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/75 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md">
              <ZoomIn className="w-3.5 h-3.5 text-teal-300" />
              <span>Ketuk Foto untuk Zoom</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail menu"
            className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 text-white border border-white/25 flex items-center justify-center shadow-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Informasi Detail Menu */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 text-teal-700">
                <Store className="w-3.5 h-3.5" />
                <span>{item.restaurantName}</span>
              </span>
              {(item.bookFilter || item.category) && (
                <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200">
                  {item.bookFilter || item.category}
                </span>
              )}
            </div>

            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              {item.name}
            </h2>

            <p className="font-display text-xl font-extrabold text-teal-700 tabular-nums">
              {item.price > 0 ? formatRupiah(item.price) : 'Harga Menyusul'}
            </p>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            {item.description}
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500 pt-1 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-teal-600" />
              <span>Estimasi siap ±{item.prepTimeMinutes} menit</span>
            </span>
            {item.restaurantAddress && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                <span className="line-clamp-1">{item.restaurantAddress}</span>
              </span>
            )}
          </div>

          <div className="pt-2">
            {qtyInCart > 0 ? (
              <div className="flex items-center justify-between bg-teal-50 border-2 border-teal-500 rounded-2xl p-2">
                <span className="text-xs sm:text-sm font-extrabold text-teal-900 pl-2">
                  Di Keranjang: {qtyInCart} porsi
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.id, -1)}
                    aria-label={`Kurangi ${item.name}`}
                    className="w-10 h-10 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-teal-200 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center font-display text-base font-extrabold text-teal-900 tabular-nums">
                    {qtyInCart}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.id, 1)}
                    aria-label={`Tambah ${item.name}`}
                    className="w-10 h-10 rounded-xl bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOrder(item);
                  onClose();
                }}
                className="w-full min-h-[50px] py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white font-display font-extrabold text-sm sm:text-base rounded-2xl flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <ShoppingBag className="w-5 h-5" />
                <span>PESAN / + KERANJANG</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
