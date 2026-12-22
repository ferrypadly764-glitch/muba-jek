import React, {useEffect, useRef, useState} from 'react';
import {Send, ShieldCheck, Video, X} from 'lucide-react';
import {AppRole, ChatMessage} from '../types/muba';

interface InAppChatModalProps {
  isOpen: boolean;
  currentRole: AppRole;
  currentUid?: string;
  orderId: string;
  hasActiveOrder: boolean;
  counterpartName: string;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onSwitchToVideoCall: () => void;
  onClose: () => void;
}

const CUSTOMER_QUICK_REPLIES = [
  'Mohon konfirmasi pesanan sudah sesuai ya Pak',
  'Sambalnya dipisah ya',
  'Saya tunggu di depan pagar rumah',
];

const DRIVER_QUICK_REPLIES = [
  'Pesanan sudah sesuai dan sedang disiapkan resto',
  'Saya sudah menuju lokasi pengantaran',
  'Saya sudah tiba di depan rumah Anda',
];

export const InAppChatModal: React.FC<InAppChatModalProps> = ({
  isOpen,
  currentRole,
  currentUid,
  orderId,
  hasActiveOrder,
  counterpartName,
  messages,
  onSendMessage,
  onSwitchToVideoCall,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({behavior: 'smooth'});
    }
  }, [isOpen, messages.length]);

  if (!isOpen || !hasActiveOrder) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim().slice(0, 1000);
    if (!text) return;
    onSendMessage(text);
    setDraft('');
  };

  const quickReplies =
    currentRole === AppRole.CUSTOMER
      ? CUSTOMER_QUICK_REPLIES
      : DRIVER_QUICK_REPLIES;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chat In-App MUBA DELIVERY FOOD"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg h-[88vh] sm:h-[620px] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        {/* Header Chat */}
        <div className="px-4 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-teal-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
              {counterpartName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-slate-900 truncate">
                {counterpartName}
              </p>
              <p className="text-[11px] text-teal-700 font-medium flex items-center gap-1 truncate">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Chat Order Aktif · {orderId}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSwitchToVideoCall}
              disabled={!hasActiveOrder}
              title="Mulai Video / Voice Call WebRTC"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              <span>VC</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup chat"
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Info Peran Aktif (Real Firebase Auth) */}
        <div className="px-4 py-2 bg-teal-50/70 border-b border-teal-100 flex items-center justify-between gap-2 text-xs">
          <span className="text-teal-900 font-medium">
            Terhubung real-time sebagai:{' '}
            <strong>
              {currentRole === AppRole.DRIVER ? 'Driver' : 'Customer'}
            </strong>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-[11px] font-bold text-teal-700">
            Firestore Live
          </span>
        </div>

        {/* Daftar Pesan */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center px-6">
              <p className="text-xs text-slate-500">
                Belum ada pesan untuk order {orderId}. Kirim pesan atau pilih
                balasan cepat di bawah.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine =
                Boolean(currentUid && msg.senderUid)
                  ? msg.senderUid === currentUid &&
                    msg.senderRole === currentRole
                  : msg.senderRole === currentRole;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isMine ? 'items-end' : 'items-start'
                  }`}
                >
                  <span className="text-[11px] text-slate-500 mb-1 px-1">
                    {msg.senderName} ·{' '}
                    <span className="tabular-nums">{msg.timestamp}</span>
                  </span>
                  <div
                    className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                      isMine
                        ? 'bg-teal-600 text-white rounded-br-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Balasan Cepat + Input */}
        <div className="p-3 bg-white border-t border-slate-200 space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {quickReplies.map((qr) => (
              <button
                key={qr}
                type="button"
                onClick={() => onSendMessage(qr)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {qr}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={1000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Tulis pesan ke ${counterpartName}...`}
              className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-teal-500 focus:bg-white"
            />
            <button
              type="submit"
              aria-label="Kirim pesan"
              className="min-h-[42px] px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
