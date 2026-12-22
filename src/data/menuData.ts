import {DriverWallet, LatLng, LocationPoint, WarungInfo} from '../types/muba';
import {
  AMOEBA_MENU_ITEMS,
  AMOEBA_OFFICIAL_INFO,
} from './digitalMenuBookData';
import {
  INFINITY_MENU_ITEMS,
  VERIFIED_INFINITY_WARUNG,
} from './infinityMenuData';

export const SEKAYU_CENTER: LatLng = {
  lat: -2.8825,
  lng: 103.8458,
};

export const VERIFIED_AMOEBA_WARUNG: WarungInfo = {
  id: 'warung-amoeba-sekayu',
  name: AMOEBA_OFFICIAL_INFO.name,
  address: AMOEBA_OFFICIAL_INFO.address,
  coords: AMOEBA_OFFICIAL_INFO.coords,
  category: 'Resto Keluarga, Kopi & Aneka Menu',
  categoryLabel: 'Resto Keluarga, Kopi & Aneka Menu · 140 Menu Asli',
  isOpen: true,
  isVerified: true,
  rating: 4.9,
  reviewCount: 348,
  prepMinutes: 12,
  phone: AMOEBA_OFFICIAL_INFO.phone,
  bannerPhotoUrl: '/assets/aistudio/Screenshot_20261208-141816_Maps_d7f6ab36.jpg',
};

export const VERIFIED_WARUNGS: WarungInfo[] = [
  VERIFIED_AMOEBA_WARUNG,
  VERIFIED_INFINITY_WARUNG,
];

export {VERIFIED_INFINITY_WARUNG, INFINITY_MENU_ITEMS};

// Total 140 menu asli Amoeba Resto & Coffee + 13 menu asli Infinity Chicken = 153 menu terverifikasi
export const VERIFIED_AMOEBA_MENU_ITEMS = AMOEBA_MENU_ITEMS;
export const VERIFIED_INFINITY_MENU_ITEMS = INFINITY_MENU_ITEMS;
export const VERIFIED_ALL_MENU_ITEMS = [
  ...AMOEBA_MENU_ITEMS,
  ...INFINITY_MENU_ITEMS,
];

export const DEFAULT_PICKUP_LOCATION: LocationPoint = {
  name: VERIFIED_AMOEBA_WARUNG.name,
  address: VERIFIED_AMOEBA_WARUNG.address,
  coords: VERIFIED_AMOEBA_WARUNG.coords,
};

export const DEFAULT_DROPOFF_LOCATION: LocationPoint = {
  name: 'Rumah Customer',
  address: 'Jl. Merdeka Sekayu, Kab. Musi Banyuasin',
  coords: {lat: -2.8842, lng: 103.8484},
  landmark: 'Dekat Simpang Empat Sekayu',
};

export const INITIAL_PICKUP = DEFAULT_PICKUP_LOCATION;
export const INITIAL_DROPOFF = DEFAULT_DROPOFF_LOCATION;

export const PRESET_CUSTOMER_LOCATIONS: LocationPoint[] = [
  DEFAULT_DROPOFF_LOCATION,
];

export const SAVED_CUSTOMER_ADDRESSES: LocationPoint[] = PRESET_CUSTOMER_LOCATIONS;

export const SAVED_PICKUP_PRESETS: LocationPoint[] = [
  DEFAULT_PICKUP_LOCATION,
  {
    name: VERIFIED_INFINITY_WARUNG.name,
    address: VERIFIED_INFINITY_WARUNG.address,
    coords: VERIFIED_INFINITY_WARUNG.coords,
    landmark: VERIFIED_INFINITY_WARUNG.landmark,
  },
];

export const INITIAL_DRIVER_WALLET: DriverWallet = {
  balance: 0,
  todayEarnings: 0,
  weekEarnings: 0,
  totalDelivered: 0,
};
