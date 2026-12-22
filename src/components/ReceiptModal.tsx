import React from 'react';
import {CheckCircle2, MapPin, Printer, Star, X} from 'lucide-react';
import {ActiveOrder, OrderStatus} from '../types/muba';
import {getOrderHeadlineByStatus} from '../utils/deliverySteps';
import {isItemMenyusul} from '../utils/manualItemPricing';
import {MUBA_LOGO_SRC} from './MubaLogo';

interface ReceiptModalProps {
  order: ActiveOrder | null;
  isOpen: boolean;
  onClose: () => void;
}

function getStatusLabel(status: OrderStatus): string {
  return getOrderHeadlineByStatus(status);
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  order,
  isOpen,
  onClose,
}) => {
  if (!isOpen || !order) return null;

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Struk Pesanan MUBA DELIVERY FOOD"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Struk */}
        <div className="px-5 py-4 bg-teal-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src={MUBA_LOGO_SRC}
              alt="Logo Resmi MUBA DELIVERY FOOD"
              className="w-9 h-9 rounded-full object-cover bg-white border border-white/40 shrink-0"
            />
            <div>
              <p className="font-display font-extrabold text-base tracking-tight">
                MUBA DELIVERY FOOD
              </p>
              <p className="text-[11px] text-teal-100">
                Struk Digital Pesanan Resmi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup struk"
            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Isi Struk */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-300">
            <div>
              <p className="text-slate-500">Nomor Pesanan</p>
              <p className="font-display font-bold text-sm text-slate-900 tabular-nums">
                {order.id}
              </p>
            </div>
            <div className="text-right">
              <p className="text-slate-500">Status Pesanan</p>
              <p className="font-bold text-teal-700 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{getStatusLabel(order.status)}</span>
              </p>
            </div>
          </div>

          <div className="space-y-2 pb-3 border-b border-dashed border-slate-300">
            <div>
              <p className="text-slate-500">Nama Warung / Restoran</p>
              <p className="font-bold text-sm text-slate-900 mt-0.5">
                {order.pickupLocation.name}
              </p>
              <p className="text-slate-600">{order.pickupLocation.address}</p>
            </div>

            <div className="pt-1 flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-slate-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-slate-500">Alamat Antar Customer</p>
                <p className="font-semibold text-slate-900">
                  {order.dropoffLocation.name}
                </p>
                <p className="text-slate-600">{order.dropoffLocation.address}</p>
                {order.dropoffLocation.landmark && (
                  <p className="text-teal-700 font-medium mt-0.5">
                    Patokan: {order.dropoffLocation.landmark}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between">
              <span className="text-slate-500">Driver MUBA DELIVERY FOOD</span>
              <span className="font-semibold text-slate-900">
                {order.driverName} · {order.driverPlate}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500">Waktu Pesan</span>
              <span className="font-medium text-slate-800 tabular-nums">
                {order.dateLabel}, {order.createdAt}
              </span>
            </div>
          </div>

          {/* Daftar Makanan */}
          <div className="space-y-2 pb-3 border-b border-dashed border-slate-300">
            <p className="font-bold text-slate-800">Daftar Makanan</p>
            <ul className="space-y-2">
              {order.items.map((item) => {
                const menyusul = isItemMenyusul(item.food);
                return (
                  <li
                    key={item.food.id}
                    className="flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        <span className="tabular-nums">{item.quantity}x</span>{' '}
                        {item.food.name}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {menyusul
                          ? 'Harga Menyusul (Diisi Driver)'
                          : `@ ${formatRupiah(item.food.price)}`}
                      </p>
                      {item.notes && (
                        <p className="text-[11px] text-teal-700 mt-0.5">
                          Catatan: {item.notes}
                        </p>
                      )}
                    </div>
                    <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                      {menyusul
                        ? 'Menunggu Driver'
                        : formatRupiah(item.food.price * item.quantity)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Perhitungan Harga */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>Jarak Antar</span>
              <span className="tabular-nums font-semibold">{order.distanceKm} KM</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Harga Makanan</span>
              <span className="tabular-nums">
                {order.items.some((i) => isItemMenyusul(i.food))
                  ? order.subtotal > 0
                    ? `${formatRupiah(order.subtotal)} (+ Harga Menyusul)`
                    : 'Menunggu harga dari Driver'
                  : formatRupiah(order.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Ongkir Otomatis (Terkunci)</span>
              <span className="tabular-nums font-semibold">
                {formatRupiah(order.deliveryFeeEstimate)}
              </span>
            </div>
            {order.items.some((i) => isItemMenyusul(i.food)) && (
              <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Total sementara belum termasuk item menyusul · Menunggu harga dari Driver
              </p>
            )}
            <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
              <span>TOTAL BAYAR</span>
              <span className="text-teal-700 tabular-nums">
                {formatRupiah(order.totalEstimate)}
              </span>
            </div>
          </div>

          {order.customerRating && (
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl flex items-center justify-between">
              <span className="font-semibold text-teal-900">
                Rating Anda untuk Warung
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-amber-600 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                {order.customerRating}/5
              </span>
            </div>
          )}

          {(order.paymentConfirmed ||
            order.status === OrderStatus.PEMBAYARAN_BERHASIL ||
            order.status === OrderStatus.SAMPAI ||
            order.status === OrderStatus.SELESAI) && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1 text-emerald-900">
              <p className="font-bold">
                Status Pembayaran: Transaksi pembayaran berhasil
              </p>
              <p className="text-[11px]">
                Metode: {order.metodeBayar || order.paymentMethod || 'COD'}
                {order.paidAtLabel ? ` · Waktu Bayar: ${order.paidAtLabel}` : ''}
              </p>
            </div>
          )}

          <p className="text-[11px] text-slate-500 text-center pt-1">
            Nota digital resmi MUBA DELIVERY FOOD (Pembayaran COD / Tunai di
            Tempat).
          </p>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 px-4 bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Struk</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl cursor-pointer"
          >
            Tutup Nota
          </button>
        </div>
      </div>
    </div>
  );
};
