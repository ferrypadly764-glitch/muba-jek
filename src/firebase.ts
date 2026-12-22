import {initializeApp} from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Konfigurasi Firebase utama (untuk data tulisan, TIDAK diubah)
export const firebasePrimary = firebaseConfig;

// Konfigurasi Firebase gudang kedua (KHUSUS untuk koleksi photos di ojek-online-sekayu)
export const firebasePhoto = {
  apiKey: 'AIzaSyBqx8czeTvALtHaAtGxXbFjmm--AO1XW-M',
  authDomain: 'ojek-online-sekayu.firebaseapp.com',
  projectId: 'ojek-online-sekayu',
  storageBucket: 'ojek-online-sekayu.firebasestorage.app',
  messagingSenderId: '484112963027',
  appId: '1:484112963027:web:f329593151f639a97ecb26',
};

export const app = initializeApp(firebasePrimary);
export const auth = getAuth(app);
export const db = getFirestore(app, firebasePrimary.firestoreDatabaseId);

export const photoApp = initializeApp(firebasePhoto, 'firebasePhoto');
export const photoDb = getFirestore(photoApp);
export const photoAuth = getAuth(photoApp);

void setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Gagal mengatur browserLocalPersistence Firebase Auth:', err);
});

void setPersistence(photoAuth, browserLocalPersistence).catch((err) => {
  console.warn('Gagal mengatur browserLocalPersistence Firebase Photo Auth:', err);
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let firestoreWriteQuotaTripped = false;

export function isFirestoreWriteQuotaTripped(): boolean {
  return firestoreWriteQuotaTripped;
}

export function isFirestoreQuotaError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: string}).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('Quota exceeded')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): void {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };

  if (isFirestoreQuotaError(error)) {
    const alreadyTripped = firestoreWriteQuotaTripped;
    firestoreWriteQuotaTripped = true;
    if (!alreadyTripped) {
      console.warn('Firestore Quota Exceeded:', JSON.stringify(errInfo));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('firestore-quota-exceeded', {detail: errInfo}),
        );
      }
    }
    return;
  }

  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      firestoreWriteQuotaTripped = true;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('firestore-quota-exceeded'));
      }
      return;
    }
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error(
        'Please check your Firebase configuration. Firestore client is offline.',
      );
    }
  }
}
