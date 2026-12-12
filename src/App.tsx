/**
 * @file src/App.tsx
 * @description Root application shell for HopPic.
 */

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Home, Inbox, Moon, PlusSquare, ShieldCheck, Sun, Trees, User, Users } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { FriendsGroupsView } from './components/FriendsGroupsView';
import { InboxView } from './components/InboxView';
import { ProfileView } from './components/ProfileView';
import { SafetyAndAdminModal } from './components/SafetyAndAdminModal';
import { UploadStudioView } from './components/UploadStudioView';
import { VideoFeedView } from './components/VideoFeedView';
import { apiRequest } from './lib/api';
import { applyThemeToDocument, normalizeThemeId } from './lib/themes';
import type {
  PlatformConfigState,
  PrivateAccountDetails,
  ReportTargetType,
  ThemeId,
  VideoRecord,
} from './shared/types';

type PrimaryTab = 'home' | 'friends' | 'upload' | 'inbox' | 'profile';

const THEME_PREF_KEY = 'hoppic_guest_theme';

export default function App() {
  const [activeTab, setActiveTab] = useState<PrimaryTab>('home');
  const [feedTab, setFeedTab] = useState<'for_you' | 'following'>('for_you');
  const [searchQuery, setSearchQuery] = useState('');

  const [guestTheme, setGuestTheme] = useState<ThemeId>(() => {
    try {
      return normalizeThemeId(window.localStorage.getItem(THEME_PREF_KEY));
    } catch {
      return 'charcoal';
    }
  });

  const [currentUser, setCurrentUser] = useState<PrivateAccountDetails | null>(null);
  const [founderBootstrapped, setFounderBootstrapped] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigState | null>(null);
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

  const refreshAuth = useCallback(async (): Promise<PrivateAccountDetails | null> => {
    try {
      const res = await apiRequest<{
        user: PrivateAccountDetails | null;
        founderBootstrapped: boolean;
        googleOAuthEnabled: boolean;
        config?: PlatformConfigState;
      }>('/api/auth/me');
      setCurrentUser(res.user);
      setFounderBootstrapped(res.founderBootstrapped);
      setGoogleOAuthEnabled(Boolean(res.googleOAuthEnabled));
      if (res.config) setPlatformConfig(res.config);
      return res.user;
    } catch {
      return null;
    }
  }, []);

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
  }, [refreshAuth]);

  useEffect(() => {
    refreshFeed(feedTab, searchQuery);
  }, [feedTab, searchQuery, currentUser?.id]);

  const activeTheme: ThemeId = normalizeThemeId(currentUser?.profileTheme || guestTheme);

  useEffect(() => {
    applyThemeToDocument(
      activeTheme,
      currentUser?.profileFont || 'system',
      Boolean(currentUser?.reducedMotion),
    );
  }, [activeTheme, currentUser?.profileFont, currentUser?.reducedMotion]);

  async function setThemeChoice(nextTheme: ThemeId) {
    setGuestTheme(nextTheme);
    try {
      window.localStorage.setItem(THEME_PREF_KEY, nextTheme);
    } catch {
      // ignore storage failure
    }
    if (currentUser) {
      try {
        const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ profileTheme: nextTheme }),
        });
        setCurrentUser(res.user);
      } catch {
        // fallback already applied to document via guestTheme if offline
      }
    }
  }

  function toggleThemeQuick() {
    const order: ThemeId[] = ['charcoal', 'white', 'forest'];
    const idx = order.indexOf(activeTheme);
    const nextTheme = order[(idx + 1) % order.length];
    void setThemeChoice(nextTheme);
  }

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
      {/* DESKTOP LEFT SIDEBAR NAVIGATION */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
        <div>
          <div className="px-2 py-2">
            <div className="text-xl font-bold tracking-tight text-[var(--hp-text)]">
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
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)] font-semibold'
                      : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]/60 hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-[var(--hp-border)] pt-4">
          <button
            type="button"
            onClick={toggleThemeQuick}
            aria-label={`Cycle theme (current: ${activeTheme})`}
            className="flex min-h-[40px] w-full items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
          >
            <span className="flex items-center gap-2">
              {activeTheme === 'white' ? (
                <Sun className="h-4 w-4" />
              ) : activeTheme === 'forest' ? (
                <Trees className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
              <span>
                Theme: {activeTheme === 'charcoal' ? 'Charcoal' : activeTheme === 'white' ? 'White' : 'Forest'}
              </span>
            </span>
            <span className="text-[var(--hp-muted)]">Next</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSafetyModalTab('blueprint');
              setSafetyModalOpen(true);
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Status &amp; Safety</span>
          </button>

          {currentUser ? (
            <button
              type="button"
              onClick={() => {
                setViewingProfileId(null);
                setActiveTab('profile');
              }}
              className="flex min-h-[44px] w-full items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-left text-xs hover:bg-[var(--hp-surface-2)]"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[var(--hp-text)]">@{currentUser.username}</div>
                <div className="truncate text-[var(--hp-muted)]">{currentUser.role}</div>
              </div>
              <span className="shrink-0 font-semibold text-[var(--hp-text)]">Account</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="min-h-[44px] w-full rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
            >
              Sign In
            </button>
          )}
        </div>
      </aside>

      {/* MAIN WORKSPACE VIEWPORT */}
      <main className="relative flex-1 overflow-y-auto overflow-x-hidden">
        {platformConfig?.maintenanceMode && (
          <div
            role="status"
            className="sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 py-2 text-xs text-[var(--hp-warn-text)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>Maintenance Mode:</strong>{' '}
              {platformConfig.maintenanceMessage || 'HopPic is undergoing scheduled maintenance.'}
            </span>
          </div>
        )}

        {activeTab === 'home' && (
          <VideoFeedView
            videos={videos}
            activeTab={feedTab}
            onTabChange={setFeedTab}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onOpenUploadTab={() => setActiveTab('upload')}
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
            onReportMessage={(target) => {
              setReportTarget(target);
              setSafetyModalTab('safety');
              setSafetyModalOpen(true);
            }}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            viewingUserId={viewingProfileId}
            activeTheme={activeTheme}
            onToggleTheme={toggleThemeQuick}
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
            onOpenReportModal={(target) => {
              setReportTarget(target);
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

      {/* MOBILE BOTTOM NAVIGATION BAR (transparent over Home video feed, themed surface elsewhere) */}
      <nav
        aria-label="Mobile primary navigation"
        className={`fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-5 items-center lg:hidden ${
          activeTab === 'home'
            ? 'border-t border-transparent bg-gradient-to-t from-black/75 via-black/35 to-transparent text-white'
            : 'border-t border-[var(--hp-border)] bg-[var(--hp-surface)]/95 backdrop-blur-md text-[var(--hp-text)]'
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
                activeTab === 'home'
                  ? active
                    ? 'text-white font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
                    : 'text-white/75 hover:text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
                  : active
                  ? 'text-[var(--hp-text)] font-semibold'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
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
        onRefreshSession={refreshAuth}
        founderBootstrapped={founderBootstrapped}
        googleOAuthEnabled={googleOAuthEnabled}
      />

      <SafetyAndAdminModal
        isOpen={safetyModalOpen}
        initialTab={safetyModalTab}
        initialReportTarget={reportTarget}
        currentUser={currentUser}
        onClose={() => setSafetyModalOpen(false)}
        onConfigUpdated={(cfg) => setPlatformConfig(cfg)}
        onRequireAuth={() => {
          setSafetyModalOpen(false);
          setAuthModalOpen(true);
        }}
      />
    </div>
  );
}
