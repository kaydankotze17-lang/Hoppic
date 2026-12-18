-- ============================================================================
-- HOPPIC MIGRATION 006: ENGAGEMENT SEGMENTS 2–10 WITH STRICT RLS
-- ============================================================================
-- Preserves 001–005. Adds HopStreaks, HopEvolution cosmetics, Live Reactions,
-- Interactive Polls/Prompts, HopChallenges, HopTogether Collaborations & Shared
-- Drafts, HopMoments, HopCollections, Community Room Messages, and Live Events.

-- 1. PROFILE PREFERENCES & HOPEVOLUTION / HOPSTREAKS COLUMNS
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS streak_time_zone TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS friend_streak_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS streak_available_freezes INTEGER NOT NULL DEFAULT 1 CHECK (streak_available_freezes >= 0 AND streak_available_freezes <= 2),
  ADD COLUMN IF NOT EXISTS evolution_stage_id TEXT NOT NULL DEFAULT 'beginner',
  ADD COLUMN IF NOT EXISTS equipped_evolution_frame_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS equipped_evolution_effect_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS equipped_evolution_badge_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{"roomInvites":true,"eventReminders":true,"collaborationInvites":true,"challengeUpdates":true,"streakRemindersMuted":false}'::jsonb;

-- Harden profile UPDATE policy so users cannot forge server-authoritative evolution stage
DROP POLICY IF EXISTS "Users can update own safe profile fields" ON public.profiles;
CREATE POLICY "Users can update own safe profile fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND platform_role = (SELECT platform_role FROM public.profiles WHERE id = auth.uid())
    AND creator_status = (SELECT creator_status FROM public.profiles WHERE id = auth.uid())
    AND account_state = (SELECT account_state FROM public.profiles WHERE id = auth.uid())
    AND xp_total = (SELECT xp_total FROM public.profiles WHERE id = auth.uid())
    AND xp_level = (SELECT xp_level FROM public.profiles WHERE id = auth.uid())
    AND evolution_stage_id = (SELECT evolution_stage_id FROM public.profiles WHERE id = auth.uid())
    AND streak_available_freezes = (SELECT streak_available_freezes FROM public.profiles WHERE id = auth.uid())
  );

-- 2. HOPSTREAKS DAILY RECORDS (SERVER-AUTHORITATIVE)
CREATE TABLE IF NOT EXISTS public.hop_streak_days (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  local_day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('active', 'freeze')),
  source_action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, local_day)
);

ALTER TABLE public.hop_streak_days ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_streak_days' AND policyname='Owners read own streak days') THEN
    CREATE POLICY "Owners read own streak days" ON public.hop_streak_days
      FOR SELECT USING (auth.uid() = user_id);
  END IF;
END $$;

