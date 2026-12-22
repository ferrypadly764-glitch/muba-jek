import {ActiveOrder, OrderStatus} from '../types/muba';

export interface DeliveryStepDefinition {
  step: number;
  status: OrderStatus;
  driverButtonLabel: string;
  customerStepTitle: string;
  customerStepDesc: string;
  customerHeadline: string;
  customerNotifTitle: string;
  customerNotifMessage: string;
}

export const DELIVERY_STEPS_1_TO_9: readonly DeliveryStepDefinition[] = [
  {
    step: 1,
    status: OrderStatus.DIPESAN,
    driverButtonLabel: '1. TERIMA ORDER',
    customerStepTitle: 'Order Diterima Driver',
    customerStepDesc: 'Driver menerima & mengunci pesanan',
    customerHeadline: 'Order Diterima Driver',
    customerNotifTitle: 'Order Diterima Driver!',
    customerNotifMessage: 'Driver telah menerima dan mengunci pesanan Anda.',
  },
  {
    step: 2,
    status: OrderStatus.MENUJU_RESTO,
    driverButtonLabel: '2. MENUJU RESTO',
    customerStepTitle: 'Menuju Resto',
    customerStepDesc: 'Driver menuju ke titik resto / warung',
    customerHeadline:
      'Driver sedang menuju ke lokasi pesanan anda di titik alamat resto / warung',
    customerNotifTitle: 'Step 2 · Driver Menuju Resto',
    customerNotifMessage: 'Driver sedang menuju ke resto / warung pesanan Anda.',
  },
  {
    step: 3,
    status: OrderStatus.SUDAH_DI_WARUNG,
    driverButtonLabel: '3. SUDAH DI WARUNG',
    customerStepTitle: 'Sudah di Warung',
    customerStepDesc: 'Driver sudah sampai di titik warung / resto',
    customerHeadline: 'Driver sudah sampai di warung / resto',
    customerNotifTitle: 'Step 3 · Driver Sudah di Warung',
    customerNotifMessage: 'Driver sudah tiba di lokasi warung / resto.',
  },
  {
    step: 4,
    status: OrderStatus.SUDAH_AMBIL_PESANAN,
    driverButtonLabel: '4. SUDAH AMBIL PESANAN',
    customerStepTitle: 'Sudah Ambil Pesanan',
    customerStepDesc: 'Driver sudah mengambil pesanan Anda dari warung',
    customerHeadline: 'Driver sudah mengambil pesanan Anda',
    customerNotifTitle: 'Step 4 · Pesanan Sudah Diambil',
    customerNotifMessage: 'Driver sudah mengambil pesanan Anda di warung.',
  },
  {
    step: 5,
    status: OrderStatus.DISIAPKAN,
    driverButtonLabel: '5. DISIAPKAN',
    customerStepTitle: 'Disiapkan',
    customerStepDesc: 'Pesanan diperiksa & dikemas siap antar',
    customerHeadline: 'Pesanan sedang disiapkan & dicek driver',
    customerNotifTitle: 'Step 5 · Pesanan Disiapkan',
    customerNotifMessage:
      'Pesanan Anda sudah disiapkan & dicek driver untuk pengantaran.',
  },
  {
    step: 6,
    status: OrderStatus.SEDANG_DI_JALAN,
    driverButtonLabel: '6. SEDANG DI JALAN',
    customerStepTitle: 'Sedang di Jalan',
    customerStepDesc: 'Driver mulai berangkat menuju alamat Anda',
    customerHeadline:
      'Driver sedang di jalan menuju lokasi anda di titik alamat rumah customer',
    customerNotifTitle: 'Step 6 · Driver Sedang di Jalan',
    customerNotifMessage:
      'Driver mulai berangkat menuju lokasi Anda. Pantau GPS live!',
  },
  {
    step: 7,
    status: OrderStatus.DIANTAR,
    driverButtonLabel: '7. DIANTAR KE CUSTOMER',
    customerStepTitle: 'Diantar ke Customer',
    customerStepDesc: 'Driver mengantar pesanan langsung ke titik Anda',
    customerHeadline: 'Driver sedang mengantar pesanan ke lokasi Anda',
    customerNotifTitle: 'Step 7 · Pesanan Diantar ke Lokasi Anda',
    customerNotifMessage:
      'Driver sedang mengantar pesanan mendekati alamat Anda.',
  },
  {
    step: 8,
    status: OrderStatus.SAMPAI,
    driverButtonLabel: '8. SAMPAI DI LOKASI CUSTOMER',
    customerStepTitle: 'Sampai di Lokasi',
    customerStepDesc: 'Driver tiba di lokasi pengantaran customer',
    customerHeadline:
      'Driver sudah sampai di lokasi Customer · Silakan lakukan pembayaran',
    customerNotifTitle: 'Step 8 · Driver Sampai di Lokasi!',
    customerNotifMessage:
      'Driver sudah tiba di lokasi Anda. Silakan lakukan pembayaran.',
  },
  {
    step: 9,
    status: OrderStatus.PEMBAYARAN_BERHASIL,
    driverButtonLabel: '9. PEMBAYARAN BERHASIL',
    customerStepTitle: 'Pembayaran Berhasil',
    customerStepDesc: 'Pembayaran dikonfirmasi · Menunggu Customer tekan SELESAI',
    customerHeadline:
      'Pembayaran berhasil — Menunggu Anda menekan tombol SELESAI',
    customerNotifTitle: 'Step 9 · Pembayaran Berhasil!',
    customerNotifMessage:
      'Pembayaran berhasil dikonfirmasi Driver. Tekan tombol SELESAI untuk menuntaskan pesanan.',
  },
] as const;

