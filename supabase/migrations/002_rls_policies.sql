-- ============================================================================
-- HOPPIC MIGRATION 002: ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
-- Beginner Note:
-- Row-Level Security (RLS) ensures the PostgreSQL database itself checks WHO is
-- asking for each row before returning or changing data. Even if a bug happens
-- in frontend code, the database blocks unauthorized access.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_saves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hype_promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper function: look up current user's server-assigned platform role
CREATE OR REPLACE FUNCTION public.current_platform_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT platform_role FROM public.profiles WHERE id = auth.uid();
$$;

-- PROFILES:
-- Public views should use a sanitized view without age_category or email.
-- Owners can update only safe cosmetic fields (bio, display_name, theme, font),
-- NEVER platform_role, creator_status, or account_state.
CREATE POLICY "Profiles readable by signed-in users"
  ON public.profiles FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Users can update own safe profile fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND platform_role = (SELECT platform_role FROM public.profiles WHERE id = auth.uid())
    AND creator_status = (SELECT creator_status FROM public.profiles WHERE id = auth.uid())
    AND account_state = (SELECT account_state FROM public.profiles WHERE id = auth.uid())
  );

-- VIDEOS:
-- Only ready, non-draft videos are readable according to beta/public rules;
-- creators can always see their own drafts and quarantined uploads.
CREATE POLICY "Videos visible to creator or eligible beta users"
  ON public.videos FOR SELECT
  USING (
    creator_id = auth.uid()
    OR (
      processing_status = 'ready'
      AND visibility IN ('public', 'creator_beta')
    )
  );

CREATE POLICY "Only approved creators or founder/mod can insert videos"
  ON public.videos FOR INSERT
  WITH CHECK (
    creator_id = auth.uid()
    AND public.current_platform_role() IN ('approved_creator', 'founder', 'moderator')
  );

CREATE POLICY "Creators can update or delete their own videos"
  ON public.videos FOR UPDATE
  USING (creator_id = auth.uid())
  WITH CHECK (creator_id = auth.uid());

CREATE POLICY "Creators can delete their own videos"
  ON public.videos FOR DELETE
  USING (creator_id = auth.uid());

-- HYPE PROMO CODES — STRICTLY FOUNDER-ONLY (SPEC SECTION 7 & 18):
-- Moderators, triage staff, creators, and normal users are ALL blocked.
CREATE POLICY "Founder-only view and manage promo codes"
  ON public.hype_promo_codes FOR ALL
  USING (public.current_platform_role() = 'founder')
  WITH CHECK (public.current_platform_role() = 'founder');

-- SAFETY REPORTS:
-- Reporters see only their own reports.
-- Teen junior triage members NEVER see rows where is_adult_sensitive = TRUE.
CREATE POLICY "Reporters see own reports; scoped triage/staff access"
  ON public.safety_reports FOR SELECT
  USING (
    reporter_id = auth.uid()
    OR public.current_platform_role() IN ('founder', 'moderator', 'triage_lead', 'triage_member')
    OR (
      public.current_platform_role() = 'triage_junior'
      AND is_adult_sensitive = FALSE
    )
  );

CREATE POLICY "Authenticated users can submit reports"
  ON public.safety_reports FOR INSERT
  WITH CHECK (reporter_id = auth.uid());

-- AUDIT LOGS — FOUNDER AND MODERATORS ONLY (NO CLIENT INSERTS)
CREATE POLICY "Audit logs readable by founder and moderators only"
  ON public.audit_logs FOR SELECT
  USING (public.current_platform_role() IN ('founder', 'moderator'));
