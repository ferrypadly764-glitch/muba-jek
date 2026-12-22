import React, {useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {ArrowRight} from 'lucide-react';
import {MUBA_LOGO_SRC} from './MubaLogo';

interface IntroGatesProps {
  onComplete: () => void;
}

const GATE_DURATIONS_SEC = [10, 25, 15] as const;

export const IntroGates: React.FC<IntroGatesProps> = ({onComplete}) => {
  const [gateIndex, setGateIndex] = useState<0 | 1 | 2>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(
    GATE_DURATIONS_SEC[0],
  );
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const durationSec = GATE_DURATIONS_SEC[gateIndex];
    const durationMs = durationSec * 1000;
    const endTime = Date.now() + durationMs;
    setSecondsLeft(durationSec);

    const countdownInterval = window.setInterval(() => {
      const remainingMs = Math.max(0, endTime - Date.now());
      setSecondsLeft(Math.ceil(remainingMs / 1000));
    }, 250);

    const advanceTimer = window.setTimeout(() => {
      if (gateIndex < 2) {
        setGateIndex((prev) => (prev + 1) as 0 | 1 | 2);
      } else {
        onCompleteRef.current();
      }
    }, durationMs);

    return () => {
      window.clearInterval(countdownInterval);
      window.clearTimeout(advanceTimer);
    };
  }, [gateIndex]);

  const currentDuration = GATE_DURATIONS_SEC[gateIndex];

  return (
    <motion.div
      initial={{opacity: 1}}
      exit={{opacity: 0}}
      transition={{duration: 0.45, ease: [0.16, 1, 0.3, 1]}}
      className="fixed inset-0 z-50 bg-white text-slate-900 flex flex-col justify-between overflow-hidden"
    >
      {/* Subtle Clean Tosca Ambient Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(20,184,166,0.10),rgba(255,255,255,0)_62%)]"
      />

      {/* Top Bar: Step Indicator & Optional Skip */}
      <header className="relative z-10 max-w-5xl w-full mx-auto px-5 sm:px-8 pt-5 sm:pt-7 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-500 tabular-nums">
          <span className="text-teal-700 font-bold">
            Gerbang 0{gateIndex + 1} / 03
          </span>
          <span aria-hidden="true">·</span>
          <span>{secondsLeft} detik</span>
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-teal-700 bg-slate-100 hover:bg-teal-50 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Lewati</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* Center Stage with Aesthetic Gate Transitions */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-8 py-6">
        <AnimatePresence mode="wait">
          {gateIndex === 0 && (
            <motion.section
              key="gate-1"
              initial={{opacity: 0, scale: 0.94, y: 14}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 1.03, y: -14}}
              transition={{duration: 0.65, ease: [0.16, 1, 0.3, 1]}}
              className="max-w-xl w-full text-center flex flex-col items-center space-y-6"
            >
              <div className="p-3 sm:p-4 rounded-full bg-white border-2 border-teal-500 shadow-2xl shadow-teal-900/10">
                <img
                  src={MUBA_LOGO_SRC}
                  alt="Logo Resmi MUBA DELIVERY FOOD"
                  className="w-52 h-52 sm:w-64 sm:h-64 rounded-full object-contain"
                />
              </div>

              <div className="space-y-1.5">
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                  MUBA <span className="text-teal-600">DELIVERY FOOD</span>
                </h1>
                <p className="text-xs sm:text-sm font-semibold tracking-widest text-slate-500">
                  ESTD 2026 · LAYANAN PESAN ANTAR MAKANAN
                </p>
              </div>
            </motion.section>
          )}

          {gateIndex === 1 && (
            <motion.section
              key="gate-2"
              initial={{opacity: 0, y: 20, scale: 0.98}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: -20, scale: 0.98}}
              transition={{duration: 0.7, ease: [0.16, 1, 0.3, 1]}}
              className="max-w-3xl w-full text-center flex flex-col items-center space-y-6"
            >
              <img
                src={MUBA_LOGO_SRC}
                alt="Logo Resmi MUBA DELIVERY FOOD"
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-contain border border-teal-100 shadow-lg shadow-teal-900/5 bg-white p-1"
              />

              <div className="w-16 h-1 rounded-full bg-teal-600" />

              <div className="space-y-5">
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-teal-700 tracking-tight leading-tight text-balance">
                  SELAMAT DATANG DI MUBA DELIVERY FOOD
                </h1>

                <p className="font-display text-base sm:text-xl font-bold text-slate-900 leading-relaxed max-w-2xl mx-auto text-balance">
                  SILAHKAN ANDA ORDER MAKANAN, MINUMAN, &amp; BERBAGAI MACAM
                  KULINER KHAS INDONESIA
                </p>

                <p className="text-sm sm:text-base font-semibold text-slate-600 tracking-wide">
                  KAMI SIAP MELAYANI PESANAN ANDA DENGAN SEPENUH HATI
                </p>
              </div>
            </motion.section>
          )}

          {gateIndex === 2 && (
            <motion.section
              key="gate-3"
              initial={{opacity: 0, y: 20, scale: 0.98}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: -18, scale: 1.02}}
              transition={{duration: 0.7, ease: [0.16, 1, 0.3, 1]}}
              className="max-w-3xl w-full text-center flex flex-col items-center space-y-7"
            >
              <img
                src={MUBA_LOGO_SRC}
                alt="Logo Resmi MUBA DELIVERY FOOD"
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-contain border border-teal-100 shadow-lg shadow-teal-900/5 bg-white p-1"
              />

              <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-snug text-balance">
                MUBA BERKREASI, INOVASI UNTUK MASA DEPAN
              </h1>

              <div className="w-full max-w-sm border-t border-b border-teal-200 bg-teal-50/50 rounded-2xl px-6 py-5 space-y-1.5">
                <p className="text-xs sm:text-sm font-bold tracking-widest text-teal-700">
                  ADMIN UTAMA
                </p>
                <p className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 tracking-wide">
                  FERRY PADLI
                </p>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Progress Bar & Gate Step Dots */}
      <footer className="relative z-10 max-w-md w-full mx-auto px-6 pb-8 sm:pb-10 space-y-3">
        <div className="flex items-center justify-center gap-2">
          {[0, 1, 2].map((idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setGateIndex(idx as 0 | 1 | 2)}
              aria-label={`Gerbang ${idx + 1}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                gateIndex === idx
                  ? 'w-8 bg-teal-600'
                  : idx < gateIndex
                    ? 'w-3 bg-teal-300'
                    : 'w-3 bg-slate-200'
              }`}
            />
          ))}
        </div>

        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <motion.div
            key={`progress-${gateIndex}`}
            initial={{scaleX: 0}}
            animate={{scaleX: 1}}
            transition={{duration: currentDuration, ease: 'linear'}}
            style={{transformOrigin: 'left'}}
            className="h-full w-full bg-teal-600 rounded-full"
          />
        </div>
      </footer>
    </motion.div>
  );
};
