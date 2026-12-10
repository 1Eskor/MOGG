-- ============================================================================
-- MOGG AI Migration 0007: Notifications, Immutable Audit Logs & Platform Settings
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN (
      'submission_state',
      'moderation_review',
      'slot_promotion',
      'vote_milestone',
      'badge_awarded',
      'influencer_collab',
      'system'
    )
  ),
  title TEXT NOT NULL CHECK (char_length(title) <= 140),
  body TEXT NOT NULL CHECK (char_length(body) <= 1000),
  action_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role public.user_role,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT,
  before_state JSONB,
  after_state JSONB,
  ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON public.audit_logs(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id);

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_settings (key, value, description)
VALUES
  (
    'slot_configuration',
    '{"max_active_slots": 20, "hero_slots": 1, "max_influencer_exclusive_slots": 3, "min_daily_plays_threshold": 5, "grace_period_hours": 48}'::jsonb,
    'Active Main Platform slot capacity and automatic underperformance archival thresholds'
  ),
  (
    'voting_configuration',
    '{"default_voting_period_days": 14, "max_votes_per_hour_per_user": 20, "max_votes_per_hour_per_ip": 35, "new_account_flag_hours": 24}'::jsonb,
    'Waiting Room voting duration and anti-manipulation thresholds'
  ),
  (
    'selection_weights',
    '{"community_votes": 0.30, "demo_engagement": 0.25, "technical_originality": 0.25, "editorial_review": 0.20}'::jsonb,
    'Composite selection formula balancing community traction with quality and originality'
  )
ON CONFLICT (key) DO NOTHING;
