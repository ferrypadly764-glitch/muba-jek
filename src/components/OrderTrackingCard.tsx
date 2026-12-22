import React, {useState} from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Plus,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Star,
  Store,
  Truck,
  Video,
} from 'lucide-react';
import {ActiveOrder, OrderStatus} from '../types/muba';
import {
  DELIVERY_STEPS_1_TO_9,
  getDeliveryStepNumber,
  getOrderHeadlineByStatus,
  recordOrderStepTime,
  resolveOrderStepTimes,
} from '../utils/deliverySteps';
import {
  isItemCustomerEditable,
  isItemMenyusul,
  resolveItemPriceStatus,
} from '../utils/manualItemPricing';
import {
  buildExternalGoogleMapsUrl,
  buildExternalWazeUrl,
} from './NavigationActionButtons';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';

interface OrderTrackingCardProps {
  order: ActiveOrder;
  unreadMessages: number;
  liveEtaMinutes?: number | null;
  onOpenChat: () => void;
  onOpenVideoCall: () => void;
  onOpenReceipt: (order: ActiveOrder) => void;
  onSubmitRating: (orderId: string, stars: number, review: string) => void;
  onResetOrder: () => void;
  onCompleteOrderByCustomer?: (orderId: string) => void;
  onUpdateOrderItemPrice?: (
    orderId: string,
    foodId: string,
    manualPrice: number,
  ) => Promise<void> | void;
  onOpenFullscreenGps?: () => void;
}

