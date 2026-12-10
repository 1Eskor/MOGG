-- ============================================================================
-- MOGG AI Migration 0008: Foreign-Key Indexes, Optimized RLS Policies & Realtime
-- ============================================================================

-- Ensure all remaining foreign key columns are indexed for JOIN / CASCADE performance
CREATE INDEX IF NOT EXISTS idx_games_active_version ON public.games(active_version_id);
CREATE INDEX IF NOT EXISTS idx_games_thumbnail_asset ON public.games(thumbnail_asset_id);
CREATE INDEX IF NOT EXISTS idx_games_preview_video_asset ON public.games(preview_video_asset_id);
CREATE INDEX IF NOT EXISTS idx_game_assets_version_id ON public.game_assets(version_id);
CREATE INDEX IF NOT EXISTS idx_game_versions_package_asset ON public.game_versions(package_asset_id);
CREATE INDEX IF NOT EXISTS idx_game_submissions_game_id ON public.game_submissions(game_id);
CREATE INDEX IF NOT EXISTS idx_game_submissions_version_id ON public.game_submissions(version_id);
CREATE INDEX IF NOT EXISTS idx_submission_transitions_actor ON public.submission_state_transitions(actor_id);
CREATE INDEX IF NOT EXISTS idx_game_reviews_reviewer ON public.game_reviews(reviewer_id);
CREATE INDEX IF NOT EXISTS idx_votes_user_id ON public.votes(user_id);
CREATE INDEX IF NOT EXISTS idx_votes_reviewed_by ON public.votes(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_game_slots_submission ON public.game_slots(submission_id);
CREATE INDEX IF NOT EXISTS idx_game_slots_campaign ON public.game_slots(campaign_id);
CREATE INDEX IF NOT EXISTS idx_game_slots_assigned_by ON public.game_slots(assigned_by);
CREATE INDEX IF NOT EXISTS idx_campaigns_thumbnail ON public.campaigns(custom_thumbnail_asset_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_created_by ON public.campaigns(created_by);
CREATE INDEX IF NOT EXISTS idx_referrals_campaign ON public.referrals(campaign_id);
CREATE INDEX IF NOT EXISTS idx_referral_events_user ON public.referral_events(user_id);
CREATE INDEX IF NOT EXISTS idx_game_sessions_version ON public.game_sessions(version_id);
CREATE INDEX IF NOT EXISTS idx_game_sessions_slot ON public.game_sessions(slot_id);
CREATE INDEX IF NOT EXISTS idx_game_sessions_referral ON public.game_sessions(referral_id);
CREATE INDEX IF NOT EXISTS idx_revenue_share_creator ON public.revenue_share_configs(creator_id);
CREATE INDEX IF NOT EXISTS idx_revenue_share_game ON public.revenue_share_configs(game_id);
CREATE INDEX IF NOT EXISTS idx_revenue_share_influencer ON public.revenue_share_configs(influencer_id);
CREATE INDEX IF NOT EXISTS idx_platform_settings_updated_by ON public.platform_settings(updated_by);

-- Helper functions in private schema for RLS initPlan optimization
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.users
     WHERE id = (SELECT auth.uid())
       AND is_suspended = FALSE
       AND role IN ('moderator', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.users
     WHERE id = (SELECT auth.uid())
       AND is_suspended = FALSE
       AND role = 'admin'
  );
$$;

-- Enable RLS across all domain tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_state_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.influencer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revenue_share_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- 1. users
CREATE POLICY "Users are publicly readable"
  ON public.users FOR SELECT USING (TRUE);

CREATE POLICY "Users can update own non-privileged profile fields"
  ON public.users FOR UPDATE
  TO authenticated
  USING (((SELECT auth.uid()) = id AND is_suspended = FALSE) OR (SELECT private.is_admin()))
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT auth.uid()) = id
      AND role = (SELECT u.role FROM public.users u WHERE u.id = (SELECT auth.uid()))
      AND is_suspended = (SELECT u.is_suspended FROM public.users u WHERE u.id = (SELECT auth.uid()))
      AND arcade_points = (SELECT u.arcade_points FROM public.users u WHERE u.id = (SELECT auth.uid()))
    )
  );

