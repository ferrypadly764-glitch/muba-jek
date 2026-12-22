import {
  FoodCategory,
  FoodItem,
  MenuBookFilter,
  WarungInfo,
} from '../types/muba';
import {DigitalMenuChapter} from './digitalMenuBookData';

export const INFINITY_OFFICIAL_INFO = {
  id: 'warung-infinity-sekayu',
  name: 'Infinity Chicken',
  subtitle: 'Infinity Chicken - Ayam Kriuknya NgaNgenin',
  address:
    'Jl. Merdeka No.574, Serasan Jaya, Kec. Sekayu, Kabupaten Musi Banyuasin, Sumatera Selatan 30711',
  landmark: 'Samping SPBU Laut Sekayu, Muba',
  features:
    'Gerai bawa pulang (takeaway) dengan meja konter depan berwarna merah bertuliskan "INFINITY FRIED CHICKEN", etalase kaca makanan, dan papan lampu LED bertuliskan "INFINITY CHICKEN".',
  phone: '082280690524',
  services: 'Melayani pesan antar (delivery) dan bawa pulang (takeaway)',
  coords: {lat: -2.8850, lng: 103.8420},
  bannerPhotoUrl: '/assets/aistudio/Screenshot_20261208-182510_Maps_c6300389.jpg',
};

export const VERIFIED_INFINITY_WARUNG: WarungInfo = {
  id: INFINITY_OFFICIAL_INFO.id,
  name: INFINITY_OFFICIAL_INFO.name,
  address: `${INFINITY_OFFICIAL_INFO.address} (Patokan: ${INFINITY_OFFICIAL_INFO.landmark})`,
  coords: INFINITY_OFFICIAL_INFO.coords,
  category: 'Ayam Goreng Krispi & Ayam Geprek · Delivery & Takeaway',
  categoryLabel: 'Ayam Goreng Krispi & Ayam Geprek · 13 Menu Asli',
  isOpen: true,
  isVerified: true,
  rating: 4.9,
  reviewCount: 215,
  prepMinutes: 8,
  phone: INFINITY_OFFICIAL_INFO.phone,
  landmark: INFINITY_OFFICIAL_INFO.landmark,
  bannerPhotoUrl: INFINITY_OFFICIAL_INFO.bannerPhotoUrl,
  services: INFINITY_OFFICIAL_INFO.services,
};

export const INFINITY_MENU_FILTERS: MenuBookFilter[] = [
  'Semua',
  'MENU FRIED CHICKEN',
  'MENU LAINNYA',
];

export const INFINITY_CHAPTERS: DigitalMenuChapter[] = [
  {
    id: 'chap-infinity-fried-chicken',
    filterKey: 'MENU FRIED CHICKEN',
    shortTitle: 'MENU FRIED CHICKEN',
    title: '01. MENU FRIED CHICKEN',
    subtitle: 'Ayam goreng crispy renyah gurih, lele crispy & nasi hangat',
    resto: 'Infinity Chicken',
  },
  {
    id: 'chap-infinity-lainnya',
    filterKey: 'MENU LAINNYA',
    shortTitle: 'MENU LAINNYA',
    title: '02. MENU LAINNYA',
    subtitle: 'Nasi kotak, nasi geprek, risol, pentol crispy, sambal & soto ayam',
    resto: 'Infinity Chicken',
  },
];

const IMG_FRIED_CHICKEN =
  '/src/assets/images/inf_fried_chicken_1796810764976.jpg';
const IMG_LELE_CRISPY =
  '/src/assets/images/inf_lele_crispy_1796810765986.jpg';
const IMG_NASI_GEPREK =
  '/src/assets/images/inf_nasi_geprek_1796810765130.jpg';
const IMG_NASI_KOTAK =
  '/src/assets/images/inf_nasi_kotak_1796810766441.jpg';
const IMG_RISOL_PENTOL =
  '/src/assets/images/inf_risol_pentol_1796810764088.jpg';
const IMG_SOTO_SAMBAL =
  '/src/assets/images/inf_soto_sambal_1796810764766.jpg';

const makeInfinityItem = (
  orderIndex: number,
  slug: string,
  name: string,
  price: number,
  category: FoodCategory,
  bookChapter: string,
  bookFilter: Exclude<MenuBookFilter, 'Semua'>,
  imageUrl: string,
  description: string,
  prepTimeMinutes: number,
): FoodItem => ({
  id: `inf-${slug}`,
  warungId: INFINITY_OFFICIAL_INFO.id,
  name,
  restaurantName: INFINITY_OFFICIAL_INFO.name,
  restaurantAddress: INFINITY_OFFICIAL_INFO.address,
  restaurantCoords: INFINITY_OFFICIAL_INFO.coords,
  restaurantPhone: INFINITY_OFFICIAL_INFO.phone,
  category,
  bookChapter,
  bookFilter,
  bookFilters: [bookFilter],
  bookResto: 'Infinity Chicken',
  orderIndex: 140 + orderIndex,
  price,
  stock: 50,
  prepTimeMinutes,
  rating: 4.9,
  description,
  imageUrl,
  photoURL: imageUrl,
  merchantName: INFINITY_OFFICIAL_INFO.name,
  merchantAddress: INFINITY_OFFICIAL_INFO.address,
  merchantWA: INFINITY_OFFICIAL_INFO.phone,
  isAvailable: true,
});

