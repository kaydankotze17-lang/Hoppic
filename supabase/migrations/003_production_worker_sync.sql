-- ============================================================================
-- HOPPIC MIGRATION 003: PRODUCTION WORKER SYNC, EXTERNAL VIDEOS & STRICT RLS
-- ============================================================================
-- Safe incremental migration preserving 001 & 002 while adding missing
-- production columns, tables, and service-role state snapshot storage.

-- 1. PROFILE CUSTOM TEXT SIZE & GOVERNANCE COLUMNS
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_text_size TEXT NOT NULL DEFAULT 'default'
    CHECK (profile_text_size IN ('small', 'default', 'large', 'xlarge'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS triage_badge TEXT NULL;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS teams TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS badges JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. VIDEO EXTERNAL PLAYBACK & ARCHIVE COLUMNS
ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS external_source_url TEXT NULL;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS external_platform TEXT NULL;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS external_embed_url TEXT NULL;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS playback_mode TEXT NOT NULL DEFAULT 'native_video'
    CHECK (playback_mode IN ('native_video', 'upgraded_embed', 'poster_link'));

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS downloads_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NULL;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS content_hash TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_videos_external_platform
  ON public.videos(external_platform, created_at DESC);

-- 3. DIRECT THREADS & MESSAGES (SERVER-ENFORCED CONTINUITY)
CREATE TABLE IF NOT EXISTS public.direct_threads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  participant_ids TEXT[] NOT NULL DEFAULT '{}',
  is_trust_safety_system BOOLEAN NOT NULL DEFAULT FALSE,
  is_message_request BOOLEAN NOT NULL DEFAULT FALSE,
  last_message_preview TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.direct_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES public.direct_threads(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_username TEXT NOT NULL,
  sender_deleted_account BOOLEAN NOT NULL DEFAULT FALSE,
  is_system_trust_safety BOOLEAN NOT NULL DEFAULT FALSE,
  is_deleted_for_all BOOLEAN NOT NULL DEFAULT FALSE,
  body TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. MEDIA ASSET LEDGER & WORKER STATE SNAPSHOT TABLE (SERVICE-ROLE ONLY)
CREATE TABLE IF NOT EXISTS public.media_assets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('videos', 'images', 'attachments')),
  kind TEXT NOT NULL,
  url TEXT NOT NULL,
  provider TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  reference_key TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'replaced_pending_cleanup', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hoppic_platform_state (
  id TEXT PRIMARY KEY,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS on all new tables; hoppic_platform_state intentionally defines
-- zero anon/authenticated policies so ONLY server-side service_role access works.
ALTER TABLE public.direct_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hoppic_platform_state ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'media_assets' AND policyname = 'Owners view own media assets'
  ) THEN
    CREATE POLICY "Owners view own media assets"
      ON public.media_assets FOR SELECT
      USING (auth.uid()::text = owner_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'direct_threads' AND policyname = 'Participants view own threads'
  ) THEN
    CREATE POLICY "Participants view own threads"
      ON public.direct_threads FOR SELECT
      USING (is_trust_safety_system = TRUE OR auth.uid()::text = ANY(participant_ids));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'direct_messages' AND policyname = 'Participants view thread messages'
  ) THEN
    CREATE POLICY "Participants view thread messages"
      ON public.direct_messages FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.direct_threads t
          WHERE t.id = thread_id
            AND (t.is_trust_safety_system = TRUE OR auth.uid()::text = ANY(t.participant_ids))
        )
      );
  END IF;
END $$;
