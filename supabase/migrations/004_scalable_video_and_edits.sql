-- ============================================================================
-- HOPPIC MIGRATION 004: 1M+ SCALABLE VIDEO ARCHITECTURE & EDIT DISCOVERY
-- ============================================================================
-- Incremental PostgreSQL / Supabase migration adding scalable video capacity
-- columns, composite indexes, background processing queue, and audit/enforcement
-- storage while preserving all 001-003 data.

-- 1. VIDEO STORAGE CLASS, EDIT CATEGORY & SCALABLE INDEXING METADATA
ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS storage_class TEXT NOT NULL DEFAULT 'direct_upload'
    CHECK (storage_class IN ('direct_upload', 'external_index'));

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS edit_category TEXT NULL
    CHECK (edit_category IS NULL OR edit_category IN (
      'Anime edits',
      'Movie and TV edits',
      'Gaming edits',
      'Sports edits',
      'Cinematic edits',
      'Music edits',
      'Creative transitions',
      'Other original video edits'
    ));

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS is_edit BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS quality_score NUMERIC(6,4) NOT NULL DEFAULT 0;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS safety_class TEXT NOT NULL DEFAULT 'safe'
    CHECK (safety_class IN ('safe', 'restricted', 'review'));

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS availability_status TEXT NOT NULL DEFAULT 'available'
    CHECK (availability_status IN ('available', 'broken_embed', 'deleted'));

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS thumbnail_status TEXT NOT NULL DEFAULT 'ready'
    CHECK (thumbnail_status IN ('pending', 'ready', 'failed'));

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS views_count BIGINT NOT NULL DEFAULT 0;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS likes_count BIGINT NOT NULL DEFAULT 0;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS saves_count BIGINT NOT NULL DEFAULT 0;

-- Composite pagination & Edit Discovery indexes for 1M+ row scaling
CREATE INDEX IF NOT EXISTS idx_videos_feed_page
  ON public.videos (visibility, safety_class, availability_status, is_archived, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_videos_edit_discover
  ON public.videos (is_edit, edit_category, quality_score DESC, created_at DESC)
  WHERE safety_class = 'safe' AND availability_status = 'available' AND is_archived = FALSE;

CREATE INDEX IF NOT EXISTS idx_videos_storage_class
  ON public.videos (storage_class, processing_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_videos_hashtags_gin
  ON public.videos USING GIN (hashtags);

-- 2. BACKGROUND VIDEO PROCESSING & FAILURE RECOVERY QUEUE
CREATE TABLE IF NOT EXISTS public.video_processing_jobs (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  storage_class TEXT NOT NULL CHECK (storage_class IN ('direct_upload', 'external_index')),
  job_type TEXT NOT NULL CHECK (job_type IN ('transcode_metadata', 'thumbnail_extract', 'external_refresh', 'duplicate_check')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_processing_jobs_status
  ON public.video_processing_jobs (status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_processing_jobs_video
  ON public.video_processing_jobs (video_id);

-- 3. AUDIT LOGS & ENFORCEMENT INDEXES
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
  ON public.audit_logs (actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.enforcement_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  action_type TEXT NOT NULL,
  reason TEXT NOT NULL,
  policy_section TEXT NOT NULL,
  target_video_id TEXT NULL,
  actor_id TEXT NOT NULL,
  actor_username TEXT NOT NULL,
  appeal_status TEXT NOT NULL DEFAULT 'none',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enforcement_user
  ON public.enforcement_records (user_id, created_at DESC);

-- Service-role only protection on background processing & enforcement ledgers
ALTER TABLE public.video_processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enforcement_records ENABLE ROW LEVEL SECURITY;