CREATE POLICY "Admins can insert or delete user accounts"
  ON public.users FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "Admins can delete user accounts"
  ON public.users FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- 2. creator_profiles
CREATE POLICY "Creator profiles are publicly readable"
  ON public.creator_profiles FOR SELECT USING (TRUE);

CREATE POLICY "Creators can insert own creator profile"
  ON public.creator_profiles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Creators can update own bio and headline"
  ON public.creator_profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR (SELECT private.is_admin()))
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT auth.uid()) = user_id
      AND reputation_score = (
        SELECT cp.reputation_score
          FROM public.creator_profiles cp
         WHERE cp.user_id = (SELECT auth.uid())
      )
    )
  );

-- 3. games
CREATE POLICY "Public can view non-draft or own games"
  ON public.games FOR SELECT
  USING (
    status IN ('waiting_room', 'featured', 'archived')
    OR creator_id = (SELECT auth.uid())
    OR (SELECT private.is_staff())
  );

CREATE POLICY "Creators can create own games"
  ON public.games FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = creator_id
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE id = (SELECT auth.uid()) AND is_suspended = FALSE
    )
  );

CREATE POLICY "Creators and staff can update games"
  ON public.games FOR UPDATE
  TO authenticated
  USING (creator_id = (SELECT auth.uid()) OR (SELECT private.is_staff()))
  WITH CHECK (creator_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

-- 4. game_assets & game_versions
CREATE POLICY "Assets readable when parent game is readable"
  ON public.game_assets FOR SELECT
  USING (
    uploader_id = (SELECT auth.uid())
    OR (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_assets.game_id
        AND g.status IN ('waiting_room', 'featured', 'archived')
    )
  );

CREATE POLICY "Authenticated creators can upload own assets"
  ON public.game_assets FOR INSERT
  TO authenticated
  WITH CHECK (uploader_id = (SELECT auth.uid()));

CREATE POLICY "Versions readable when parent game is readable"
  ON public.game_versions FOR SELECT
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_versions.game_id
        AND (
          g.creator_id = (SELECT auth.uid())
          OR g.status IN ('waiting_room', 'featured', 'archived')
        )
    )
  );

CREATE POLICY "Creators can create versions for own games"
  ON public.game_versions FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_versions.game_id
        AND g.creator_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Creators and staff can update versions"
  ON public.game_versions FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_versions.game_id
        AND g.creator_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_versions.game_id
        AND g.creator_id = (SELECT auth.uid())
    )
  );

-- 5. game_submissions, transitions & reviews
CREATE POLICY "Public can view Waiting Room and Featured submissions"
  ON public.game_submissions FOR SELECT
  USING (
    state IN ('PENDING', 'APPROVED', 'FEATURED', 'ARCHIVED')
    OR creator_id = (SELECT auth.uid())
    OR (SELECT private.is_staff())
  );

CREATE POLICY "Creators can create own draft submissions"
  ON public.game_submissions FOR INSERT
  TO authenticated
  WITH CHECK (creator_id = (SELECT auth.uid()));

CREATE POLICY "Creators can update own DRAFT submissions; staff can update all"
  ON public.game_submissions FOR UPDATE
  TO authenticated
  USING (
    (creator_id = (SELECT auth.uid()) AND state IN ('DRAFT', 'REJECTED'))
    OR (SELECT private.is_staff())
  )
  WITH CHECK (
    creator_id = (SELECT auth.uid()) OR (SELECT private.is_staff())
  );

CREATE POLICY "Creators and staff can read submission state transitions"
  ON public.submission_state_transitions FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.game_submissions s
      WHERE s.id = submission_state_transitions.submission_id
        AND s.creator_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Authenticated actors can append transitions for permitted submissions"
  ON public.submission_state_transitions FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_staff())
    OR (
      actor_id = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.game_submissions s
        WHERE s.id = submission_state_transitions.submission_id
          AND s.creator_id = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY "Creators and staff can view game reviews"
  ON public.game_reviews FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.game_submissions s
      WHERE s.id = game_reviews.submission_id
        AND s.creator_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Only staff can write game reviews"
  ON public.game_reviews FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()) AND reviewer_id = (SELECT auth.uid()));

-- 6. votes
CREATE POLICY "Active votes are publicly readable"
  ON public.votes FOR SELECT
  USING (
    status = 'active'
    OR user_id = (SELECT auth.uid())
    OR (SELECT private.is_staff())
  );

