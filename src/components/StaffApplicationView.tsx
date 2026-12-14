/**
 * @file src/components/StaffApplicationView.tsx
 * @description Multi-step 15-question HopPic Staff Application form with progress indicator,
 * required-field & PII protection validation, Final Review screen, Reference Number confirmation,
 * and applicant-only status tracking / withdrawal.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { STAFF_APPLICATION_QUESTIONS, STAFF_POSITIONS } from '../shared/platformEngines';
import type { StaffApplicationRecord, StaffPositionOption } from '../shared/types';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

export interface StaffApplicationViewProps {
  currentUsername: string | null;
  isSignedIn: boolean;
  onRequireAuth: () => void;
  onOpenPolicies: () => void;
}

const STEP_SECTIONS = [
  'Applicant Information',
  'Motivation & Experience',
  'Situational Judgement',
  'Reliability & Agreement',
  'Final Review',
] as const;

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
      const secName = STEP_SECTIONS[step];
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

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-8 text-center">
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">
            HopPic Staff Applications
          </h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in to complete the 15-question staff application and track your submission status.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-5 min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-5 py-2.5 text-sm font-medium text-white hover:opacity-90"
          >
            Sign in to Apply
          </button>
        </div>
      </div>
    );
  }

  const activeSectionName = STEP_SECTIONS[step];
  const currentQuestions = STAFF_APPLICATION_QUESTIONS.filter((q) => q.section === activeSectionName);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">
            HopPic Staff Application
          </h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            15-question review for responsible members aged 16 or older. Never share passwords, addresses, phone numbers, IDs, or exact birthdates.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenPolicies}
          className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
        >
          Read Policies
        </button>
      </div>

      {/* Existing Application Tracker */}
      {myApps.length > 0 && (
        <section className="mb-6 hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-5">
          <h2 className="text-base font-semibold text-[var(--hp-text)]">Your Application History</h2>
          <div className="mt-3 divide-y divide-[var(--hp-border)]">
            {myApps.map((app) => (
              <div key={app.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono-nums font-semibold text-[var(--hp-text)]">{app.referenceNumber}</span>
                    <span aria-hidden="true" className="text-[var(--hp-muted)]">·</span>
                    <span className="text-[var(--hp-text)]">{app.preferredPosition}</span>
                    <span aria-hidden="true" className="text-[var(--hp-muted)]">·</span>
                    <span className="font-medium text-[var(--hp-brand)]">{app.status}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Submitted {new Date(app.createdAt).toLocaleDateString()} · Permissions assigned:{' '}
                    {app.permissionsAssigned ? `Yes (${app.assignedRole})` : 'Not yet assigned'}
                  </p>
                  {app.decisionSummary && (
                    <p className="mt-1 text-xs text-[var(--hp-text)]">Reviewer note: {app.decisionSummary}</p>
                  )}
                </div>
                {['Pending', 'Under Review', 'Shortlisted'].includes(app.status) && (
                  <button
                    type="button"
                    onClick={() => void handleWithdraw(app.id)}
                    className="min-h-[40px] rounded-xl border border-[var(--hp-border-strong)] px-3.5 py-1.5 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-danger-text)]"
                  >
                    Withdraw
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {submittedApp ? (
        <section className="hp-panel-surface rounded-2xl border border-emerald-500/40 p-6 sm:p-8">
          <h2 className="font-display text-xl font-semibold text-[var(--hp-text)]">
            Application Submitted
          </h2>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Your 15-question staff application has been saved for human review. Status updates appear above; acceptance alone does not grant staff permissions until formal onboarding is completed.
          </p>
          <div className="mt-4 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface-2)] p-4 text-sm">
            <div>
              Reference Number:{' '}
              <span className="font-mono-nums font-semibold text-[var(--hp-brand)]">
                {submittedApp.referenceNumber}
              </span>
            </div>
            <div className="mt-1 text-xs text-[var(--hp-muted)]">
              Position: {submittedApp.preferredPosition} · Initial Status: {submittedApp.status}
            </div>
          </div>
        </section>
      ) : (
        <section className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6 sm:p-8">
          {/* Progress Steps */}
          <div className="mb-6">
            <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
              <span>
                Step {step + 1} of {STEP_SECTIONS.length}: {activeSectionName}
              </span>
              <span className="tabular-nums">{Math.round(((step + 1) / STEP_SECTIONS.length) * 100)}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-surface-2)]">
              <div
                className="h-full bg-[var(--hp-brand)] transition-all duration-200"
                style={{ width: `${((step + 1) / STEP_SECTIONS.length) * 100}%` }}
              />
            </div>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-3 text-sm text-[var(--hp-danger-text)]">
              {error}
            </div>
          )}

          {step < 4 ? (
            <div className="space-y-6">
              {currentQuestions.map((q) => (
                <div key={q.number} className="space-y-2">
                  <label className="block text-sm font-medium text-[var(--hp-text)]">
                    {q.number}. {q.question}
                  </label>

                  {q.kind === 'username' && (
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={q.placeholder}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2 text-sm text-[var(--hp-text)]"
                    />
                  )}

                  {q.kind === 'age_group' && (
                    <div className="flex flex-wrap gap-2.5">
                      {(['16-17', '18+'] as const).map((grp) => (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => setAgeGroup(grp)}
                          className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
                            ageGroup === grp
                              ? 'border-[var(--hp-brand)] bg-[var(--hp-brand)] text-white'
                              : 'border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]'
                          }`}
                        >
                          {grp === '16-17' ? '16–17 (Parent/Guardian Awareness Required)' : '18 or older'}
                        </button>
                      ))}
                    </div>
                  )}

                  {q.kind === 'parent_awareness' && (
                    <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface-2)] p-4">
                      {ageGroup === '16-17' ? (
                        <ToggleSwitch
                          checked={parentAware}
                          onChange={setParentAware}
                          label="My parent or legal guardian is aware that I am applying for a HopPic staff role (required for 16–17 safeguarding oversight)."
                        />
                      ) : (
                        <p className="text-xs text-[var(--hp-muted)]">
                          Marked as not applicable because you selected 18 or older.
                        </p>
                      )}
                    </div>
                  )}

                  {q.kind === 'position' && (
                    <CustomSelect
                      value={preferredPosition}
                      options={STAFF_POSITIONS.map((p) => ({ value: p, label: p }))}
                      onChange={(val) => setPreferredPosition(val as StaffPositionOption)}
                    />
                  )}

                  {q.kind === 'availability' && (
                    <input
                      type="text"
                      value={answersByNum[q.number] || ''}
                      onChange={(e) => setAnswer(q.number, e.target.value)}
                      placeholder={q.placeholder}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2 text-sm text-[var(--hp-text)]"
                    />
                  )}

                  {q.kind === 'textarea' && (
                    <div>
                      <textarea
                        rows={3}
                        value={answersByNum[q.number] || ''}
                        onChange={(e) => setAnswer(q.number, e.target.value)}
                        placeholder={q.placeholder}
                        className="w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-sm text-[var(--hp-text)]"
                      />
                      {q.minChars && (
                        <div className="mt-1 text-right text-[11px] tabular-nums text-[var(--hp-muted)]">
                          {(answersByNum[q.number] || '').trim().length} / {q.minChars} min characters
                        </div>
                      )}
                    </div>
                  )}

                  {q.kind === 'agreement' && (
                    <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface-2)] p-4">
                      <ToggleSwitch
                        checked={agreedToPolicies}
                        onChange={setAgreedToPolicies}
                        label="I agree to follow HopPic’s Community Guidelines, Staff Handbook, Privacy Policy, and Enforcement Policy."
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-[var(--hp-text)]">
                Review Your 15 Responses Before Submitting
              </h2>
              <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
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
                    <div key={q.number} className="rounded-xl border border-[var(--hp-border)] p-3 text-sm">
                      <div className="text-xs font-medium text-[var(--hp-muted)]">
                        {q.number}. {q.question}
                      </div>
                      <div className="mt-1 text-[var(--hp-text)]">{displayVal}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hp-border)] pt-5">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => {
                setError(null);
                setStep((s) => Math.max(0, s - 1));
              }}
              className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] disabled:opacity-40"
            >
              Back
            </button>
            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-5 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
