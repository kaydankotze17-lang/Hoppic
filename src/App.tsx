/**
 * @file src/App.tsx
 * @description Root application shell for HopPic Flow.
 *
 * Beginner Note:
 * This component coordinates the 5 primary navigation tabs (Home, Friends,
 * Upload +, Inbox, Profile), loads the active user session from `/api/auth/me`,
 * synchronizes the Forest Theme Engine, and opens the Auth and Safety/Admin modals.
 */

import { useEffect, useState } from 'react';
import { Home, Inbox, PlusSquare, ShieldCheck, User, Users } from 'lucide-react';
import { AuthModal, type DemoPersona } from './components/AuthModal';
import { FriendsGroupsView } from './components/FriendsGroupsView';
import { InboxView } from './components/InboxView';
import { ProfileView } from './components/ProfileView';
import { SafetyAndAdminModal } from './components/SafetyAndAdminModal';
import { UploadStudioView } from './components/UploadStudioView';
import { VideoFeedView } from './components/VideoFeedView';
import { apiRequest } from './lib/api';
import { applyThemeToDocument } from './lib/themes';
import type { PrivateAccountDetails, ReportTargetType, VideoRecord } from './shared/types';

type PrimaryTab = 'home' | 'friends' | 'upload' | 'inbox' | 'profile';