CREATE POLICY "Authenticated non-suspended users can vote on eligible submissions"
  ON public.votes FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = (SELECT auth.uid()) AND u.is_suspended = FALSE
    )
    AND EXISTS (
      SELECT 1 FROM public.game_submissions s
      WHERE s.id = votes.submission_id
        AND s.creator_id <> (SELECT auth.uid())
        AND s.state IN ('PENDING', 'APPROVED')
        AND (s.voting_starts_at IS NULL OR s.voting_starts_at <= NOW())
        AND (s.voting_ends_at IS NULL OR s.voting_ends_at >= NOW())
    )
  );

CREATE POLICY "Staff can manage disputed or flagged votes"
  ON public.votes FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

-- 7. game_slots & platform_settings
CREATE POLICY "Game slots are publicly readable"
  ON public.game_slots FOR SELECT USING (TRUE);

CREATE POLICY "Staff can insert game slots"
  ON public.game_slots FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY "Staff can update game slots"
  ON public.game_slots FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY "Staff can delete game slots"
  ON public.game_slots FOR DELETE
  TO authenticated
  USING ((SELECT private.is_staff()));

CREATE POLICY "Platform settings are publicly readable"
  ON public.platform_settings FOR SELECT USING (TRUE);

CREATE POLICY "Admins can insert platform settings"
  ON public.platform_settings FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "Admins can update platform settings"
  ON public.platform_settings FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- 8. influencers, campaigns & referrals
CREATE POLICY "Active influencer profiles are publicly readable"
  ON public.influencer_profiles FOR SELECT
  USING (
    status = 'active'
    OR user_id = (SELECT auth.uid())
    OR (SELECT private.is_staff())
  );

CREATE POLICY "Users can insert own influencer profile"
  ON public.influencer_profiles FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

CREATE POLICY "Users can update own influencer profile"
  ON public.influencer_profiles FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()))
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

CREATE POLICY "Active campaigns are publicly readable"
  ON public.campaigns FOR SELECT
  USING (
    status = 'active'
    OR influencer_id = (SELECT auth.uid())
    OR (SELECT private.is_staff())
  );

CREATE POLICY "Staff and influencers can insert campaigns"
  ON public.campaigns FOR INSERT
  TO authenticated
  WITH CHECK (influencer_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

CREATE POLICY "Staff and influencers can update campaigns"
  ON public.campaigns FOR UPDATE
  TO authenticated
  USING (influencer_id = (SELECT auth.uid()) OR (SELECT private.is_staff()))
  WITH CHECK (influencer_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

CREATE POLICY "Referrals readable by campaign owner and staff"
  ON public.referrals FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = referrals.campaign_id
        AND c.influencer_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Referral events readable by staff"
  ON public.referral_events FOR SELECT
  TO authenticated
  USING ((SELECT private.is_staff()));

-- 9. sessions & analytics
CREATE POLICY "Players can view own game sessions"
  ON public.game_sessions FOR SELECT
  TO authenticated
  USING (
    player_id = (SELECT auth.uid())
    OR (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_sessions.game_id
        AND g.creator_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Anyone can start a game session"
  ON public.game_sessions FOR INSERT
  WITH CHECK (player_id IS NULL OR player_id = (SELECT auth.uid()));

CREATE POLICY "Creator analytics visible to game creator and staff"
  ON public.creator_analytics FOR SELECT
  TO authenticated
  USING (creator_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

CREATE POLICY "Revenue share configs visible to participants and admins"
  ON public.revenue_share_configs FOR SELECT
  TO authenticated
  USING (
    creator_id = (SELECT auth.uid())
    OR influencer_id = (SELECT auth.uid())
    OR (SELECT private.is_admin())
  );

CREATE POLICY "Only admins insert revenue share configs"
  ON public.revenue_share_configs FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "Only admins update revenue share configs"
  ON public.revenue_share_configs FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- 10. notifications & audit_logs
CREATE POLICY "Users read own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Staff read audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING ((SELECT private.is_staff()));

CREATE POLICY "Staff append audit logs"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

-- Enable Realtime on live interactive tables
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.votes;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.game_submissions;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.game_slots;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
