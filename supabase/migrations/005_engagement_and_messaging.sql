-- ============================================================================
-- HOPPIC MIGRATION 005: PROFILE ASSETS, MESSAGING UPGRADES, MUTUALS & HOPXP
-- ============================================================================
-- Preserves 001-004 cleanly. Adds server-authoritative HopXP progression tables,
-- full-screen messaging attachment/read/reaction columns, mutual-follow indexes,
-- and strict Row-Level Security (RLS) rules.

-- 1. PROFILE THEME, PRESENCE & HOPXP SUMMARY COLUMNS
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NULL;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS xp_total INTEGER NOT NULL DEFAULT 0 CHECK (xp_total >= 0);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS xp_level INTEGER NOT NULL DEFAULT 1 CHECK (xp_level >= 1);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS featured_achievement_ids TEXT[] NOT NULL DEFAULT '{}';

-- Ensure users can never directly alter server-owned XP/level/role fields from client SQL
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
  );

-- 2. FAST MUTUAL FRIENDS INDEX ON FOLLOWS
CREATE INDEX IF NOT EXISTS idx_follows_following
  ON public.follows(following_id, follower_id);

-- 3. DIRECT MESSAGES RICH MEDIA, REPLIES, REACTIONS & READ RECEIPTS
ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS message_type TEXT NOT NULL DEFAULT 'text'
    CHECK (message_type IN ('text', 'image', 'video', 'gif', 'shared_video'));

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS media_url TEXT NULL;

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS media_poster_url TEXT NULL;

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS gif_provider TEXT NULL CHECK (gif_provider IS NULL OR gif_provider IN ('klipy', 'giphy'));

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS shared_video_snapshot JSONB NULL;

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS reply_to_id TEXT NULL;

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS read_by_user_ids TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_direct_messages_thread_created
  ON public.direct_messages(thread_id, created_at DESC);

-- 4. HOPXP TRANSACTIONS & ACHIEVEMENTS (SERVER-AUTHORITATIVE)
CREATE TABLE IF NOT EXISTS public.xp_transactions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rule_key TEXT NOT NULL,
  xp_delta INTEGER NOT NULL CHECK (xp_delta > 0),
  reason TEXT NOT NULL,
  reference_id TEXT NULL,
  dedupe_key TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user_created
  ON public.xp_transactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.achievement_definitions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('creator', 'community', 'collaboration', 'discovery', 'consistency')),
  icon_key TEXT NOT NULL,
  requirement_label TEXT NOT NULL,
  target_progress INTEGER NOT NULL DEFAULT 1,
  xp_reward INTEGER NOT NULL DEFAULT 0,
  rarity TEXT NOT NULL DEFAULT 'common' CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic')),
  rarity_basis TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.user_achievements (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES public.achievement_definitions(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
  unlocked_at TIMESTAMPTZ NULL,
  PRIMARY KEY (user_id, achievement_id)
);

ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;

-- Strict RLS: Users can read their own XP transactions; ONLY server service_role can insert/update/delete.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'xp_transactions' AND policyname = 'Owners view own XP transactions'
  ) THEN
    CREATE POLICY "Owners view own XP transactions"
      ON public.xp_transactions FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'achievement_definitions' AND policyname = 'Signed-in users view achievement definitions'
  ) THEN
    CREATE POLICY "Signed-in users view achievement definitions"
      ON public.achievement_definitions FOR SELECT
      USING (auth.role() = 'authenticated');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_achievements' AND policyname = 'Signed-in users view earned achievements'
  ) THEN
    CREATE POLICY "Signed-in users view earned achievements"
      ON public.user_achievements FOR SELECT
      USING (auth.role() = 'authenticated');
  END IF;
END $$;
