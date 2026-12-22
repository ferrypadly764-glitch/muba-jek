import {CartItem, FoodItem, ItemPriceStatus} from '../types/muba';

export function resolveItemPriceStatus(
  food: Pick<FoodItem, 'price' | 'isCustom' | 'priceStatus'>,
): ItemPriceStatus {
  if (
    food.priceStatus === 'MANUAL' ||
    food.priceStatus === 'MENYUSUL' ||
    food.priceStatus === 'MANUAL_DRIVER' ||
    food.priceStatus === 'FIXED'
  ) {
    return food.priceStatus;
  }
  if (food.price <= 0) {
    return 'MENYUSUL';
  }
  if (food.isCustom) {
    return 'MANUAL';
  }
  return 'FIXED';
}

export function isItemMenyusul(
  food: Pick<FoodItem, 'price' | 'isCustom' | 'priceStatus'>,
): boolean {
  return resolveItemPriceStatus(food) === 'MENYUSUL' || food.price <= 0;
}

export function isItemCustomerManual(
  food: Pick<FoodItem, 'price' | 'isCustom' | 'priceStatus'>,
): boolean {
  return resolveItemPriceStatus(food) === 'MANUAL' && food.price > 0;
}

export function isItemDriverEditable(
  food: Pick<FoodItem, 'price' | 'isCustom' | 'priceStatus'>,
): boolean {
  const status = resolveItemPriceStatus(food);
  return status === 'MENYUSUL' || status === 'MANUAL_DRIVER';
}

export function isItemCustomerEditable(
  food: Pick<FoodItem, 'price' | 'isCustom' | 'priceStatus'>,
): boolean {
  return resolveItemPriceStatus(food) === 'MANUAL';
}

export function calculateOrderAndCartSubtotal(items: CartItem[]): number {
  return items.reduce((sum, item) => {
    if (isItemMenyusul(item.food)) return sum;
    return item.food.price > 0 ? sum + item.food.price * item.quantity : sum;
  }, 0);
}

export function calculateOrderAndCartTotals(
  items: CartItem[],
  lockedDeliveryFee: number,
): {
  subtotal: number;
  hasMenyusulItems: boolean;
  deliveryFeeEstimate: number;
  totalEstimate: number;
} {
  const subtotal = calculateOrderAndCartSubtotal(items);
  const hasMenyusulItems = items.some((item) => isItemMenyusul(item.food));
  const deliveryFeeEstimate = Math.max(5000, Math.round(lockedDeliveryFee || 5000));
  return {
    subtotal,
    hasMenyusulItems,
    deliveryFeeEstimate,
    totalEstimate: subtotal + deliveryFeeEstimate,
  };
}
