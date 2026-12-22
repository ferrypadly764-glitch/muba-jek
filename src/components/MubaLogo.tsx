import React from 'react';

export const MUBA_LOGO_SRC =
  '/assets/aistudio/Black_Retro_Motorcycle_Circle_Logo__2__74aedb3d.jpg';

interface MubaLogoProps {
  compact?: boolean;
}

export const MubaLogo: React.FC<MubaLogoProps> = ({compact = false}) => {
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <img
        src={MUBA_LOGO_SRC}
        alt="Logo Resmi MUBA DELIVERY FOOD"
        width={compact ? 36 : 42}
        height={compact ? 36 : 42}
        className="rounded-full object-cover border-2 border-teal-500 bg-white shrink-0 shadow-sm"
      />
      <div className="flex flex-col leading-none">
        <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-slate-900">
          MUBA <span className="text-teal-600">DELIVERY FOOD</span>
        </span>
        <span className="text-[9px] font-bold tracking-widest text-slate-500 uppercase mt-0.5">
          Estd 2026 · Sekayu
        </span>
      </div>
    </div>
  );
};