export const ORDER_FLOW_NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  [OrderStatus.MENUNGGU_DRIVER]: OrderStatus.DIPESAN,
  [OrderStatus.DIPESAN]: OrderStatus.MENUJU_RESTO,
  [OrderStatus.MENUJU_RESTO]: OrderStatus.SUDAH_DI_WARUNG,
  [OrderStatus.SUDAH_DI_WARUNG]: OrderStatus.SUDAH_AMBIL_PESANAN,
  [OrderStatus.SUDAH_AMBIL_PESANAN]: OrderStatus.DISIAPKAN,
  [OrderStatus.DISIAPKAN]: OrderStatus.SEDANG_DI_JALAN,
  [OrderStatus.SEDANG_DI_JALAN]: OrderStatus.DIANTAR,
  [OrderStatus.DIANTAR]: OrderStatus.SAMPAI,
  [OrderStatus.SAMPAI]: OrderStatus.PEMBAYARAN_BERHASIL,
};

export function getDeliveryStepNumber(status: OrderStatus | string): number {
  if (status === OrderStatus.SELESAI) return 10;
  const found = DELIVERY_STEPS_1_TO_9.find((s) => s.status === status);
  return found ? found.step : 0;
}

export function getDeliveryStepMeta(
  status: OrderStatus | string,
): DeliveryStepDefinition | null {
  return DELIVERY_STEPS_1_TO_9.find((s) => s.status === status) ?? null;
}

export function getOrderHeadlineByStatus(status: OrderStatus | string): string {
  if (status === OrderStatus.DITOLAK) return 'Pesanan Ditolak Driver';
  if (status === OrderStatus.MENUNGGU_DRIVER) return 'Menunggu Driver Online';
  if (status === OrderStatus.SELESAI) return 'Pesanan Selesai';
  const meta = getDeliveryStepMeta(status);
  return meta ? meta.customerHeadline : String(status || 'Menunggu Update');
}

const STEP_TIMES_STORAGE_PREFIX = 'muba_order_step_times_v1_';

export function readStoredStepTimes(orderId: string): Record<string, string> {
  if (!orderId || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(
      `${STEP_TIMES_STORAGE_PREFIX}${orderId}`,
    );
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        clean[k] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function recordOrderStepTime(
  orderId: string,
  status: OrderStatus,
  timeLabel?: string,
): Record<string, string> {
  const existing = readStoredStepTimes(orderId);
  if (!orderId) return existing;
  const cleanLabel =
    (timeLabel && timeLabel.trim()) ||
    existing[status] ||
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  if (existing[status] === cleanLabel) {
    return existing;
  }
  const next = {...existing, [status]: cleanLabel};
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `${STEP_TIMES_STORAGE_PREFIX}${orderId}`,
        JSON.stringify(next),
      );
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function resolveOrderStepTimes(
  order: ActiveOrder,
): Record<string, string> {
  const times = readStoredStepTimes(order.id);
  if (order.acceptedAtLabel && !times[OrderStatus.DIPESAN]) {
    times[OrderStatus.DIPESAN] = order.acceptedAtLabel;
  }
  if (order.paidAtLabel && !times[OrderStatus.PEMBAYARAN_BERHASIL]) {
    times[OrderStatus.PEMBAYARAN_BERHASIL] = order.paidAtLabel;
  }
  if (
    order.updatedAtLabel &&
    order.status !== OrderStatus.MENUNGGU_DRIVER &&
    order.status !== OrderStatus.DITOLAK &&
    !times[order.status]
  ) {
    times[order.status] = order.updatedAtLabel;
  }
  return times;
}
