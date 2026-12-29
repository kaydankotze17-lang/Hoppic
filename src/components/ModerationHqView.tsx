/**
 * @file src/components/ModerationHqView.tsx
 * @description Comprehensive HopPic Moderation HQ & Team Operations center featuring:
 * 1) Interactive Moderator Training Process with scenario quizzes & completion tracking
 * 2) Searchable Moderator Handbook with severity ladder, workflows & 1-click copy macros
 * 3) Cross-Team Operations Hub connecting Moderation, Triage, Support, Trust & Safety,
 *    Events, and Appeals with handoff rules, SLA targets & direct queue navigation.
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Gavel,
  GraduationCap,
  HeartHandshake,
  MessageSquare,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { copyTextToClipboard } from '../lib/share';

type HqTab = 'training' | 'handbook' | 'operations';

type StaffTrack = 'All' | 'Moderation' | 'Trust & Safety' | 'Support' | 'Appeals';

interface TrainingModule {
  id: string;
  track: Exclude<StaffTrack, 'All'>;
  title: string;
  duration: string;
  summary: string;
  keyPoints: string[];
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const TRAINING_MODULES: TrainingModule[] = [
  {
    id: 'mod_core_values',
    track: 'Moderation',
    title: '01. Core Principles & Neutral Enforcement',
    duration: '4 min',
    summary: 'Apply rules consistently based on behavior and evidence — never personal opinion, creator follower count, or mood.',
    keyPoints: [
      'Always evaluate the specific content and context, not rumors or group dogpiles.',
      'Separate disagreement or edgy humor from actual harm, harassment, or policy violations.',
      'Log a clear, factual reason on every action so Appeals can review it independently.',
    ],
    question: 'A popular creator posts a mild insult directed at another user in comments. What is the correct first step?',
    options: [
      'Ignore it because they have lots of followers and bring traffic.',
      'Apply the standard Harassment ladder objectively, remove the comment if over the line, and log a factual note.',
      'Permanently ban the creator immediately without review.',
    ],
    correctIndex: 1,
    explanation: 'Rules apply equally to every account regardless of follower count, and proportional enforcement keeps trust high.',
  },
  {
    id: 'mod_triage_escalation',
    track: 'Trust & Safety',
    title: '02. Report Triage & Urgent Escalation',
    duration: '5 min',
    summary: 'Sort incoming queues cleanly by severity so critical safety threats never wait behind low-priority spam.',
    keyPoints: [
      'P0 (Immediate): Child safety, credible threats, doxxing, self-harm crisis — escalate to Trust & Safety immediately.',
      'P1 (High): Targeted hate, severe harassment, impersonation, NSFW leaks — action within 2 hours.',
      'P2 (Standard): Spam, misleading links, off-topic flooding, minor rudeness — batch review within 24 hours.',
    ],
    question: 'You see a report showing someone leaked another member’s real home address in a community chat. What priority is it?',
    options: [
      'P2 Standard — leave it for the morning shift.',
      'P0 Immediate — remove the message immediately, preserve audit context, and escalate to Trust & Safety.',
      'Tell the victim to mute the sender and close the ticket.',
    ],
    correctIndex: 1,
    explanation: 'Doxxing creates real-world safety risk and must be removed and escalated immediately as P0.',
  },
  {
    id: 'mod_deescalation',
    track: 'Support',
    title: '03. Conflict De-Escalation & Tone',
    duration: '4 min',
    summary: 'Stay calm, brief, and respectful. Firm neutrality defuses heated arguments much faster than arguing back.',
    keyPoints: [
      'Never insult, lecture, or debate users publicly in chat channels or comments.',
      'State what rule was triggered, what action was taken, and how to appeal politely.',
      'If a user becomes verbally abusive toward you personally, step back and tag a Lead.',
    ],
    question: 'An upset member DM’s you angry insults after their video was removed for spam. How do you respond?',
    options: [
      'Argue back and threaten a permanent ban right away.',
      'Reply calmly with the specific rule violated, share the appeal path, and avoid emotional language.',
      'Screenshot the DM and post it in a public staff channel to mock them.',
    ],
    correctIndex: 1,
    explanation: 'Calm, factual replies protect both the member and staff integrity while keeping screenshots confidential.',
  },
  {
    id: 'mod_privacy_pii',
    track: 'Trust & Safety',
    title: '04. Privacy, PII & Security Discipline',
    duration: '3 min',
    summary: 'Staff access carries responsibility. Protect user emails, IPs, age-verification IDs, and internal discussions.',
    keyPoints: [
      'Never share private reports, 18+ verification selfies/IDs, or email addresses outside authorized queues.',
      'Enable 2FA on your HopPic staff account and never paste internal links or tokens into public chat.',
      'Only look up accounts tied to an active ticket or report — no casual snooping.',
    ],
    question: 'A friend asks if you can check who reported their video or share the reporter’s email. What do you do?',
    options: [
      'Tell them only the username as a favor.',
      'Decline clearly — reporter identity and private account data are strictly confidential.',
      'Give them the email if they promise not to message them.',
    ],
    correctIndex: 1,
    explanation: 'Protecting reporter confidentiality prevents retaliation and upholds HopPic’s Privacy Policy.',
  },
  {
    id: 'mod_appeals_handoffs',
    track: 'Appeals',
    title: '05. Fair Appeals & Cross-Team Handoffs',
    duration: '4 min',
    summary: 'Everyone deserves a fair second look from a different team member when contesting an action.',
    keyPoints: [
      'Never review an appeal for an enforcement action you personally issued.',
      'Write concise handoff summaries: Ticket ID, rule reference, evidence checked, and action already taken.',
      'Celebrate good reversals — fixing a mistake builds more community trust than doubling down.',
    ],
    question: 'A user appeals a warning that YOU issued yesterday. What is the proper process?',
    options: [
      'Deny the appeal yourself immediately because you already reviewed it.',
      'Recuse yourself and route the appeal to another Moderator or Appeals Coordinator for independent review.',
      'Delete the appeal ticket to keep the queue clean.',
    ],
    correctIndex: 1,
    explanation: 'Independent second-look review prevents bias and ensures fair outcomes across HopPic.',
  },
  {
    id: 'mod_server_roles',
    track: 'Moderation',
    title: '06. Community Servers, Roles & Live Rooms',
    duration: '4 min',
    summary: 'Coordinate effectively with community Owners & Admins while protecting members inside text and voice channels.',
    keyPoints: [
      'Check whether a dispute is a local server rule preference or a platform-wide HopPic violation.',
      'Use temporary mutes/timeouts before permanent kicks when resolving first-time disruptions.',
      'Document message IDs and screenshots before removing severe harassment so Appeals can verify context.',
    ],
    question: 'Two members are arguing loudly in a community voice lounge about a game tournament. No hate speech or threats occur. What should you do first?',
    options: [
      'Permanently ban both accounts from HopPic immediately.',
      'Calmly ask both members to step back or move to DMs; use a short mute only if disruption continues.',
      'Delete the entire community server.',
    ],
    correctIndex: 1,
    explanation: 'Proportional intervention preserves friendly community spaces without escalating minor disputes.',
  },
];

interface HandbookSection {
  id: string;
  title: string;
  category: string;
  summary: string;
  bullets: string[];
}

const HANDBOOK_SECTIONS: HandbookSection[] = [
  {
    id: 'hb_ladder',
    title: 'Enforcement & Severity Ladder',
    category: 'Policy',
    summary: 'Proportional consequences based on violation severity and repeat history.',
    bullets: [
      'Level 1 — Friendly Notice / Content Removal: First-time minor rule slip (accidental spam, wrong channel, mild disrespect).',
      'Level 2 — Formal Warning: Repeated minor issue or moderate rule break. Always attach exact guideline excerpt.',
      'Level 3 — Temporary Feature Limit (24h–7d): Ongoing comment/chat disruption, brigading, or repeated spam.',
      'Level 4 — Temporary Suspension (7d–30d): Severe harassment, hate speech, ban evasion attempts, or repeated Level 3 violations.',
      'Level 5 — Permanent Removal + T&S Review: Child safety, credible violent threats, doxxing, scams, or severe exploitation.',
    ],
  },
  {
    id: 'hb_triage',
    title: 'Daily Triage & Queue Checklist',
    category: 'Workflow',
    summary: 'Follow this order at the start of every moderation shift.',
    bullets: [
      '1. Check P0/P1 Safety Alerts and escalated reports first before browsing general queues.',
      '2. Review Pending 18+ Selfie+ID verifications carefully — confirm human presence, clarity, and no altered docs.',
      '3. Clear duplicate or invalid spam reports with concise closure reasons.',
      '4. Hand off unresolved complex cases in Team Operations with a short summary note.',
      '5. Double-check active Community Announcements and current seasonal/event rules.',
    ],
  },
  {
    id: 'hb_voice_live',
    title: 'Voice Calls, Communities & LIVE Rooms',
    category: 'Channels',
    summary: 'Fast-moving live spaces require calm, decisive action.',
    bullets: [
      'In group voice channels, ask disruptive speakers to step down once; mute or remove if disruption continues.',
      'For LIVE streams showing prohibited content, end the stream promptly and log the timestamp + reason.',
      'Keep community announcements clear, friendly, and free of spoilers or unnecessary pings.',
      'Respect age-gated 18+ rooms — verify any underage report immediately.',
    ],
  },
  {
    id: 'hb_appeals',
    title: 'Appeals & Error-Correction Standard',
    category: 'Fairness',
    summary: 'How to handle contested warnings, limits, and suspensions.',
    bullets: [
      'Verify context that the original reviewer may have missed (sarcasm, clipped thread, creator permission).',
      'If the action was overly harsh, downgrade or overturn immediately and apologize concisely.',
      'If upheld, explain the exact behavior that crossed the rule in plain, respectful language.',
      'Do not review your own actions; always assign to a fresh pair of eyes.',
    ],
  },
  {
    id: 'hb_macros',
    title: 'Official Response Macros (1-Click Copy)',
    category: 'Templates',
    summary: 'Consistent, professional replies to keep communication fast and polite.',
    bullets: [
      'Removal Notice: "Hi there — we removed this post because it conflicted with our Community Guidelines on respectful & safe content. You can review the policy or submit an appeal in Account Standing."',
      'Needs More Info: "Thanks for reaching out! To look into this properly, could you share the username or video link and briefly describe what happened?"',
      'Escalated to T&S: "Thank you for reporting this. We’ve escalated this item to our Trust & Safety specialists for priority review and cannot share private action details."',
      'Appeal Approved: "After a fresh independent review, we’ve overturned this action and restored your standing. Thanks for your patience!"',
    ],
  },
];

const TEAM_OPERATIONS = [
  {
    id: 't_mod',
    name: 'Moderation Team',
    lead: 'Community Safety',
    sla: '< 2 hrs',
    scope: 'Feeds, comments, communities, voice rooms & LIVE safety enforcement.',
    handoff: 'Escalate P0 threats/doxxing to Trust & Safety; route contested decisions to Appeals.',
    targetSection: 'moderationQueue',
    targetLabel: 'Open Mod Queue',
    icon: ShieldCheck,
  },
  {
    id: 't_triage',
    name: 'Report Triage',
    lead: 'Queue Intake',
    sla: '< 30 min (P0)',
    scope: 'Classify incoming reports, attach context, deduplicate spam, prioritize severity.',
    handoff: 'Send confirmed policy violations to Moderation; send account bugs to Support.',
    targetSection: 'reports',
    targetLabel: 'Open Reports',
    icon: ClipboardCheck,
  },
  {
    id: 't_support',
    name: 'Member Support',
    lead: 'Help Desk',
    sla: '< 12 hrs',
    scope: 'Login issues, uploads, Store purchases, streaks, pets & general questions.',
    handoff: 'Route harassment or safety disclosures straight to Triage with urgent tag.',
    targetSection: 'users',
    targetLabel: 'Lookup Users',
    icon: MessageSquare,
  },
  {
    id: 't_ts',
    name: 'Trust & Safety',
    lead: 'High-Severity',
    sla: '< 15 min',
    scope: 'Child safety, doxxing, scams, legal requests, 18+ age verification audits.',
    handoff: 'Issues final account actions and coordinates directly with Admin / Founder.',
    targetSection: 'enforcement',
    targetLabel: 'Enforcement Log',
    icon: ShieldAlert,
  },
  {
    id: 't_appeals',
    name: 'Appeals Desk',
    lead: 'Independent Review',
    sla: '< 48 hrs',
    scope: 'Fresh second-look reviews of warnings, feature limits, and suspensions.',
    handoff: 'Never assigned to the issuing moderator. Documents overturn reasons for training.',
    targetSection: 'enforcement',
    targetLabel: 'Review Appeals',
    icon: Gavel,
  },
  {
    id: 't_events',
    name: 'Community & Events',
    lead: 'Creator Growth',
    sla: 'Daily check-in',
    scope: 'HopChallenges, seasonal themes, creator spotlights, and hiring coordination.',
    handoff: 'Notify Moderation 24h before big live events for extra shift coverage.',
    targetSection: 'staffApps',
    targetLabel: 'Staff Applications',
    icon: Users,
  },
] as const;

const STORAGE_KEY = 'hoppic_mod_hq_training_v1';

function loadPassedModules(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface ModerationHqViewProps {
  onJumpToSection?: (section: string) => void;
  onOpenApplications?: () => void;
  isStaffMember?: boolean;
  defaultTab?: HqTab;
}

export const ModerationHqView: React.FC<ModerationHqViewProps> = ({
  onJumpToSection,
  onOpenApplications,
  isStaffMember = true,
  defaultTab = 'training',
}) => {
  const [tab, setTab] = useState<HqTab>(defaultTab);
  const [trackFilter, setTrackFilter] = useState<StaffTrack>('All');
  const [passedIds, setPassedIds] = useState<string[]>(loadPassedModules);
  const [activeModId, setActiveModId] = useState<string>(TRAINING_MODULES[0].id);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [handbookQuery, setHandbookQuery] = useState('');
  const [openHandbookId, setOpenHandbookId] = useState<string>(HANDBOOK_SECTIONS[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredModules = useMemo(() => {
    if (trackFilter === 'All') return TRAINING_MODULES;
    return TRAINING_MODULES.filter((m) => m.track === trackFilter);
  }, [trackFilter]);

  const activeModule = useMemo(
    () => TRAINING_MODULES.find((m) => m.id === activeModId) || filteredModules[0] || TRAINING_MODULES[0],
    [activeModId, filteredModules],
  );

  const filteredHandbook = useMemo(() => {
    const q = handbookQuery.trim().toLowerCase();
    if (!q) return HANDBOOK_SECTIONS;
    return HANDBOOK_SECTIONS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.bullets.some((b) => b.toLowerCase().includes(q)),
    );
  }, [handbookQuery]);

  const progressPct = Math.round((passedIds.length / TRAINING_MODULES.length) * 100);
  const allCertified = progressPct >= 80;
  const certId = useMemo(
    () => `HP-CERT-${String(passedIds.length * 137 + 4209)}`,
    [passedIds.length],
  );

  function savePassed(next: string[]) {
    setPassedIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  function handleSubmitQuiz() {
    if (selectedOption === null) return;
    if (selectedOption === activeModule.correctIndex) {
      if (!passedIds.includes(activeModule.id)) {
        savePassed([...passedIds, activeModule.id]);
      }
      setQuizFeedback({ ok: true, text: `Passed! ${activeModule.explanation}` });
    } else {
      setQuizFeedback({
        ok: false,
        text: `Not quite — try again. Hint: ${activeModule.explanation}`,
      });
    }
  }

  function handleCopyMacro(key: string, text: string) {
    const quoteMatch = text.match(/"([^"]+)"/);
    void copyTextToClipboard(quoteMatch ? quoteMatch[1] : text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
  }

  return (
    <div className="space-y-5">
      {/* Clean Hero Header */}
      <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#0b1b33] via-[#0e223f] to-[#081528] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#75AFFF]">
              <Shield className="h-4 w-4 text-[#00CFFF]" />
              <span>HopPic Safety &amp; Staff Academy</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-white">Moderation HQ</h2>
            <p className="text-xs leading-relaxed text-[#B8E7FF]/80">
              Complete the interactive training path, keep the searchable Moderator Handbook close during shifts, and coordinate seamlessly across every HopPic team.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-right tabular-nums">
              <div className="text-[10px] font-medium text-[#75AFFF]">Training Progress</div>
              <div className="flex items-center justify-end gap-1.5 font-mono-nums text-sm font-bold text-white">
                {allCertified && <Award className="h-4 w-4 text-emerald-400" />}
                <span>
                  {passedIds.length} / {TRAINING_MODULES.length} · {progressPct}%
                </span>
              </div>
            </div>
            {onOpenApplications && (
              <button
                type="button"
                onClick={onOpenApplications}
                className="min-h-[40px] rounded-xl bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                Staff Applications
              </button>
            )}
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-1.5 rounded-xl bg-black/25 p-1">
          {[
            { id: 'training' as HqTab, label: 'Training Process', icon: GraduationCap },
            { id: 'handbook' as HqTab, label: 'Moderator Handbook', icon: BookOpen },
            { id: 'operations' as HqTab, label: 'Team Operations', icon: HeartHandshake },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#1677FF] text-white shadow-sm'
                    : 'text-[#B8E7FF]/75 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: INTERACTIVE TRAINING PROCESS */}
      {tab === 'training' && (
        <div className="space-y-4">
          {/* Track Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Moderation', 'Trust & Safety', 'Support', 'Appeals'] as StaffTrack[]).map((tr) => (
              <button
                key={tr}
                type="button"
                onClick={() => {
                  setTrackFilter(tr);
                  const first = tr === 'All' ? TRAINING_MODULES[0] : TRAINING_MODULES.find((m) => m.track === tr);
                  if (first) setActiveModId(first.id);
                  setSelectedOption(null);
                  setQuizFeedback(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                  trackFilter === tr
                    ? 'bg-[#1677FF] text-white'
                    : 'bg-[#091b33] text-[#B8E7FF] hover:bg-white/10'
                }`}
              >
                {tr}
              </button>
            ))}
          </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-[#9CC5FF]">Modules (Pass ≥ 80%)</span>
              {passedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    savePassed([]);
                    setSelectedOption(null);
                    setQuizFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#75AFFF] hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retake All</span>
                </button>
              )}
            </div>
            {filteredModules.map((m) => {
              const done = passedIds.includes(m.id);
              const isSelected = m.id === activeModule.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setActiveModId(m.id);
                    setSelectedOption(null);
                    setQuizFeedback(null);
                  }}
                  className={`flex w-full items-start justify-between gap-2 rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-[#00CFFF]/50 bg-[#123B68]/45 text-white'
                      : 'border-white/10 bg-[#091b33] text-[#B8E7FF]/85 hover:bg-white/5'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold">{m.title}</div>
                    <div className="mt-0.5 text-[11px] text-[#75AFFF]">
                      {m.track} · {m.duration}
                    </div>
                  </div>
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
                  )}
                </button>
              );
            })}

            {allCertified && (
              <div className="space-y-2.5 rounded-xl border border-emerald-400/40 bg-gradient-to-br from-emerald-500/15 to-[#091b33] p-4 text-xs text-emerald-100">
                <div className="flex items-center gap-2 font-bold text-emerald-300">
                  <Sparkles className="h-4 w-4" />
                  <span>Staff Certified ({progressPct}%)</span>
                </div>
                <p className="leading-relaxed text-emerald-100/85">
                  Certificate ID: <strong className="font-mono text-white">{certId}</strong>. You passed the HopPic Academy threshold and are cleared for supervised queue duty.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void copyTextToClipboard(
                      `HopPic Staff Academy Certificate · ID: ${certId} · Score: ${progressPct}% (${passedIds.length}/${TRAINING_MODULES.length} modules passed)`,
                    );
                    setCopiedKey('cert');
                    window.setTimeout(() => setCopiedKey((c) => (c === 'cert' ? null : c)), 1800);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500/25 px-3 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/35"
                >
                  {copiedKey === 'cert' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedKey === 'cert' ? 'Copied!' : 'Copy Certificate ID'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#091b33] p-5 sm:p-6 space-y-5 lg:col-span-8">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-white">{activeModule.title}</h3>
                <span className="text-xs text-[#75AFFF]">{activeModule.duration}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#B8E7FF]/85">
                {activeModule.summary}
              </p>
            </div>

            <div className="space-y-2 rounded-xl bg-black/25 p-4">
              <div className="text-xs font-semibold text-white">Key Takeaways</div>
              <ul className="space-y-2 text-xs leading-relaxed text-[#B8E7FF]/85">
                {activeModule.keyPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00CFFF]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold text-white">Scenario Check</div>
              <p className="text-xs leading-relaxed text-[#ECF6FF]">{activeModule.question}</p>
              <div className="space-y-2">
                {activeModule.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedOption(idx);
                      setQuizFeedback(null);
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left text-xs transition ${
                      selectedOption === idx
                        ? 'border-[#00CFFF]/60 bg-[#1677FF]/20 text-white'
                        : 'border-white/10 bg-[#050f1e] text-[#B8E7FF]/85 hover:border-white/25'
                    }`}
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-white/30 text-[10px] font-bold">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="leading-relaxed">{opt}</span>
                  </button>
                ))}
              </div>

              {quizFeedback && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    quizFeedback.ok
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                      : 'border-amber-400/35 bg-amber-500/15 text-amber-100'
                  }`}
                >
                  {quizFeedback.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  )}
                  <span>{quizFeedback.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={selectedOption === null}
                  onClick={handleSubmitQuiz}
                  className="min-h-[40px] rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white transition hover:bg-[#125ecc] disabled:opacity-45"
                >
                  Check Answer
                </button>
                {(() => {
                  const idx = TRAINING_MODULES.findIndex((m) => m.id === activeModule.id);
                  const nextMod = TRAINING_MODULES[idx + 1];
                  if (!nextMod) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModId(nextMod.id);
                        setSelectedOption(null);
                        setQuizFeedback(null);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15"
                    >
                      <span>Next Module</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* TAB 2: SEARCHABLE MODERATOR HANDBOOK */}
      {tab === 'handbook' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#75AFFF]" />
            <input
              type="search"
              value={handbookQuery}
              onChange={(e) => setHandbookQuery(e.target.value)}
              placeholder="Search handbook rules, severity ladder, macros..."
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#091b33] pl-10 pr-4 text-xs text-white placeholder:text-[#75AFFF]/60 focus:border-[#00CFFF]/50 focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            {filteredHandbook.map((sec) => {
              const isOpen = openHandbookId === sec.id || handbookQuery.trim().length > 0;
              return (
                <div
                  key={sec.id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#091b33]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenHandbookId(isOpen && !handbookQuery ? '' : sec.id)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-white/[0.03]"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{sec.title}</span>
                        <span className="text-[11px] font-medium text-[#75AFFF]">· {sec.category}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#B8E7FF]/75">{sec.summary}</p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#75AFFF] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-white/10 px-5 py-4 space-y-2.5">
                      {sec.bullets.map((b, i) => (
                        <div
                          key={i}
                          className="flex items-start justify-between gap-3 rounded-xl bg-black/20 p-3 text-xs leading-relaxed text-[#ECF6FF]"
                        >
                          <span>{b}</span>
                          {sec.id === 'hb_macros' && (
                            <button
                              type="button"
                              onClick={() => handleCopyMacro(`${sec.id}-${i}`, b)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                            >
                              {copiedKey === `${sec.id}-${i}` ? (
                                <Check className="h-3 w-3 text-emerald-300" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copiedKey === `${sec.id}-${i}` ? 'Copied' : 'Copy'}</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {filteredHandbook.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-[#091b33] p-8 text-center text-xs text-[#75AFFF]">
                No handbook entries matched &ldquo;{handbookQuery}&rdquo;.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CROSS-TEAM OPERATIONS */}
      {tab === 'operations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {TEAM_OPERATIONS.map((team) => {
              const Icon = team.icon;
              return (
                <div
                  key={team.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#091b33] p-5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-[#00CFFF]" />
                        <h3 className="text-sm font-bold text-white">{team.name}</h3>
                      </div>
                      <span className="font-mono-nums text-[11px] font-semibold text-[#75AFFF]">
                        SLA {team.sla}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#B8E7FF]/85">{team.scope}</p>
                    <div className="rounded-xl bg-black/25 p-3 text-[11px] leading-relaxed text-[#9CC5FF]">
                      <span className="font-semibold text-white">Handoff: </span>
                      {team.handoff}
                    </div>
                  </div>
                  {isStaffMember && onJumpToSection && (
                    <button
                      type="button"
                      onClick={() => onJumpToSection(team.targetSection)}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/15"
                    >
                      <span>{team.targetLabel}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#091b33] p-5 space-y-2">
            <h3 className="text-sm font-bold text-white">Escalation &amp; Coordination Protocol</h3>
            <p className="text-xs leading-relaxed text-[#B8E7FF]/80">
              P0 Safety Incidents (child safety, credible violence, active doxxing) bypass normal queues: remove immediately, save the reference ID, and ping Trust &amp; Safety directly. For cross-team questions or policy edge cases, include the ticket/user ID, brief factual context, and the exact rule in question so teammates can resolve it on the first pass.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
