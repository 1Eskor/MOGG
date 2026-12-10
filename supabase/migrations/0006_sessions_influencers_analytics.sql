-- ============================================================================
-- MOGG AI Migration 0006: Influencers, Campaigns, Referrals, Sessions & Analytics
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.influencer_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  brand_name TEXT NOT NULL CHECK (char_length(brand_name) BETWEEN 2 AND 80),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  tagline TEXT DEFAULT '' CHECK (char_length(tagline) <= 160),
  bio TEXT DEFAULT '' CHECK (char_length(bio) <= 2000),
  avatar_url TEXT,
  banner_url TEXT,
  theme_color TEXT NOT NULL DEFAULT '#8B5CF6',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  status public.collab_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_influencer_profiles_updated_at ON public.influencer_profiles;
CREATE TRIGGER trg_influencer_profiles_updated_at
  BEFORE UPDATE ON public.influencer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  influencer_id UUID NOT NULL REFERENCES public.influencer_profiles(user_id) ON DELETE RESTRICT,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  description TEXT DEFAULT '',
  custom_thumbnail_asset_id UUID REFERENCES public.game_assets(id) ON DELETE SET NULL,
  licensed_assets JSONB NOT NULL DEFAULT '[]'::jsonb,
  exclusive_slot_requested BOOLEAN NOT NULL DEFAULT FALSE,
  status public.collab_status NOT NULL DEFAULT 'pending',
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_campaigns_influencer ON public.campaigns(influencer_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_game ON public.campaigns(game_id);

DROP TRIGGER IF EXISTS trg_campaigns_updated_at ON public.campaigns;
CREATE TRIGGER trg_campaigns_updated_at
  BEFORE UPDATE ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$ BEGIN
  ALTER TABLE public.game_slots
    ADD CONSTRAINT fk_game_slots_campaign
    FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Za-z0-9_-]{4,32}$'),
  clicks_count BIGINT NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  unique_visitors_count BIGINT NOT NULL DEFAULT 0 CHECK (unique_visitors_count >= 0),
  signups_count BIGINT NOT NULL DEFAULT 0 CHECK (signups_count >= 0),
  play_sessions_count BIGINT NOT NULL DEFAULT 0 CHECK (play_sessions_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_referrals_updated_at ON public.referrals;
CREATE TRIGGER trg_referrals_updated_at
  BEFORE UPDATE ON public.referrals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.referral_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id UUID NOT NULL REFERENCES public.referrals(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('click', 'signup', 'play')),
  visitor_hash TEXT,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_referral_events_referral
  ON public.referral_events(referral_id, event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS public.game_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  version_id UUID REFERENCES public.game_versions(id) ON DELETE SET NULL,
  player_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  visitor_hash TEXT,
  slot_id UUID REFERENCES public.game_slots(id) ON DELETE SET NULL,
  referral_id UUID REFERENCES public.referrals(id) ON DELETE SET NULL,
  context public.session_context NOT NULL DEFAULT 'main_platform',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INT NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  telemetry JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_game ON public.game_sessions(game_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_player ON public.game_sessions(player_id);

CREATE TABLE IF NOT EXISTS public.creator_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL DEFAULT CURRENT_DATE,
  plays INT NOT NULL DEFAULT 0 CHECK (plays >= 0),
  unique_players INT NOT NULL DEFAULT 0 CHECK (unique_players >= 0),
  total_duration_seconds BIGINT NOT NULL DEFAULT 0 CHECK (total_duration_seconds >= 0),
  votes_received INT NOT NULL DEFAULT 0 CHECK (votes_received >= 0),
  referral_plays INT NOT NULL DEFAULT 0 CHECK (referral_plays >= 0),
  featured_minutes INT NOT NULL DEFAULT 0 CHECK (featured_minutes >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_id, metric_date)
);

CREATE INDEX IF NOT EXISTS idx_creator_analytics_creator_date
  ON public.creator_analytics(creator_id, metric_date DESC);

-- Future-ready configurable revenue-share data model (strictly inactive for real-money payouts in v1)
CREATE TABLE IF NOT EXISTS public.revenue_share_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  game_id UUID REFERENCES public.games(id) ON DELETE CASCADE,
  influencer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  creator_share_bps INT NOT NULL DEFAULT 0 CHECK (creator_share_bps BETWEEN 0 AND 10000),
  influencer_share_bps INT NOT NULL DEFAULT 0 CHECK (influencer_share_bps BETWEEN 0 AND 10000),
  payouts_activated BOOLEAN NOT NULL DEFAULT FALSE CHECK (payouts_activated = FALSE),
  legal_agreement_ref TEXT,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (creator_share_bps + influencer_share_bps <= 10000)
);

DROP TRIGGER IF EXISTS trg_revenue_share_configs_updated_at ON public.revenue_share_configs;
CREATE TRIGGER trg_revenue_share_configs_updated_at
  BEFORE UPDATE ON public.revenue_share_configs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