const OrderDriverAvatar: React.FC<{rawPhotoUrl?: string; name: string}> = ({
  rawPhotoUrl,
  name,
}) => {
  const resolved = useResolvedPhotoUrl(rawPhotoUrl);
  if (resolved) {
    return (
      <img
        src={resolved}
        alt={`Foto ${name}`}
        referrerPolicy="no-referrer"
        className="w-11 h-11 rounded-full object-cover border-2 border-teal-500 shrink-0"
      />
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-teal-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
};

const STEP_ICON_BY_STATUS: Record<OrderStatus, React.ComponentType<{className?: string}>> = {
  [OrderStatus.MENUNGGU_DRIVER]: Clock,
  [OrderStatus.DIPESAN]: ShoppingBag,
  [OrderStatus.MENUJU_RESTO]: Navigation,
  [OrderStatus.SUDAH_DI_WARUNG]: Store,
  [OrderStatus.SUDAH_AMBIL_PESANAN]: ShoppingBag,
  [OrderStatus.DISIAPKAN]: Clock,
  [OrderStatus.SEDANG_DI_JALAN]: Truck,
  [OrderStatus.DIANTAR]: Navigation,
  [OrderStatus.SAMPAI]: MapPin,
  [OrderStatus.PEMBAYARAN_BERHASIL]: Banknote,
  [OrderStatus.SELESAI]: CheckCircle2,
  [OrderStatus.DITOLAK]: Lock,
};

export const OrderTrackingCard: React.FC<OrderTrackingCardProps> = ({
  order,
  unreadMessages,
  liveEtaMinutes = null,
  onOpenChat,
  onOpenVideoCall,
  onOpenReceipt,
  onSubmitRating,
  onResetOrder,
  onCompleteOrderByCustomer,
  onUpdateOrderItemPrice,
  onOpenFullscreenGps,
}) => {
  const [hoverStars, setHoverStars] = useState(0);
  const [selectedStars, setSelectedStars] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [editingPriceFoodId, setEditingPriceFoodId] = useState<string | null>(
    null,
  );
  const [manualPriceDraft, setManualPriceDraft] = useState('');
  const [manualPriceError, setManualPriceError] = useState<string | null>(null);
  const [savingPriceFoodId, setSavingPriceFoodId] = useState<string | null>(
    null,
  );

  const currentStepNumber = getDeliveryStepNumber(order.status);
  const isRejected = order.status === OrderStatus.DITOLAK;
  const resolvedEtaMinutes =
    typeof liveEtaMinutes === 'number' && liveEtaMinutes > 0
      ? liveEtaMinutes
      : order.etaMinutes;

  React.useEffect(() => {
    if (
      order.id &&
      order.status !== OrderStatus.MENUNGGU_DRIVER &&
      order.status !== OrderStatus.DITOLAK
    ) {
      recordOrderStepTime(order.id, order.status, order.updatedAtLabel);
    }
  }, [order.id, order.status, order.updatedAtLabel]);

  const stepTimes = resolveOrderStepTimes(order);

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <section
      aria-label="Tracking Pesanan MUBA DELIVERY FOOD"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-teal-700">
              Tracking Pesanan MUBA DELIVERY FOOD · {order.id}
            </p>
            {!isRejected && currentStepNumber > 0 && currentStepNumber <= 9 && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-extrabold tabular-nums">
                Step {currentStepNumber}/9
              </span>
            )}
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
            {getOrderHeadlineByStatus(order.status)}
          </h2>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {order.distanceKm} km · Estimasi tiba {resolvedEtaMinutes} menit ·{' '}
            {order.createdAt}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenFullscreenGps && (
            <button
              type="button"
              onClick={onOpenFullscreenGps}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Navigation className="w-4 h-4 text-teal-700" />
              <span>Lihat Rute di Aplikasi</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenReceipt(order)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Receipt className="w-4 h-4 text-teal-700" />
            <span>Lihat Struk</span>
          </button>

          <button
            type="button"
            onClick={onOpenChat}
            disabled={
              !order.driverAccepted ||
              !order.driverUid ||
              order.status === OrderStatus.MENUNGGU_DRIVER ||
              order.status === OrderStatus.DITOLAK ||
              order.status === OrderStatus.SELESAI
            }
            title={
              order.driverAccepted &&
              order.driverUid &&
              order.status !== OrderStatus.DITOLAK &&
              order.status !== OrderStatus.SELESAI
                ? 'Chat real-time dengan Driver'
                : 'Chat hanya aktif setelah driver menerima orderan'
            }
            className="relative inline-flex items-center gap-2 px-4 py-2.5 bg-teal-50 hover:bg-teal-100 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-teal-800 border border-teal-200 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-teal-600" />
            <span>Chat Driver</span>
            {unreadMessages > 0 && order.driverAccepted && (
              <span className="ml-0.5 px-1.5 py-0.5 text-[11px] font-bold bg-teal-600 text-white rounded-md tabular-nums">
                {unreadMessages}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenVideoCall}
            disabled={
              !order.driverAccepted ||
              !order.driverUid ||
              order.status === OrderStatus.MENUNGGU_DRIVER ||
              order.status === OrderStatus.DITOLAK ||
              order.status === OrderStatus.SELESAI
            }
            title={
              order.driverAccepted &&
              order.driverUid &&
              order.status !== OrderStatus.DITOLAK &&
              order.status !== OrderStatus.SELESAI
                ? 'Mulai Video / Voice Call WebRTC dengan Driver'
                : 'Video Call hanya aktif setelah driver menerima orderan'
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Video className="w-4 h-4" />
            <span>Video Call</span>
          </button>
        </div>
      </div>

      {/* 6-Step Real-Time Progress Bar */}
      {isRejected ? (
        <div className="my-5 p-4 bg-rose-50 border border-rose-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-rose-900">
              Driver sedang tidak dapat mengambil pesanan ini.
            </p>
            <p className="text-xs text-rose-700 mt-0.5">
              Anda dapat membuat pesanan baru atau mengubah titik warung.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetOrder}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Pesan Ulang</span>
          </button>
        </div>
      ) : (
        <div className="my-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {DELIVERY_STEPS_1_TO_9.map((step) => {
              const Icon = STEP_ICON_BY_STATUS[step.status];
              const isDoneOrCurrent = currentStepNumber >= step.step;
              const isCurrent = currentStepNumber === step.step;
              const timeStr = stepTimes[step.status];
              return (
                <div
                  key={step.status}
                  className={`p-3 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'bg-emerald-50 border-emerald-500 shadow-xs'
                      : isDoneOrCurrent
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-slate-50 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                        isDoneOrCurrent
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {isDoneOrCurrent ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Icon className="w-4 h-4" />
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {timeStr && isDoneOrCurrent && (
                        <span className="text-[11px] font-extrabold text-emerald-700 tabular-nums">
                          {timeStr}
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          isDoneOrCurrent
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        0{step.step}
                      </span>
                    </div>
                  </div>
                  <p
                    className={`text-xs sm:text-sm font-bold ${
                      isDoneOrCurrent ? 'text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    {step.customerStepTitle}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    {step.customerStepDesc}
                  </p>
                </div>
              );
            })}
          </div>

          {(order.status === OrderStatus.SEDANG_DI_JALAN ||
            order.status === OrderStatus.DIANTAR) && (
            <div className="p-3.5 bg-teal-50 border border-teal-300 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-teal-950 font-bold">
                <Clock className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  Estimasi waktu tiba di rumah customer:{' '}
                  <strong className="tabular-nums">
                    ~{resolvedEtaMinutes} menit
                  </strong>{' '}
                  (Rute jalan Geoapify &amp; OpenFreeMap terkunci).
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenFullscreenGps && (
                  <button
                    type="button"
                    onClick={onOpenFullscreenGps}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    LIHAT RUTE DI APLIKASI
                  </button>
                )}
                <a
                  href={buildExternalGoogleMapsUrl(order.dropoffLocation.coords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold rounded-lg whitespace-nowrap"
                >
                  Google Maps
                </a>
                <a
                  href={buildExternalWazeUrl(order.dropoffLocation.coords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-white hover:bg-teal-100 text-slate-900 border border-slate-300 text-xs font-extrabold rounded-lg whitespace-nowrap"
                >
                  Waze
                </a>
              </div>
            </div>
          )}

          {(order.status === OrderStatus.PEMBAYARAN_BERHASIL ||
            order.paymentConfirmed) && (
            <div className="p-4 bg-emerald-50 border-2 border-emerald-300 rounded-xl space-y-2 text-xs">
              <p className="font-display text-sm font-extrabold text-emerald-950 flex items-center gap-2">
                <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Transaksi pembayaran dari customer sudah berhasil</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-emerald-900">
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-emerald-200">
                  <span className="block text-[10px] font-semibold text-emerald-700">
                    Total Bayar
                  </span>
                  <span className="font-extrabold tabular-nums">
                    {formatRupiah(order.totalEstimate)}
                  </span>
                </div>
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-emerald-200">
                  <span className="block text-[10px] font-semibold text-emerald-700">
                    Metode Bayar
                  </span>
                  <span className="font-extrabold">
                    {order.metodeBayar ||
                      order.paymentMethod ||
                      'COD (Bayar di Tempat)'}
                  </span>
                </div>
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-emerald-200">
                  <span className="block text-[10px] font-semibold text-emerald-700">
                    Waktu Bayar
                  </span>
                  <span className="font-extrabold tabular-nums">
                    {order.paidAtLabel || 'Tercatat di Server'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {onCompleteOrderByCustomer &&
            order.status === OrderStatus.PEMBAYARAN_BERHASIL && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-emerald-50 border-2 border-emerald-400 rounded-xl">
                <p className="text-xs sm:text-sm font-bold text-emerald-950">
                  Pembayaran berhasil dan pesanan sudah Anda terima? Klik tombol
                  SELESAI di samping untuk menyelesaikan order.
                </p>
                <button
                  type="button"
                  onClick={() => onCompleteOrderByCustomer(order.id)}
                  className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>SELESAIKAN PESANAN (SELESAI)</span>
                </button>
              </div>
            )}
        </div>
      )}

      {/* Rating Bintang 1-5 setelah Pesanan Selesai */}
      {order.status === OrderStatus.SELESAI && (
        <div className="mb-5 p-4 bg-teal-50/70 border border-teal-200 rounded-xl">
          {order.customerRating ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-teal-900">
                  Terima kasih atas ulasan Anda untuk{' '}
                  {order.pickupLocation.name}
                </p>
                {order.customerReview && (
                  <p className="text-xs text-slate-700 mt-0.5">
                    "{order.customerReview}"
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= (order.customerRating ?? 0)
                        ? 'text-amber-500 fill-amber-500'
                        : 'text-slate-300'
                    }`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Beri Rating Bintang untuk {order.pickupLocation.name}
                  </p>
                  <p className="text-xs text-slate-600">
                    Pesanan selesai! Nilai kualitas makanan dan pelayanan
                    warung (1–5 bintang).
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = (hoverStars || selectedStars) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setHoverStars(star)}
                        onMouseLeave={() => setHoverStars(0)}
                        onClick={() => setSelectedStars(star)}
                        aria-label={`Beri ${star} bintang`}
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 transition-colors ${
                            active
                              ? 'text-amber-500 fill-amber-500'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="Tulis ulasan singkat (opsional)..."
                  className="flex-1 px-3 py-2 bg-white border border-teal-200 rounded-xl text-xs focus:outline-none focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={() =>
                    onSubmitRating(order.id, selectedStars, reviewText)
                  }
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Kirim Rating ({selectedStars} Bintang)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Driver & Route Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 p-3.5 bg-slate-50 rounded-xl">
            <div className="flex items-center gap-3 min-w-0">
              <OrderDriverAvatar
                rawPhotoUrl={order.driverPhotoUrl}
                name={order.driverFullName || order.driverName}
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {order.driverFullName || order.driverName}
                </p>
                <p className="text-xs text-slate-600 truncate tabular-nums">
                  Driver MUBA DELIVERY FOOD · {order.driverPlate} · Rating{' '}
                  {order.driverRating}
                </p>
                {order.driverPhone && (
                  <p className="text-xs font-bold text-teal-800 mt-0.5 inline-flex items-center gap-1 tabular-nums">
                    <Phone className="w-3 h-3" />
                    <span>HP Driver: {order.driverPhone}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {resolvedEtaMinutes} mnt
              </span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900">
                  Titik Pemesanan: {order.pickupLocation.name}
                </p>
                <p className="text-slate-500">{order.pickupLocation.address}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-slate-900 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900">
                  Tujuan Pengantaran: {order.dropoffLocation.name}
                </p>
                <p className="text-slate-500">
                  {order.dropoffLocation.address}
                </p>
                {order.dropoffLocation.landmark && (
                  <p className="text-teal-700 font-medium mt-0.5">
                    Patokan: {order.dropoffLocation.landmark}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Itemized Order Summary */}
        <div className="bg-slate-50 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold text-slate-700 mb-2.5">
              Rincian Pesanan MUBA DELIVERY FOOD
            </p>
            <ul className="space-y-2 text-xs">
              {order.items.map((item) => {
                const isUnpriced = isItemMenyusul(item.food);
                const itemStatus = resolveItemPriceStatus(item.food);
                const canCustomerEdit =
                  isItemCustomerEditable(item.food) &&
                  order.status !== OrderStatus.SAMPAI &&
                  order.status !== OrderStatus.DITOLAK &&
                  order.status !== OrderStatus.SELESAI;
                const isEditing = editingPriceFoodId === item.food.id;
                const isSavingThis = savingPriceFoodId === item.food.id;
                return (
                  <li
                    key={item.food.id}
                    className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2 text-slate-700"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block font-semibold text-slate-900">
                          <span className="tabular-nums">{item.quantity}x</span>{' '}
                          {item.food.name}
                          {isUnpriced ? ' - Harga Menyusul' : ''}
                        </span>
                        {itemStatus === 'MENYUSUL' && (
                          <span className="mt-1 inline-block text-[10px] font-extrabold text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                            Menunggu harga dari Driver
                          </span>
                        )}
                        {itemStatus === 'MANUAL' && (
                          <span className="mt-1 inline-block text-[10px] font-extrabold text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-2 py-0.5">
                            Harga Manual Customer
                          </span>
                        )}
                        {itemStatus === 'MANUAL_DRIVER' && (
                          <span className="mt-1 inline-block text-[10px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5">
                            Harga Diisi Driver
                          </span>
                        )}
                        {item.notes && (
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            Catatan: {item.notes}
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums shrink-0">
                        {isUnpriced
                          ? 'Menunggu Driver'
                          : formatRupiah(item.food.price * item.quantity)}
                      </span>
                    </div>

                    {onUpdateOrderItemPrice && canCustomerEdit && (
                      <div className="space-y-1.5">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={1}
                                step={500}
                                value={manualPriceDraft}
                                disabled={isSavingThis}
                                onChange={(e) => {
                                  setManualPriceDraft(e.target.value);
                                  setManualPriceError(null);
                                }}
                                placeholder="Harga / porsi (Rp)"
                                className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-teal-400 rounded-lg text-xs font-bold tabular-nums focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={async () => {
                                  const num = Number(
                                    manualPriceDraft.replace(/[^0-9]/g, ''),
                                  );
                                  if (!Number.isFinite(num) || num <= 0) {
                                    setManualPriceError('Isi harga dulu bro');
                                    return;
                                  }
                                  setSavingPriceFoodId(item.food.id);
                                  setManualPriceError(null);
                                  try {
                                    await onUpdateOrderItemPrice(
                                      order.id,
                                      item.food.id,
                                      num,
                                    );
                                    setEditingPriceFoodId(null);
                                    setManualPriceDraft('');
                                  } catch (err) {
                                    setManualPriceError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Gagal menyimpan harga ke Firestore.',
                                    );
                                  } finally {
                                    setSavingPriceFoodId(null);
                                  }
                                }}
                                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-400 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0 inline-flex items-center gap-1"
                              >
                                {isSavingThis && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                <span>Simpan</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() => {
                                  setEditingPriceFoodId(null);
                                  setManualPriceError(null);
                                }}
                                className="px-2 py-1.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                            {manualPriceError && (
                              <p className="text-[11px] font-bold text-rose-600">
                                {manualPriceError}
                              </p>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPriceFoodId(item.food.id);
                              setManualPriceDraft(
                                item.food.price > 0
                                  ? String(item.food.price)
                                  : '',
                              );
                              setManualPriceError(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 rounded-lg text-[11px] font-extrabold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Ubah Harga Manual (Kolom 1)</span>
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-200 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Jarak</span>
              <span className="tabular-nums font-bold text-slate-900">
                {order.distanceKm} KM
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-teal-600" />
                Ongkir Otomatis (Terkunci)
              </span>
              <span className="tabular-nums font-bold text-slate-900">
                {formatRupiah(order.deliveryFeeEstimate)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Harga Makanan</span>
              <span className="tabular-nums font-semibold text-slate-900">
                {order.items.some((i) => isItemMenyusul(i.food))
                  ? order.subtotal > 0
                    ? `${formatRupiah(order.subtotal)} (+ Harga Menyusul)`
                    : 'Menunggu harga dari Driver'
                  : formatRupiah(order.subtotal)}
              </span>
            </div>
            {order.items.some((i) => isItemMenyusul(i.food)) && (
              <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Total sementara belum termasuk item menyusul · Menunggu harga dari Driver
              </p>
            )}
            <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1 border-t border-slate-200">
              <span>TOTAL BAYAR</span>
              <span className="text-teal-700 tabular-nums">
                {formatRupiah(order.totalEstimate)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      {order.status === OrderStatus.SELESAI && (
        <div className="mt-4 pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onResetOrder}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Pesan Lagi</span>
          </button>
        </div>
      )}
    </section>
  );
};