-- 3. LIVE REACTIONS & INTERACTIVE POLLS
CREATE TABLE IF NOT EXISTS public.content_reactions (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('video', 'moment', 'challenge_entry')),
  target_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction_type TEXT NOT NULL CHECK (reaction_type IN ('like', 'love', 'laugh', 'surprised', 'supportive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (target_type, target_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_content_reactions_target
  ON public.content_reactions(target_type, target_id);

CREATE TABLE IF NOT EXISTS public.interactive_polls (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL,
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_type TEXT NOT NULL CHECK (post_type IN ('poll', 'question', 'quiz', 'prompt')),
  question TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  allow_vote_change BOOLEAN NOT NULL DEFAULT FALSE,
  show_results_before_vote BOOLEAN NOT NULL DEFAULT TRUE,
  closes_at TIMESTAMPTZ NULL,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interactive_poll_votes (
  poll_id TEXT NOT NULL REFERENCES public.interactive_polls(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  option_id TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (poll_id, user_id)
);

ALTER TABLE public.content_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interactive_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interactive_poll_votes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='content_reactions' AND policyname='Authenticated view reactions') THEN
    CREATE POLICY "Authenticated view reactions" ON public.content_reactions FOR SELECT USING (TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='content_reactions' AND policyname='Users manage own reactions') THEN
    CREATE POLICY "Users manage own reactions" ON public.content_reactions
      FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='interactive_polls' AND policyname='Public view polls') THEN
    CREATE POLICY "Public view polls" ON public.interactive_polls FOR SELECT USING (TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='interactive_poll_votes' AND policyname='Users view own poll votes') THEN
    CREATE POLICY "Users view own poll votes" ON public.interactive_poll_votes FOR SELECT USING (auth.uid() = user_id);
  END IF;
END $$;

-- 4. HOPCHALLENGES
CREATE TABLE IF NOT EXISTS public.hop_challenges (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  rules TEXT NOT NULL,
  artwork_url TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'All Edits',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('upcoming', 'active', 'completed')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  voting_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closes_at TIMESTAMPTZ NOT NULL,
  reward_xp INTEGER NOT NULL DEFAULT 50 CHECK (reward_xp >= 0),
  reward_badge_label TEXT NOT NULL DEFAULT 'Challenge Creator',
  created_by_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hop_challenge_entries (
  id TEXT PRIMARY KEY,
  challenge_id TEXT NOT NULL REFERENCES public.hop_challenges(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (challenge_id, creator_id, video_id)
);

CREATE TABLE IF NOT EXISTS public.hop_challenge_votes (
  challenge_id TEXT NOT NULL REFERENCES public.hop_challenges(id) ON DELETE CASCADE,
  entry_id TEXT NOT NULL REFERENCES public.hop_challenge_entries(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (challenge_id, user_id)
);

ALTER TABLE public.hop_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hop_challenge_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hop_challenge_votes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_challenges' AND policyname='Public read challenges') THEN
    CREATE POLICY "Public read challenges" ON public.hop_challenges FOR SELECT USING (TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_challenge_entries' AND policyname='Public read challenge entries') THEN
    CREATE POLICY "Public read challenge entries" ON public.hop_challenge_entries FOR SELECT USING (TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_challenge_votes' AND policyname='Users read own challenge votes') THEN
    CREATE POLICY "Users read own challenge votes" ON public.hop_challenge_votes FOR SELECT USING (auth.uid() = user_id);
  END IF;
END $$;

-- 5. HOPTOGETHER COLLABORATIONS & SHARED DRAFTS
CREATE TABLE IF NOT EXISTS public.collaboration_invites (
  id TEXT PRIMARY KEY,
  inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('video', 'draft')),
  target_id TEXT NOT NULL,
  target_title TEXT NOT NULL,
  role_label TEXT NOT NULL DEFAULT 'Co-Creator',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS public.shared_draft_projects (
  id TEXT PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT[] NOT NULL DEFAULT '{}',
  sound_title TEXT NOT NULL DEFAULT '',
  video_filter TEXT NOT NULL DEFAULT 'none',
  text_overlay TEXT NOT NULL DEFAULT '',
  clip_notes TEXT NOT NULL DEFAULT '',
  collaborator_ids UUID[] NOT NULL DEFAULT '{}',
  revisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  published_video_id TEXT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'published')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.collaboration_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_draft_projects ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='collaboration_invites' AND policyname='Participants read collaboration invites') THEN
    CREATE POLICY "Participants read collaboration invites" ON public.collaboration_invites
      FOR SELECT USING (auth.uid() = inviter_id OR auth.uid() = invitee_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='shared_draft_projects' AND policyname='Owners and collaborators access shared drafts') THEN
    CREATE POLICY "Owners and collaborators access shared drafts" ON public.shared_draft_projects
      FOR ALL USING (auth.uid() = owner_id OR auth.uid() = ANY(collaborator_ids))
      WITH CHECK (auth.uid() = owner_id OR auth.uid() = ANY(collaborator_ids));
  END IF;
END $$;

-- 6. HOPMOMENTS (SERVER-ENFORCED EXPIRY & AUDIENCE PRIVACY)
CREATE TABLE IF NOT EXISTS public.hop_moments (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('text', 'image', 'video')),
  media_url TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  background_tone TEXT NOT NULL DEFAULT '#123B68',
  audience TEXT NOT NULL DEFAULT 'public' CHECK (audience IN ('public', 'friends')),
  viewer_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hop_moments_expires_at
  ON public.hop_moments(expires_at DESC);

ALTER TABLE public.hop_moments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_moments' AND policyname='Non-expired moments respect audience') THEN
    CREATE POLICY "Non-expired moments respect audience" ON public.hop_moments
      FOR SELECT USING (
        expires_at > NOW() AND (
          auth.uid() = user_id
          OR audience = 'public'
          OR (
            audience = 'friends'
            AND EXISTS (
              SELECT 1 FROM public.follows f1
              JOIN public.follows f2 ON f1.follower_id = f2.following_id AND f1.following_id = f2.follower_id
              WHERE f1.follower_id = auth.uid() AND f1.following_id = public.hop_moments.user_id
            )
          )
        )
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_moments' AND policyname='Owners delete own moments') THEN
    CREATE POLICY "Owners delete own moments" ON public.hop_moments
      FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

-- 7. HOPCOLLECTIONS (VISIBILITY & SOURCE VIDEO PRIVACY)
CREATE TABLE IF NOT EXISTS public.hop_collections (
  id TEXT PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  video_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.hop_collections ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_collections' AND policyname='Public or owner reads collections') THEN
    CREATE POLICY "Public or owner reads collections" ON public.hop_collections
      FOR SELECT USING (visibility = 'public' OR auth.uid() = owner_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hop_collections' AND policyname='Owners manage own collections') THEN
    CREATE POLICY "Owners manage own collections" ON public.hop_collections
      FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
  END IF;
END $$;

-- 8. COMMUNITY ROOM MESSAGES & LIVE EVENT REMINDERS
CREATE TABLE IF NOT EXISTS public.community_room_messages (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_room_messages_group_created
  ON public.community_room_messages(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.event_reminders (
  event_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, user_id)
);

ALTER TABLE public.community_room_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_reminders ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='event_reminders' AND policyname='Users manage own event reminders') THEN
    CREATE POLICY "Users manage own event reminders" ON public.event_reminders
      FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