export const INFINITY_MENU_ITEMS: FoodItem[] = [
  // === 1. MENU FRIED CHICKEN (6) ===
  makeInfinityItem(
    1,
    'sayap',
    'Sayap',
    9000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-fried-chicken',
    'MENU FRIED CHICKEN',
    IMG_FRIED_CHICKEN,
    'Sayap ayam fried chicken balut tepung renyah keemasan khas Infinity Chicken.',
    8,
  ),
  makeInfinityItem(
    2,
    'paha-atas',
    'Paha Atas',
    10000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-fried-chicken',
    'MENU FRIED CHICKEN',
    IMG_FRIED_CHICKEN,
    'Potongan paha atas fried chicken juicy lembut dengan kulit tepung kriuk.',
    8,
  ),
  makeInfinityItem(
    3,
    'paha-bawah',
    'Paha Bawah',
    10000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-fried-chicken',
    'MENU FRIED CHICKEN',
    IMG_FRIED_CHICKEN,
    'Drumstick paha bawah fried chicken goreng garing gurih hingga ke tulang.',
    8,
  ),
  makeInfinityItem(
    4,
    'dada',
    'Dada',
    10000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-fried-chicken',
    'MENU FRIED CHICKEN',
    IMG_FRIED_CHICKEN,
    'Potongan dada ayam fried chicken porsi mantap berbalut tepung krispi gurih.',
    8,
  ),
  makeInfinityItem(
    5,
    'lele-crispy',
    'Lele Crispy',
    8000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-fried-chicken',
    'MENU FRIED CHICKEN',
    IMG_LELE_CRISPY,
    'Ikan lele fillet/utuh goreng tepung crispy renyah gurih siap santap.',
    10,
  ),
  makeInfinityItem(
    6,
    'nasi',
    'Nasi',
    4000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-fried-chicken',
    'MENU FRIED CHICKEN',
    IMG_NASI_KOTAK,
    'Seporsi nasi putih hangat pulen pendamping fried chicken crispy.',
    3,
  ),

  // === 2. MENU LAINNYA (7) ===
  makeInfinityItem(
    7,
    'nasi-kotak',
    'Nasi Kotak',
    15000,
    FoodCategory.PAKET_HEMAT,
    'chap-infinity-lainnya',
    'MENU LAINNYA',
    IMG_NASI_KOTAK,
    'Paket Nasi Kotak praktis berisi nasi hangat, ayam crispy, dan pelengkap.',
    10,
  ),
  makeInfinityItem(
    8,
    'nasi-geprek',
    'Nasi Geprek',
    17000,
    FoodCategory.PAKET_HEMAT,
    'chap-infinity-lainnya',
    'MENU LAINNYA',
    IMG_NASI_GEPREK,
    'Nasi hangat dengan ayam crispy digeprek sambal bawang pedas mantap & lalapan.',
    10,
  ),
  makeInfinityItem(
    9,
    'risol',
    'Risol',
    1000,
    FoodCategory.SNACK,
    'chap-infinity-lainnya',
    'MENU LAINNYA',
    IMG_RISOL_PENTOL,
    'Risol goreng renyah gurih cocok untuk camilan hangat kapan saja.',
    5,
  ),
  makeInfinityItem(
    10,
    'pentol-crispy',
    'Pentol Crispy',
    2000,
    FoodCategory.SNACK,
    'chap-infinity-lainnya',
    'MENU LAINNYA',
    IMG_RISOL_PENTOL,
    'Pentol bakso goreng balut tepung crispy renyah favorit segala usia.',
    5,
  ),
  makeInfinityItem(
    11,
    'sambal-tetelan',
    'Sambal Tetelan',
    7000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-lainnya',
    'MENU LAINNYA',
    IMG_SOTO_SAMBAL,
    'Sambal pedas gurih dengan potongan tetelan empuk berbumbu khas.',
    5,
  ),
  makeInfinityItem(
    12,
    'sambal-kriuk',
    'Sambal Kriuk',
    10000,
    FoodCategory.SNACK,
    'chap-infinity-lainnya',
    'MENU LAINNYA',
    IMG_SOTO_SAMBAL,
    'Sambal bawang goreng kriuk pedas renyah pendamping nasi dan ayam.',
    4,
  ),
  makeInfinityItem(
    13,
    'soto-ayam',
    'Soto Ayam',
    10000,
    FoodCategory.MAKANAN_BERAT,
    'chap-infinity-lainnya',
    'MENU LAINNYA',
    IMG_SOTO_SAMBAL,
    'Soto ayam kuah kuning segar hangat lengkap dengan suwiran ayam dan soun.',
    10,
  ),
];
