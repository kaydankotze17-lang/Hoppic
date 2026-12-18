/**
 * @file src/components/StaffApplicationView.tsx
 * @description Full-page HopPic Careers & Staff Applications centre with "We're Hiring — 16+ Welcome"
 * hero banner, visual open-role cards, crisp multi-step 15-question application flow, PII safety callout,
 * final review, reference confirmation, and live application tracker.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  HelpCircle,
  MessageSquareHeart,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { copyTextToClipboard } from '../lib/share';
import { STAFF_APPLICATION_QUESTIONS, STAFF_POSITIONS } from '../shared/platformEngines';
import type { StaffApplicationRecord, StaffPositionOption } from '../shared/types';
import { ToggleSwitch } from './ui/ToggleSwitch';

export interface StaffApplicationViewProps {
  currentUsername: string | null;
  isSignedIn: boolean;
  onRequireAuth: () => void;
  onOpenPolicies: () => void;
}

const STEP_SECTIONS = [
  { key: 'Applicant Information', short: 'About You', icon: UserCheck },
  { key: 'Motivation & Experience', short: 'Experience', icon: Sparkles },
  { key: 'Situational Judgement', short: 'Scenarios', icon: ShieldCheck },
  { key: 'Reliability & Agreement', short: 'Agreement', icon: ClipboardCheck },
  { key: 'Final Review', short: 'Review', icon: CheckCircle2 },
] as const;

const ROLE_DESCRIPTIONS: Record<string, { icon: typeof ShieldCheck; blurb: string; perk: string }> = {
  'Community Moderator': {
    icon: ShieldCheck,
    blurb: 'Keep feeds, comments, and rooms welcoming and fair.',
    perk: 'Moderation tools',
  },
  'Report Triage Specialist': {
    icon: ClipboardCheck,
    blurb: 'Sort incoming reports quickly so urgent safety issues get priority.',
    perk: 'Triage Queue',
  },
  'Member Support Specialist': {
    icon: MessageSquareHeart,
    blurb: 'Help members solve account, upload, and feature questions.',
    perk: 'Support Desk',
  },
  'Trust & Safety Reviewer': {
    icon: AlertTriangle,
    blurb: 'Handle sensitive escalations and protect community safety.',
    perk: 'Safety Console',
  },
  'Community Events Host': {
    icon: Users,
    blurb: 'Run challenges, live hangouts, and creator spotlight events.',
    perk: 'Events Access',
  },
  'Appeals Coordinator': {
    icon: HelpCircle,
    blurb: 'Review second-look appeals fairly and independently.',
    perk: 'Appeals Desk',
  },
};

function getRoleMeta(pos: string) {
  return (
    ROLE_DESCRIPTIONS[pos] || {
      icon: Briefcase,
      blurb: 'Contribute to HopPic growth, safety, and creator experience.',
      perk: 'Staff Badge',
    }
  );
}

const STATUS_STYLE: Record<string, string> = {
  Pending: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  'Under Review': 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  Shortlisted: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
  Accepted: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  Declined: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
  Withdrawn: 'border-[var(--hp-border)] bg-[var(--hp-surface-2)] text-[var(--hp-muted)]',
};

export const StaffApplicationView: React.FC<StaffApplicationViewProps> = ({
  currentUsername,
  isSignedIn,
  onRequireAuth,
  onOpenPolicies,
}) => {
  const [step, setStep] = useState(0);
  const [username, setUsername] = useState(currentUsername ? `@${currentUsername}` : '');
  const [ageGroup, setAgeGroup] = useState<'16-17' | '18+'>('18+');
  const [parentAware, setParentAware] = useState(false);
  const [preferredPosition, setPreferredPosition] = useState<StaffPositionOption>('Community Moderator');
  const [answersByNum, setAnswersByNum] = useState<Record<number, string>>({});
  const [agreedToPolicies, setAgreedToPolicies] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<StaffApplicationRecord | null>(null);
  const [myApps, setMyApps] = useState<StaffApplicationRecord[]>([]);

  useEffect(() => {
    if (currentUsername && !username) {
      setUsername(`@${currentUsername}`);
    }
  }, [currentUsername, username]);

  const loadMyApps = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const res = await apiRequest<{ applications: StaffApplicationRecord[] }>('/api/staff-applications/mine');
      setMyApps(res.applications || []);
    } catch {
      // ignore initial load error
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadMyApps();
  }, [loadMyApps]);

  const setAnswer = (qNum: number, val: string) => {
    setAnswersByNum((prev) => ({ ...prev, [qNum]: val }));
  };

  const validateCurrentStep = (): string | null => {
    if (step === 0) {
      const clean = username.trim().replace(/^@/, '');
      if (clean.length < 2) return 'Question 1: Please enter your HopPic username.';
      if (ageGroup === '16-17' && !parentAware) {
        return 'Question 3: Applicants aged 16–17 must confirm parent or guardian awareness.';
      }
    }
    if (step >= 1 && step <= 3) {
      const secName = STEP_SECTIONS[step].key;
      const sectionQuestions = STAFF_APPLICATION_QUESTIONS.filter((q) => q.section === secName);
      for (const q of sectionQuestions) {
        if (q.kind === 'position' || q.kind === 'agreement') {
          if (q.kind === 'agreement' && !agreedToPolicies) {
            return 'Question 15: Please confirm agreement to HopPic policies and the Staff Handbook.';
          }
          continue;
        }
        const val = (answersByNum[q.number] || '').trim();
        if (!val) return `Question ${q.number} requires a response.`;
        if (q.minChars && val.length < q.minChars) {
          return `Question ${q.number} requires at least ${q.minChars} characters.`;
        }
      }
    }
    return null;
  };

  const handleNext = () => {
    const errMsg = validateCurrentStep();
    if (errMsg) {
      setError(errMsg);
      return;
    }
    setError(null);
    setStep((s) => Math.min(STEP_SECTIONS.length - 1, s + 1));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const answers = STAFF_APPLICATION_QUESTIONS.map((q) => ({
        questionNumber: q.number,
        answer: answersByNum[q.number] || '',
      }));
      const res = await apiRequest<{ application: StaffApplicationRecord }>('/api/staff-applications', {
        method: 'POST',
        body: JSON.stringify({
          username,
          ageGroup,
          parentAware,
          preferredPosition,
          answers,
          agreedToPolicies,
        }),
      });
      setSubmittedApp(res.application);
      await loadMyApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit staff application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (id: string) => {
    try {
      await apiRequest(`/api/staff-applications/${id}/withdraw`, { method: 'POST' });
      await loadMyApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to withdraw application.');
    }
  };

  const activeSectionMeta = STEP_SECTIONS[step];
  const currentQuestions = STAFF_APPLICATION_QUESTIONS.filter((q) => q.section === activeSectionMeta.key);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-24 sm:px-6 lg:py-8 space-y-6">
      {/* CAREERS HERO BANNER */}
      <section className="relative overflow-hidden rounded-3xl border border-[#00CFFF]/35 bg-gradient-to-br from-[#071426] via-[#0F2A4D] to-[#123B68] p-6 sm:p-8 shadow-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#00CFFF]/15 blur-3xl"
        />
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hp-badge-shimmer inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-200">
                <Sparkles className="h-3.5 w-3.5" />
                We&apos;re Hiring · 16+ Welcome
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-[#B8E7FF]">
                <Clock className="h-3.5 w-3.5 text-[#00CFFF]" />
                ~5 min review form
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              HopPic Staff Applications
            </h1>
            <p className="text-sm leading-relaxed text-[#B8E7FF]/90">
              Help keep HopPic welcoming, safe, and creator-first. Responsible members aged{' '}
              <strong className="text-white">16 or older</strong> are encouraged to apply (16–17 requires simple parent/guardian awareness).
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPolicies}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur hover:bg-white/15 whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4 text-[#00CFFF]" />
            <span>Staff Handbook &amp; Policies</span>
          </button>
        </div>

        {/* Open Roles Preview Cards */}
        <div className="relative z-10 mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STAFF_POSITIONS.slice(0, 4).map((pos) => {
            const meta = getRoleMeta(pos);
            const RoleIcon = meta.icon;
            const selected = preferredPosition === pos;
            return (
              <button
                key={pos}
                type="button"
                onClick={() => {
                  setPreferredPosition(pos);
                  if (step !== 0 && !submittedApp) setStep(0);
                }}
                className={`group rounded-2xl border p-4 text-left transition-all ${
                  selected
                    ? 'border-[#00CFFF] bg-[#1677FF]/25 shadow-lg shadow-[#00CFFF]/10'
                    : 'border-white/15 bg-[#071426]/60 hover:border-[#00CFFF]/50 hover:bg-[#0D223E]/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00CFFF]/35 bg-[#00CFFF]/10 text-[#00CFFF]">
                    <RoleIcon className="h-4 w-4" />
                  </div>
                  {selected && (
                    <span className="rounded-md bg-[#00CFFF] px-2 py-0.5 text-[10px] font-bold text-[#071426]">
                      Selected
                    </span>
                  )}
                </div>
                <div className="mt-3 text-sm font-bold text-white">{pos}</div>
                <p className="mt-1 text-[11px] leading-snug text-[#B8E7FF]/80">{meta.blurb}</p>
                <div className="mt-2.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#00CFFF]">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{meta.perk}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* PII Safety Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-100">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <span>
          <strong className="text-amber-200">Privacy reminder:</strong> Never share passwords, home addresses, phone numbers, IDs, or exact birthdates anywhere in your application answers.
        </span>
      </div>

      {/* Sign-In Gate */}
      {!isSignedIn ? (
        <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00CFFF]/40 bg-[#1677FF]/15 text-[#00CFFF]">
            <Briefcase className="h-7 w-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-[var(--hp-text)]">
            Sign in to submit your application
          </h2>
          <p className="mx-auto max-w-md text-sm text-[var(--hp-muted)]">
            We link your application to your HopPic account so you can save your reference number, track review updates, and withdraw anytime.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00A8E8] px-6 text-sm font-bold text-white shadow-lg hover:opacity-95"
          >
            <span>Sign In / Create Account</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      ) : (
        <>
          {/* Existing Applications Tracker */}
          {myApps.length > 0 && (
            <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--hp-text)]">
                <ClipboardCheck className="h-4 w-4 text-[var(--hp-cyan)]" />
                <span>Your Applications ({myApps.length})</span>
              </h2>
              <div className="space-y-2.5">
                {myApps.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-mono-nums font-bold text-[var(--hp-text)]">
                          {app.referenceNumber}
                        </span>
                        <span className="text-[var(--hp-muted)]">·</span>
                        <span className="font-medium text-[var(--hp-text)]">{app.preferredPosition}</span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            STATUS_STYLE[app.status] || STATUS_STYLE.Pending
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--hp-muted)]">
                        Submitted {new Date(app.createdAt).toLocaleDateString()} · Permissions:{' '}
                        {app.permissionsAssigned ? `Assigned (${app.assignedRole})` : 'Pending onboarding'}
                      </p>
                      {app.decisionSummary && (
                        <p className="text-xs text-[var(--hp-text)]">Reviewer note: {app.decisionSummary}</p>
                      )}
                    </div>
                    {['Pending', 'Under Review', 'Shortlisted'].includes(app.status) && (
                      <button
                        type="button"
                        onClick={() => void handleWithdraw(app.id)}
                        className="min-h-[36px] rounded-lg border border-[var(--hp-border-strong)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-danger-text)]"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Confirmation Screen or Multi-Step Form */}
          {submittedApp ? (
            <section className="hp-popup-rise rounded-2xl border border-emerald-400/45 bg-[var(--hp-surface)] p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/45 bg-emerald-500/20 text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="font-display text-2xl font-bold text-[var(--hp-text)]">
                Application Submitted!
              </h2>
              <p className="mx-auto max-w-lg text-sm text-[var(--hp-muted)]">
                Thank you for applying for <strong className="text-[var(--hp-text)]">{submittedApp.preferredPosition}</strong>. A human reviewer will look over your responses and update your status tracker above.
              </p>
              <div className="mx-auto inline-flex flex-wrap items-center justify-center gap-3 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-5 py-3">
                <span className="text-xs text-[var(--hp-muted)]">Reference:</span>
                <span className="font-mono-nums text-base font-bold text-[#00CFFF]">
                  {submittedApp.referenceNumber}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await copyTextToClipboard(submittedApp.referenceNumber);
                    setCopiedRef(true);
                    setTimeout(() => setCopiedRef(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 py-1 text-xs font-medium"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedRef ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedApp(null);
                    setStep(0);
                  }}
                  className="min-h-[40px] rounded-xl border border-[var(--hp-border-strong)] px-5 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                >
                  Start Another Application
                </button>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-8">
              {/* Visual Horizontal Stepper */}
              <div className="mb-7">
                <div className="grid grid-cols-5 gap-2">
                  {STEP_SECTIONS.map((s, idx) => {
                    const StepIcon = s.icon;
                    const done = idx < step;
                    const active = idx === step;
                    return (
                      <div key={s.key} className="flex flex-col items-center gap-1.5 text-center">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
                            active
                              ? 'border-[#00CFFF] bg-[#1677FF] text-white shadow-lg shadow-[#1677FF]/30'
                              : done
                              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                              : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
                          }`}
                        >
                          {done ? <CheckCircle2 className="h-4 w-4" /> : <StepIcon className="h-4 w-4" />}
                        </div>
                        <span
                          className={`hidden text-[11px] font-semibold sm:block ${
                            active ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
                          }`}
                        >
                          {s.short}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
                  <div
                    className="hp-badge-shimmer h-full rounded-full bg-gradient-to-r from-[#1677FF] to-[#00CFFF] transition-all duration-300"
                    style={{ width: `${((step + 1) / STEP_SECTIONS.length) * 100}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--hp-muted)]">
                  <span className="font-semibold text-[var(--hp-text)]">
                    Step {step + 1} of {STEP_SECTIONS.length}: {activeSectionMeta.key}
                  </span>
                  <span className="font-mono-nums">
                    {Math.round(((step + 1) / STEP_SECTIONS.length) * 100)}%
                  </span>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-center gap-2 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-3 text-xs font-medium text-[var(--hp-danger-text)]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div key={step} className="hp-step-in">
                {step < 4 ? (
                  <div className="space-y-5">
                    {currentQuestions.map((q) => (
                      <div
                        key={q.number}
                        className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2.5"
                      >
                        <label className="flex items-start gap-2 text-sm font-semibold text-[var(--hp-text)]">
                          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[var(--hp-brand-soft)] font-mono-nums text-[11px] font-bold text-[#00CFFF]">
                            {q.number}
                          </span>
                          <span>{q.question}</span>
                        </label>

                        {q.kind === 'username' && (
                          <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder={q.placeholder}
                            className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 text-sm text-[var(--hp-text)]"
                          />
                        )}

                        {q.kind === 'age_group' && (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {(['16-17', '18+'] as const).map((grp) => (
                              <button
                                key={grp}
                                type="button"
                                onClick={() => setAgeGroup(grp)}
                                className={`min-h-[48px] rounded-xl border px-4 py-2 text-left text-sm font-semibold transition-all ${
                                  ageGroup === grp
                                    ? 'border-[#00CFFF] bg-[#1677FF]/25 text-white'
                                    : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)] hover:border-[var(--hp-border-strong)]'
                                }`}
                              >
                                {grp === '16-17' ? '16–17 years old' : '18 or older'}
                                <div className="text-[11px] font-normal text-[var(--hp-muted)]">
                                  {grp === '16-17'
                                    ? 'Welcome with parent/guardian awareness'
                                    : 'Standard adult applicant'}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {q.kind === 'parent_awareness' && (
                          <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5">
                            {ageGroup === '16-17' ? (
                              <ToggleSwitch
                                checked={parentAware}
                                onChange={setParentAware}
                                label="My parent or legal guardian is aware I am applying for a HopPic staff role."
                              />
                            ) : (
                              <p className="text-xs text-[var(--hp-muted)]">
                                Not required because you selected 18 or older.
                              </p>
                            )}
                          </div>
                        )}

                        {q.kind === 'position' && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {STAFF_POSITIONS.map((pos) => (
                              <button
                                key={pos}
                                type="button"
                                onClick={() => setPreferredPosition(pos)}
                                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                                  preferredPosition === pos
                                    ? 'border-[#00CFFF] bg-[#1677FF]/25 text-white'
                                    : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)]'
                                }`}
                              >
                                <span>{pos}</span>
                                {preferredPosition === pos && (
                                  <CheckCircle2 className="h-4 w-4 text-[#00CFFF]" />
                                )}
                              </button>
                            ))}
                          </div>
                        )}

                        {q.kind === 'availability' && (
                          <input
                            type="text"
                            value={answersByNum[q.number] || ''}
                            onChange={(e) => setAnswer(q.number, e.target.value)}
                            placeholder={q.placeholder}
                            className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 text-sm text-[var(--hp-text)]"
                          />
                        )}

                        {q.kind === 'textarea' && (
                          <div>
                            <textarea
                              rows={3}
                              value={answersByNum[q.number] || ''}
                              onChange={(e) => setAnswer(q.number, e.target.value)}
                              placeholder={q.placeholder}
                              className="w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm text-[var(--hp-text)]"
                            />
                            {q.minChars && (
                              <div className="mt-1 flex items-center justify-between text-[11px] font-mono-nums">
                                <span
                                  className={
                                    (answersByNum[q.number] || '').trim().length >= q.minChars
                                      ? 'text-emerald-300'
                                      : 'text-[var(--hp-muted)]'
                                  }
                                >
                                  {(answersByNum[q.number] || '').trim().length >= q.minChars
                                    ? 'Ready'
                                    : `Min ${q.minChars} chars`}
                                </span>
                                <span className="text-[var(--hp-muted)]">
                                  {(answersByNum[q.number] || '').trim().length} / {q.minChars}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {q.kind === 'agreement' && (
                          <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5">
                            <ToggleSwitch
                              checked={agreedToPolicies}
                              onChange={setAgreedToPolicies}
                              label="I agree to follow HopPic's Community Guidelines, Staff Handbook, Privacy Policy, and Enforcement Policy."
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-base font-bold text-[var(--hp-text)]">
                      <HelpCircle className="h-5 w-5 text-[#00CFFF]" />
                      <span>Final Review — Check your 15 answers</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 max-h-[26rem] overflow-y-auto pr-1 sm:grid-cols-2">
                      {STAFF_APPLICATION_QUESTIONS.map((q) => {
                        let displayVal = answersByNum[q.number] || '';
                        if (q.number === 1) displayVal = username;
                        if (q.number === 2) displayVal = ageGroup === '16-17' ? '16–17' : '18 or older';
                        if (q.number === 3) {
                          displayVal =
                            ageGroup === '16-17'
                              ? parentAware
                                ? 'Yes — parent/guardian aware'
                                : 'No'
                              : 'Not applicable (18+)';
                        }
                        if (q.number === 4) displayVal = preferredPosition;
                        if (q.number === 15) displayVal = agreedToPolicies ? 'Agreed' : 'Not agreed';
                        return (
                          <div
                            key={q.number}
                            className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs"
                          >
                            <div className="font-semibold text-[var(--hp-muted)]">
                              {q.number}. {q.question}
                            </div>
                            <div className="mt-1 text-[var(--hp-text)] break-words">
                              {displayVal || '—'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-7 flex items-center justify-between gap-3 border-t border-[var(--hp-border)] pt-5">
                <button
                  type="button"
                  disabled={step === 0}
                  onClick={() => {
                    setError(null);
                    setStep((s) => Math.max(0, s - 1));
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] px-4 text-xs font-semibold text-[var(--hp-text)] disabled:opacity-40"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
                {step < 4 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00A8E8] px-6 text-xs font-bold text-white shadow-lg hover:opacity-95"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSubmit()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-6 text-xs font-bold text-[#071426] shadow-lg hover:opacity-95 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
                  </button>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
