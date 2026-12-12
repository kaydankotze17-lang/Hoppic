-- ============================================================================
-- HOPPIC MIGRATION 001: CORE RELATIONAL SCHEMA (SUPABASE POSTGRESQL TARGET)
-- ============================================================================
-- Beginner Note:
-- A "migration" is a versioned SQL file that creates or updates your database
-- tables safely. Never edit production tables by hand without a migration file.
--
-- Rollback Note:
-- To roll back in a fresh staging DB, drop tables in reverse dependency order
-- inside a staging reset script, or restore from your pre-migration snapshot.

-- Enable UUID generation for primary keys
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ACCOUNTS & PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL CHECK (char_length(username) BETWEEN 3 AND 24),
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 50),
  avatar_url TEXT DEFAULT '',
  banner_url TEXT DEFAULT '',
  banner_text TEXT DEFAULT '',
  bio TEXT DEFAULT '' CHECK (char_length(bio) <= 300),
  -- Platform role is NEVER writable by the client; updated only via server functions
  platform_role TEXT NOT NULL DEFAULT 'standard'
    CHECK (platform_role IN ('founder', 'moderator', 'triage_lead', 'triage_member', 'triage_junior', 'approved_creator', 'standard')),
  account_state TEXT NOT NULL DEFAULT 'normal'
    CHECK (account_state IN ('normal', 'limited', 'suspended')),
  creator_status TEXT NOT NULL DEFAULT 'none'
    CHECK (creator_status IN ('none', 'pending', 'approved', 'revoked')),
  -- Private age eligibility ONLY ('teen' or 'adult'). Never exposed in public views.
  age_category TEXT NOT NULL DEFAULT 'teen' CHECK (age_category IN ('teen', 'adult')),
  profile_theme TEXT NOT NULL DEFAULT 'forest',
  profile_font TEXT NOT NULL DEFAULT 'jakarta',
  data_saver_mode BOOLEAN NOT NULL DEFAULT FALSE,
  reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  deletion_scheduled_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CREATOR BETA APPLICATIONS
CREATE TABLE IF NOT EXISTS public.creator_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  portfolio_note TEXT NOT NULL,
  content_focus TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'revoked')),
  reviewed_by UUID NULL REFERENCES public.profiles(id),
  review_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. VIDEOS & RIGHTS LEDGER
CREATE TABLE IF NOT EXISTS public.videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  caption TEXT NOT NULL DEFAULT '' CHECK (char_length(caption) <= 500),
  hashtags TEXT[] NOT NULL DEFAULT '{}',
  sound_title TEXT NOT NULL DEFAULT 'Original Audio',
  sound_permitted_reuse BOOLEAN NOT NULL DEFAULT TRUE,
  storage_key TEXT NOT NULL,
  poster_key TEXT DEFAULT '',
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  duration_sec NUMERIC(6,2) NOT NULL DEFAULT 0,
  trim_start_sec NUMERIC(6,2) NOT NULL DEFAULT 0,
  trim_end_sec NUMERIC(6,2) NOT NULL DEFAULT 0,
  text_overlay TEXT DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'creator_beta'
    CHECK (visibility IN ('public', 'creator_beta', 'unlisted', 'draft')),
  processing_status TEXT NOT NULL DEFAULT 'quarantined'
    CHECK (processing_status IN ('quarantined', 'processing', 'ready', 'failed')),
  rights_basis TEXT NOT NULL DEFAULT 'original_creator'
    CHECK (rights_basis IN ('original_creator', 'creator_licensed', 'curated_demo_seed', 'authorised_embed')),
  source_attribution TEXT NOT NULL DEFAULT 'Original HopPic Creator',
  allow_comments TEXT NOT NULL DEFAULT 'everyone' CHECK (allow_comments IN ('everyone', 'followers', 'off')),
  allow_downloads BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_videos_creator ON public.videos(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_videos_visibility ON public.videos(visibility, processing_status, created_at DESC);

-- 4. FOLLOWS, LIKES, SAVES, REPOSTS
CREATE TABLE IF NOT EXISTS public.follows (
  follower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE TABLE IF NOT EXISTS public.video_likes (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_id UUID NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, video_id)
);

CREATE TABLE IF NOT EXISTS public.video_saves (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_id UUID NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  collection_name TEXT NOT NULL DEFAULT 'Saved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, video_id)
);

-- 5. CONVERSATION (COMMENTS) — IMAGE ATTACHMENTS ALLOWED, NO GIFS OR VIDEO COMMENTS
CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 600),
  image_attachment_url TEXT NULL,
  is_creator_pick BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comments_video ON public.comments(video_id, created_at DESC);

-- 6. GROUPS, AGE CATEGORIES, & HYPE PROMO CODES (FOUNDER-ONLY)
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Creators',
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  age_category TEXT NOT NULL DEFAULT 'teen' CHECK (age_category IN ('teen', 'adult')),
  hype_points INTEGER NOT NULL DEFAULT 0 CHECK (hype_points >= 0),
  group_level INTEGER NOT NULL DEFAULT 0 CHECK (group_level BETWEEN 0 AND 10),
  max_members INTEGER NOT NULL DEFAULT 250,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hype_promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  hype_amount INTEGER NOT NULL CHECK (hype_amount > 0),
  max_redemptions INTEGER NOT NULL CHECK (max_redemptions > 0),
  redemptions_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NULL
);

-- 7. SAFETY REPORTS & IMMUTABLE AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.safety_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('video', 'comment', 'user', 'avatar', 'bio', 'message', 'group')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  video_timestamp_sec INTEGER NULL,
  is_adult_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'Received'
    CHECK (status IN ('Received', 'Under review', 'Escalated', 'Rejected', 'Request more info', 'Resolved')),
  resolution_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
