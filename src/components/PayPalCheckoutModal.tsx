import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck, X } from 'lucide-react';
import { playPayPalSuccessSound } from '../lib/soundFx';

interface PayPalCheckoutModalProps {
  open: boolean;
  itemName: string;
  amountLabel: string;
  subtitle?: string;
  onConfirmComplete: () => Promise<void> | void;
  onClose: () => void;
}

type Stage = 'review' | 'connecting' | 'authorizing' | 'complete';

export function PayPalCheckoutModal({
  open,
  itemName,
  amountLabel,
  subtitle,
  onConfirmComplete,
  onClose,
}: PayPalCheckoutModalProps) {
  const [stage, setStage] = useState<Stage>('review');
  const [receiptId, setReceiptId] = useState('');

  useEffect(() => {
    if (open) {
      setStage('review');
      setReceiptId(`PP-${Math.random().toString(36).slice(2, 10).toUpperCase()}`);
    }
  }, [open]);

  if (!open) return null;

  async function startCheckout() {
    setStage('connecting');
    await new Promise((r) => setTimeout(r, 700));
    setStage('authorizing');
    await new Promise((r) => setTimeout(r, 900));
    await onConfirmComplete();
    setStage('complete');
    playPayPalSuccessSound();
  }

  return (
    <div className="hp-backdrop-enter fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hp-modal-enter relative w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-[#0b1220] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-[#003087] px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="text-lg font-black italic tracking-tight text-white">Pay</span>
            <span className="-ml-2 text-lg font-black italic tracking-tight text-[#009cde]">Pal</span>
            <span className="ml-2 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-100">
              Express Checkout
            </span>
          </div>
          {stage !== 'connecting' && stage !== 'authorizing' && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="p-6">
          {stage === 'review' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">Order Summary</p>
                <p className="mt-1 text-base font-extrabold">{itemName}</p>
                {subtitle && <p className="mt-0.5 text-xs text-slate-300">{subtitle}</p>}
                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-xs text-slate-300">Total due</span>
                  <span className="text-lg font-black text-white">{amountLabel}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                Protected preview checkout — no real card is charged inside HopStore.
              </div>
              <button
                type="button"
                onClick={() => void startCheckout()}
                className="w-full rounded-full bg-[#ffc439] py-3 text-sm font-black text-[#003087] shadow-lg transition hover:brightness-105"
              >
                Complete with PayPal
              </button>
            </div>
          )}

          {(stage === 'connecting' || stage === 'authorizing') && (
            <div className="py-10 text-center">
              <div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-4 border-[#009cde]/25 border-t-[#ffc439]" />
              <p className="text-base font-extrabold">
                {stage === 'connecting' ? 'Connecting securely to PayPal…' : 'Authorizing transaction…'}
              </p>
              <p className="mt-1.5 text-xs text-slate-400">Please keep this window open.</p>
            </div>
          )}

          {stage === 'complete' && (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div>
                <p className="text-lg font-black text-white">Payment Successful</p>
                <p className="mt-1 text-xs text-slate-300">Your receipt has been confirmed.</p>
              </div>
              <div className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-4 text-left text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Receipt ID</span>
                  <span className="font-mono font-bold text-white">{receiptId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Item</span>
                  <span className="font-semibold text-white">{itemName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total</span>
                  <span className="font-bold text-emerald-400">{amountLabel}</span>
                </div>
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                HopPic Encrypted Transaction Record
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-full bg-[#009cde] py-2.5 text-xs font-extrabold text-white hover:brightness-110"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
