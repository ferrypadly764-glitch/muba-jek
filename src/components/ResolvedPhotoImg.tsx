import React from 'react';
import {useResolvedPhotoUrl} from '../hooks/useResolvedPhotoUrl';

interface ResolvedPhotoImgProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallbackSrc?: string;
}

export const ResolvedPhotoImg: React.FC<ResolvedPhotoImgProps> = ({
  src,
  fallbackSrc,
  alt,
  ...rest
}) => {
  const resolved = useResolvedPhotoUrl(src);
  const finalSrc = resolved || fallbackSrc || '';
  if (!finalSrc) {
    return (
      <div
        aria-label={alt || 'Memuat foto'}
        className={`${rest.className || ''} flex items-center justify-center bg-slate-100 text-[10px] font-semibold text-slate-400`}
      >
        Memuat...
      </div>
    );
  }
  return <img src={finalSrc} alt={alt} {...rest} />;
};