export default function App() {
  const [activeTab, setActiveTab] = useState<PrimaryTab>('home');
  const [feedTab, setFeedTab] = useState<'for_you' | 'following'>('for_you');
  const [searchQuery, setSearchQuery] = useState('');

  const [currentUser, setCurrentUser] = useState<PrivateAccountDetails | null>(null);
  const [founderBootstrapped, setFounderBootstrapped] = useState(false);
  const [isDevMode, setIsDevMode] = useState(false);
  const [demoPersonas, setDemoPersonas] = useState<DemoPersona[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [safetyModalTab, setSafetyModalTab] = useState<'safety' | 'admin' | 'blueprint'>('safety');
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    timestampSec?: number;
  } | null>(null);

  async function refreshAuth() {
    try {
      const res = await apiRequest<{
        user: PrivateAccountDetails | null;
        founderBootstrapped: boolean;
        isDevMode: boolean;
        demoPersonas: DemoPersona[];
      }>('/api/auth/me');
      setCurrentUser(res.user);
      setFounderBootstrapped(res.founderBootstrapped);
      setIsDevMode(res.isDevMode);
      setDemoPersonas(res.demoPersonas);
    } catch {
      // ignore initial auth fetch errors
    }
  }

  async function refreshFeed(tab = feedTab, q = searchQuery) {
    try {
      const params = new URLSearchParams({ tab, q });
      const res = await apiRequest<{ videos: VideoRecord[] }>(`/api/feed?${params.toString()}`);
      setVideos(res.videos);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    refreshAuth();
  }, []);

  useEffect(() => {
    refreshFeed(feedTab, searchQuery);
  }, [feedTab, searchQuery, currentUser?.id]);

  // Apply Forest default or user-selected Theme & Typography Studio settings
  useEffect(() => {
    applyThemeToDocument(
      currentUser?.profileTheme || 'forest',
      currentUser?.profileFont || 'jakarta',
      Boolean(currentUser?.reducedMotion),
    );
  }, [currentUser?.profileTheme, currentUser?.profileFont, currentUser?.reducedMotion]);

  function handleVideoUpdated(updated: VideoRecord) {
    setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
  }

  function handleVideoCreated(created: VideoRecord) {
    setVideos((prev) => [created, ...prev]);
    setActiveTab('home');
  }

  function handleVideoDeleted(videoId: string) {
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
  }

  const myVideos = currentUser ? videos.filter((v) => v.creatorId === currentUser.id) : [];

  const navItems: Array<{ id: PrimaryTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'friends', label: 'Friends', icon: Users },
    { id: 'upload', label: 'Upload', icon: PlusSquare },
    { id: 'inbox', label: 'Inbox', icon: Inbox },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[var(--hp-bg)] text-[var(--hp-text)]">
      {/* DESKTOP LEFT SIDEBAR NAVIGATION (Responsive expansion for 1440px viewports) */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-white/10 bg-[var(--hp-surface)] p-4">
        <div>
          <div className="px-2 py-2">
            <div className="font-display text-xl font-bold tracking-tight text-[var(--hp-text)]">
              HopPic
            </div>
            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">Your world. One swipe away.</p>
          </div>

          <nav aria-label="Primary navigation" className="mt-6 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'profile') setViewingProfileId(null);
                    setActiveTab(item.id);
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]'
                      : 'text-[var(--hp-muted)] hover:bg-white/5 hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => {
              setSafetyModalTab('blueprint');
              setSafetyModalOpen(true);
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <ShieldCheck className="h-4 w-4 text-[var(--hp-accent)]" />
            <span>Status &amp; Safety</span>
          </button>

          {currentUser ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[var(--hp-bg)] px-3 text-left text-xs hover:bg-[var(--hp-surface-2)]"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[var(--hp-text)]">@{currentUser.username}</div>
                <div className="truncate text-[var(--hp-muted)]">{currentUser.role}</div>
              </div>
              <span className="shrink-0 text-[var(--hp-accent)] font-semibold">Switch</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="min-h-[44px] w-full rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
            >
              Sign In
            </button>
          )}
        </div>
      </aside>

      {/* MAIN WORKSPACE VIEWPORT */}
      <main className="relative flex-1 overflow-y-auto overflow-x-hidden">
        {activeTab === 'home' && (
          <VideoFeedView
            videos={videos}
            activeTab={feedTab}
            onTabChange={setFeedTab}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onVideoUpdated={handleVideoUpdated}
            onOpenCreatorProfile={(creatorId) => {
              setViewingProfileId(creatorId);
              setActiveTab('profile');
            }}
            onOpenReportModal={(target) => {
              setReportTarget(target);
              setSafetyModalTab('safety');
              setSafetyModalOpen(true);
            }}
          />
        )}

        {activeTab === 'friends' && (
          <FriendsGroupsView
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onOpenReportModal={(target) => {
              setReportTarget(target);
              setSafetyModalTab('safety');
              setSafetyModalOpen(true);
            }}
          />
        )}

        {activeTab === 'upload' && (
          <UploadStudioView
            currentUser={currentUser}
            myVideos={myVideos}
            onRequireAuth={() => setAuthModalOpen(true)}
            onUserUpdated={(user) => setCurrentUser(user)}
            onVideoCreated={handleVideoCreated}
            onVideoUpdated={handleVideoUpdated}
            onVideoDeleted={handleVideoDeleted}
          />
        )}

        {activeTab === 'inbox' && (
          <InboxView
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onOpenSafetyCentre={() => {
              setSafetyModalTab('safety');
              setSafetyModalOpen(true);
            }}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            viewingUserId={viewingProfileId}
            onResetToSelf={() => setViewingProfileId(null)}
            onRequireAuth={() => setAuthModalOpen(true)}
            onUserUpdated={(user) => {
              setCurrentUser(user);
              refreshAuth();
            }}
            onOpenSafetyCentre={() => {
              setSafetyModalTab('safety');
              setSafetyModalOpen(true);
            }}
            onOpenAdminConsole={() => {
              setSafetyModalTab('admin');
              setSafetyModalOpen(true);
            }}
            onOpenBlueprint={() => {
              setSafetyModalTab('blueprint');
              setSafetyModalOpen(true);
            }}
            onSelectVideo={() => setActiveTab('home')}
          />
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR (5 primary tabs, transparent/translucent over video, <= 15% cap) */}
      <nav
        aria-label="Mobile primary navigation"
        className={`fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 items-center border-t border-white/10 lg:hidden ${
          activeTab === 'home'
            ? 'bg-black/55 backdrop-blur-md'
            : 'bg-[var(--hp-surface)]/95 backdrop-blur-md'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'profile') setViewingProfileId(null);
                setActiveTab(item.id);
              }}
              className={`flex h-full min-w-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? 'text-[var(--hp-accent)]' : 'text-white/75 hover:text-white'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(user) => {
          setCurrentUser(user);
          refreshAuth();
        }}
        founderBootstrapped={founderBootstrapped}
        isDevMode={isDevMode}
        demoPersonas={demoPersonas}
      />

      <SafetyAndAdminModal
        isOpen={safetyModalOpen}
        initialTab={safetyModalTab}
        initialReportTarget={reportTarget}
        currentUser={currentUser}
        onClose={() => setSafetyModalOpen(false)}
        onRequireAuth={() => {
          setSafetyModalOpen(false);
          setAuthModalOpen(true);
        }}
      />
    </div>
  );
}
