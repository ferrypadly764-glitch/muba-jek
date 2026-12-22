import {useEffect, useState} from 'react';
import {
  getCachedSecondFirestorePhoto,
  isSecondFirestorePhotoRef,
  resolvePhotoSrcFromSecondFirestore,
} from '../services/firebaseService';

export function useResolvedPhotoUrl(rawUrl?: string | null): string {
  const [resolved, setResolved] = useState<string>(() => {
    if (!rawUrl) return '';
    if (!isSecondFirestorePhotoRef(rawUrl)) return rawUrl;
    return getCachedSecondFirestorePhoto(rawUrl) || '';
  });

  useEffect(() => {
    if (!rawUrl) {
      setResolved('');
      return;
    }
    if (!isSecondFirestorePhotoRef(rawUrl)) {
      setResolved(rawUrl);
      return;
    }
    const cached = getCachedSecondFirestorePhoto(rawUrl);
    if (cached) {
      setResolved(cached);
      return;
    }
    let active = true;
    void resolvePhotoSrcFromSecondFirestore(rawUrl).then((val) => {
      if (active) {
        setResolved(val || '');
      }
    });
    return () => {
      active = false;
    };
  }, [rawUrl]);

  return resolved;
}
