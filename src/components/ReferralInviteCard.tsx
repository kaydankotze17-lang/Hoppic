import React, { useEffect, useState } from 'react';
import { Check, Coins, Copy, Gift, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { playPurchaseSound } from '../lib/soundFx';
import type { PrivateAccountDetails } from '../shared/types';

interface ReferralInviteCardProps {
  currentUser: PrivateAccountDetails | null;
  onUserUpdated?: (user: PrivateAccountDetails) => void;
}

export function ReferralInviteCard({ currentUser, onUserUpdated }: ReferralInviteCardProps) {
  const [info, setInfo] = useState<{
    referralCode: string;
    inviteUrl: string;
    referralsCount: number;
    rewardPerInviteCoins: number;
    friendBonusCoins: number;
    totalCoinsEarned: number;
    alreadyRedeemed: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [redeemCode, setRedeemCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    apiRequest<{
      referralCode: string;
      inviteUrl: string;
      referralsCount: number;
      rewardPerInviteCoins: number;
      friendBonusCoins: number;
      totalCoinsEarned: number;
      alreadyRedeemed: boolean;
    }>('/api/referrals/me')
      .then((res) => setInfo(res))
      .catch(() => {});
  }, [currentUser?.id]);

  if (!currentUser) return null;

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{
        inviterUsername: string;
        friendBonusCoins: number;
        user: PrivateAccountDetails;
      }>('/api/referrals/redeem', {
        method: 'POST',
        body: JSON.stringify({ code: redeemCode.trim() }),
      });
      setNotice(`Redeemed! You earned +${res.friendBonusCoins.toLocaleString()} HC and @${res.inviterUsername} earned +1,500 HC.`);
      setRedeemCode('');
      playPurchaseSound();
      if (onUserUpdated) onUserUpdated(res.user);
      setInfo((prev) => (prev ? { ...prev, alreadyRedeemed: true } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not redeem invite code.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#00CFFF]/35 bg-gradient-to-br from-[#0c203a] via-[#10294a] to-[#081529] p-5 text-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#00CFFF]">
            <Gift className="h-4 w-4" />
            <span>Invite-a-Friend Quest</span>
          </div>
          <h3 className="mt-1 text-base font-extrabold">Earn +1,500 HopCoins per Friend</h3>
          <p className="mt-0.5 text-xs text-[#B8E7FF]">
            Share your invite code. Every friend who redeems it gets <strong className="text-white">+500 HC</strong> and you earn <strong className="text-amber-300">+1,500 HC</strong>.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-1 text-[#9EE8FF]">
            <Users className="h-3.5 w-3.5" />
            <span className="font-bold text-white">{info?.referralsCount ?? 0}</span> invited
          </div>
          <div className="flex items-center gap-1 text-amber-300">
            <Coins className="h-3.5 w-3.5" />
            <span className="font-bold">{(info?.totalCoinsEarned ?? 0).toLocaleString()} HC</span>
          </div>
        </div>
      </div>

      {info && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex-1 truncate rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 font-mono text-xs font-bold tracking-wider text-[#9EE8FF]">
            {info.referralCode}
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(info.inviteUrl);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#00CFFF] px-4 text-xs font-extrabold text-[#071426] hover:brightness-110"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied Link!' : 'Copy Invite Link'}</span>
          </button>
        </div>
      )}

      {!info?.alreadyRedeemed && (
        <form onSubmit={handleRedeem} className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <input
            type="text"
            value={redeemCode}
            onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
            placeholder="Have a friend's code? (e.g. HOP-ABC123)"
            className="flex-1 min-h-[38px] rounded-xl border border-white/15 bg-black/30 px-3 text-xs text-white placeholder:text-white/45 outline-none"
          />
          <button
            type="submit"
            disabled={busy || !redeemCode.trim()}
            className="min-h-[38px] rounded-xl bg-amber-400 px-4 text-xs font-extrabold text-[#071426] hover:bg-amber-300 disabled:opacity-45"
          >
            {busy ? 'Claiming…' : 'Redeem +500 HC'}
          </button>
        </form>
      )}

      {notice && <p className="mt-2.5 text-xs font-semibold text-emerald-300">{notice}</p>}
      {error && <p className="mt-2.5 text-xs font-semibold text-rose-300">{error}</p>}
    </div>
  );
}
