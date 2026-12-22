import {signInAnonymously} from 'firebase/auth';
import {collection, doc} from 'firebase/firestore';
import {db, photoAuth, photoDb} from '../firebase';

// Driver profile/package/proofs use Server 1 (db), while Gudang 2 (photoDb) stores compressed photos
export const DRIVER_DB = db;

export const driverDocRef = (uid: string) => doc(DRIVER_DB, 'drivers', uid);
export const driverCollectionRef = () => collection(DRIVER_DB, 'drivers');
export const driverProofsRef = () => collection(DRIVER_DB, 'driver_topup_proofs');
export const driverProofDocRef = (proofId: string) =>
  doc(DRIVER_DB, 'driver_topup_proofs', proofId);
export const driverPhotosRef = (uid: string) =>
  collection(photoDb, 'drivers', uid, 'photos');
export const driverAllPhotosRef = () => collection(photoDb, 'photos');

export function isDriverDbPermissionDenied(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as {code?: string}).code) : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    msg.includes('Missing or insufficient permissions')
  );
}

let pendingDriverDbAuthPromise: Promise<boolean> | null = null;

export async function ensureDriverDbAuth(): Promise<boolean> {
  if (photoAuth.currentUser) return true;
  if (pendingDriverDbAuthPromise) {
    return pendingDriverDbAuthPromise;
  }

  pendingDriverDbAuthPromise = (async () => {
    try {
      await photoAuth.authStateReady();
    } catch {
      // Ignore authStateReady error and check currentUser below
    }
    if (photoAuth.currentUser) {
      return true;
    }
    try {
      await signInAnonymously(photoAuth);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    pendingDriverDbAuthPromise = null;
  });

  return pendingDriverDbAuthPromise;
}
