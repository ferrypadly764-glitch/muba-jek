import React from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';
import {FirestoreErrorInfo} from '../firebase';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  detail?: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'Terjadi gangguan koneksi Firebase.';
    let detail: string | undefined;

    try {
      const parsed = JSON.parse(error.message) as FirestoreErrorInfo;
      if (parsed && parsed.operationType && parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          message =
            'Akses Firestore ditolak aturan keamanan. Pastikan Anda login dengan akun yang sesuai atau coba muat ulang halaman.';
        } else {
          message = `Gangguan sinkronisasi Firestore (${parsed.operationType} · ${parsed.path || '-'}).`;
        }
        detail = parsed.error;
      }
    } catch {
      // Plain error message
    }

    return {
      hasError: true,
      message,
      detail,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border-2 border-rose-200 rounded-3xl p-6 shadow-lg text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-xl font-extrabold text-slate-900">
                Koneksi Aplikasi Terputus
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {this.state.message}
              </p>
              {this.state.detail && (
                <p className="text-[11px] text-slate-400 break-words pt-1">
                  {this.state.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Muat Ulang MUBA DELIVERY FOOD</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
