-- ============================================================================
-- MOGG AI Migration 0001: Extensions, Enums & Shared Trigger Helpers
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM (
    'player',
    'creator',
    'influencer',
    'moderator',
    'admin'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.game_type AS ENUM (
    'ai_media',
    'coded',
    'hybrid'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.game_status AS ENUM (
    'draft',
    'waiting_room',
    'featured',
    'archived',
    'suspended'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.asset_kind AS ENUM (
    'thumbnail',
    'preview_video',
    'demo_media',
    'game_package',
    'hybrid_asset',
    'licensed_collab'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.submission_state AS ENUM (
    'DRAFT',
    'SUBMITTED',
    'VALIDATING',
    'PENDING',
    'APPROVED',
    'FEATURED',
    'ARCHIVED',
    'REJECTED',
    'SUSPENDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.vote_status AS ENUM (
    'active',
    'flagged',
    'disputed',
    'voided'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.slot_kind AS ENUM (
    'standard',
    'featured_hero',
    'influencer_exclusive'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.session_context AS ENUM (
    'studio_preview',
    'waiting_room_demo',
    'main_platform',
    'collab_page'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.collab_status AS ENUM (
    'pending',
    'active',
    'paused',
    'completed',
    'terminated'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_row_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only and cannot be modified or deleted.', TG_TABLE_NAME;
END;
$$;
-- ============================================================================
-- MOGG AI Migration 0002: Users & Creator Profiles
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,30}$'),
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60),
  avatar_url TEXT,
  bio TEXT DEFAULT '' CHECK (char_length(bio) <= 500),
  role public.user_role NOT NULL DEFAULT 'creator',
  -- Non-purchasable, non-transferable free-to-play arcade engagement points
  arcade_points BIGINT NOT NULL DEFAULT 0 CHECK (arcade_points >= 0),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  suspended_reason TEXT,
  suspended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_username ON public.users(username);

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.creator_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  handle TEXT NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9_-]{3,30}$'),
  headline TEXT DEFAULT '' CHECK (char_length(headline) <= 140),
  studio_bio TEXT DEFAULT '' CHECK (char_length(studio_bio) <= 2000),
  website_url TEXT,
  reputation_score INT NOT NULL DEFAULT 0 CHECK (reputation_score >= 0),
  badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_submissions INT NOT NULL DEFAULT 0 CHECK (total_submissions >= 0),
  approved_games INT NOT NULL DEFAULT 0 CHECK (approved_games >= 0),
  featured_placements INT NOT NULL DEFAULT 0 CHECK (featured_placements >= 0),
  total_plays BIGINT NOT NULL DEFAULT 0 CHECK (total_plays >= 0),
  total_votes_received INT NOT NULL DEFAULT 0 CHECK (total_votes_received >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creator_profiles_reputation
  ON public.creator_profiles(reputation_score DESC);

DROP TRIGGER IF EXISTS trg_creator_profiles_updated_at ON public.creator_profiles;
CREATE TRIGGER trg_creator_profiles_updated_at
  BEFORE UPDATE ON public.creator_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision public.users and public.creator_profiles on Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  raw_username TEXT;
  clean_username TEXT;
  final_username TEXT;
  raw_display TEXT;
BEGIN
  raw_username := COALESCE(
    NEW.raw_user_meta_data->>'username',
    split_part(COALESCE(NEW.email, 'player'), '@', 1)
  );
  clean_username := lower(regexp_replace(raw_username, '[^a-zA-Z0-9_]', '_', 'g'));
  IF char_length(clean_username) < 3 THEN
    clean_username := clean_username || '_mogg';
  END IF;
  clean_username := left(clean_username, 22);

  IF EXISTS (SELECT 1 FROM public.users WHERE username = clean_username) THEN
    final_username := clean_username || '_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  ELSE
    final_username := clean_username;
  END IF;

  raw_display := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'display_name'), ''),
    final_username
  );

  INSERT INTO public.users (id, username, display_name, avatar_url, role)
  VALUES (
    NEW.id,
    final_username,
    left(raw_display, 60),
    NEW.raw_user_meta_data->>'avatar_url',
    'creator'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.creator_profiles (user_id, handle, headline, badges)
  VALUES (
    NEW.id,
    final_username,
    'Original Game Creator on MOGG AI',
    jsonb_build_array(
      jsonb_build_object(
        'id', 'early_arcade_pioneer',
        'label', 'Arcade Pioneer',
        'awarded_at', NOW()
      )
    )
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
-- ============================================================================
-- MOGG AI Migration 0003: Games, Versions, Runtime Manifests & Assets
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  creator_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  active_version_id UUID,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 100),
  short_description TEXT NOT NULL CHECK (char_length(short_description) BETWEEN 10 AND 220),
  description TEXT NOT NULL DEFAULT '',
  rules TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'arcade',
  game_type public.game_type NOT NULL,
  status public.game_status NOT NULL DEFAULT 'draft',
  thumbnail_asset_id UUID,
  preview_video_asset_id UUID,
  is_staff_pick BOOLEAN NOT NULL DEFAULT FALSE,
  rights_declaration JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_plays BIGINT NOT NULL DEFAULT 0 CHECK (total_plays >= 0),
  unique_players BIGINT NOT NULL DEFAULT 0 CHECK (unique_players >= 0),
  total_votes INT NOT NULL DEFAULT 0 CHECK (total_votes >= 0),
  avg_session_seconds INT NOT NULL DEFAULT 0 CHECK (avg_session_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_games_creator_id ON public.games(creator_id);
CREATE INDEX IF NOT EXISTS idx_games_status ON public.games(status);
CREATE INDEX IF NOT EXISTS idx_games_category ON public.games(category);
CREATE INDEX IF NOT EXISTS idx_games_staff_pick ON public.games(is_staff_pick) WHERE is_staff_pick = TRUE;

DROP TRIGGER IF EXISTS trg_games_updated_at ON public.games;
CREATE TRIGGER trg_games_updated_at
  BEFORE UPDATE ON public.games
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.game_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID REFERENCES public.games(id) ON DELETE CASCADE,
  version_id UUID,
  uploader_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  asset_kind public.asset_kind NOT NULL,
  file_name TEXT NOT NULL,
  r2_bucket TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  public_url TEXT,
  mime_type TEXT NOT NULL,
  byte_size BIGINT NOT NULL CHECK (byte_size >= 0),
  sha256_hash TEXT,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  license_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_game_assets_game_id ON public.game_assets(game_id);
CREATE INDEX IF NOT EXISTS idx_game_assets_uploader_id ON public.game_assets(uploader_id);

CREATE TABLE IF NOT EXISTS public.game_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  version_string TEXT NOT NULL CHECK (version_string ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?$'),
  changelog TEXT DEFAULT '',
  package_asset_id UUID REFERENCES public.game_assets(id) ON DELETE SET NULL,
  entry_file TEXT NOT NULL DEFAULT 'index.js',
  sha256_hash TEXT,
  -- Approved runtime manifest: engine, capabilities, dependencies, resource limits, version
  runtime_manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (validation_status IN ('pending', 'passed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_id, version_string)
);

CREATE INDEX IF NOT EXISTS idx_game_versions_game_id ON public.game_versions(game_id);

-- Cross-table foreign keys
DO $$ BEGIN
  ALTER TABLE public.games
    ADD CONSTRAINT fk_games_active_version
    FOREIGN KEY (active_version_id) REFERENCES public.game_versions(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.games
    ADD CONSTRAINT fk_games_thumbnail_asset
    FOREIGN KEY (thumbnail_asset_id) REFERENCES public.game_assets(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.games
    ADD CONSTRAINT fk_games_preview_video_asset
    FOREIGN KEY (preview_video_asset_id) REFERENCES public.game_assets(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.game_assets
    ADD CONSTRAINT fk_game_assets_version
    FOREIGN KEY (version_id) REFERENCES public.game_versions(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- ============================================================================
-- MOGG AI Migration 0004: Submissions, State Transitions & Moderation Reviews
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.game_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.game_versions(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  state public.submission_state NOT NULL DEFAULT 'DRAFT',
  voting_starts_at TIMESTAMPTZ,
  voting_ends_at TIMESTAMPTZ,
  validation_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  vote_count INT NOT NULL DEFAULT 0 CHECK (vote_count >= 0),
  trending_48h_votes INT NOT NULL DEFAULT 0 CHECK (trending_48h_votes >= 0),
  composite_rank_score NUMERIC(10, 4) NOT NULL DEFAULT 0,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  rejection_reason TEXT,
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  featured_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_state ON public.game_submissions(state);
CREATE INDEX IF NOT EXISTS idx_submissions_creator ON public.game_submissions(creator_id);
CREATE INDEX IF NOT EXISTS idx_submissions_ranking
  ON public.game_submissions(state, composite_rank_score DESC, vote_count DESC);

DROP TRIGGER IF EXISTS trg_game_submissions_updated_at ON public.game_submissions;
CREATE TRIGGER trg_game_submissions_updated_at
  BEFORE UPDATE ON public.game_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Immutable history of every submission state transition with timestamp & actor
CREATE TABLE IF NOT EXISTS public.submission_state_transitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.game_submissions(id) ON DELETE CASCADE,
  from_state public.submission_state,
  to_state public.submission_state NOT NULL,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role public.user_role,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submission_transitions_sub
  ON public.submission_state_transitions(submission_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_submission_transitions_immutable ON public.submission_state_transitions;
CREATE TRIGGER trg_submission_transitions_immutable
  BEFORE UPDATE OR DELETE ON public.submission_state_transitions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE TABLE IF NOT EXISTS public.game_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.game_submissions(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  security_passed BOOLEAN NOT NULL,
  functionality_passed BOOLEAN NOT NULL,
  originality_score SMALLINT NOT NULL CHECK (originality_score BETWEEN 1 AND 10),
  technical_score SMALLINT NOT NULL CHECK (technical_score BETWEEN 1 AND 10),
  editorial_score SMALLINT NOT NULL CHECK (editorial_score BETWEEN 1 AND 10),
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'reject', 'request_changes', 'suspend')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_game_reviews_submission ON public.game_reviews(submission_id);
-- ============================================================================
-- MOGG AI Migration 0005: Community Voting & Limited Platform Slots
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.game_submissions(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  weight NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (weight >= 0 AND weight <= 5),
  account_age_hours INT NOT NULL DEFAULT 0,
  ip_hash TEXT,
  device_hash TEXT,
  status public.vote_status NOT NULL DEFAULT 'active',
  dispute_reason TEXT,
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (submission_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_votes_submission_status
  ON public.votes(submission_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_votes_game ON public.votes(game_id);
CREATE INDEX IF NOT EXISTS idx_votes_ip_hash ON public.votes(ip_hash, created_at DESC);

DROP TRIGGER IF EXISTS trg_votes_updated_at ON public.votes;
CREATE TRIGGER trg_votes_updated_at
  BEFORE UPDATE ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Keep denormalized vote tallies accurate whenever votes are cast, flagged, or voided
CREATE OR REPLACE FUNCTION public.recalculate_submission_votes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_sub_id UUID;
  target_game_id UUID;
  target_creator_id UUID;
  active_total INT;
  recent_total INT;
BEGIN
  target_sub_id := COALESCE(NEW.submission_id, OLD.submission_id);
  target_game_id := COALESCE(NEW.game_id, OLD.game_id);

  SELECT COUNT(*)::INT
    INTO active_total
    FROM public.votes
   WHERE submission_id = target_sub_id
     AND status = 'active';

  SELECT COUNT(*)::INT
    INTO recent_total
    FROM public.votes
   WHERE submission_id = target_sub_id
     AND status = 'active'
     AND created_at >= NOW() - INTERVAL '48 hours';

  UPDATE public.game_submissions
     SET vote_count = active_total,
         trending_48h_votes = recent_total
   WHERE id = target_sub_id
   RETURNING creator_id INTO target_creator_id;

  UPDATE public.games
     SET total_votes = (
       SELECT COUNT(*)::INT
         FROM public.votes
        WHERE game_id = target_game_id
          AND status = 'active'
     )
   WHERE id = target_game_id;

  IF target_creator_id IS NOT NULL THEN
    UPDATE public.creator_profiles
       SET total_votes_received = (
         SELECT COUNT(*)::INT
           FROM public.votes v
           JOIN public.games g ON g.id = v.game_id
          WHERE g.creator_id = target_creator_id
            AND v.status = 'active'
       )
     WHERE user_id = target_creator_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recalculate_submission_votes ON public.votes;
CREATE TRIGGER trg_recalculate_submission_votes
  AFTER INSERT OR UPDATE OR DELETE ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.recalculate_submission_votes();

-- Limited Platform Slots (Active placements, scheduled rotations & slot history)
CREATE TABLE IF NOT EXISTS public.game_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_number INT NOT NULL CHECK (slot_number >= 1),
  slot_kind public.slot_kind NOT NULL DEFAULT 'standard',
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  submission_id UUID REFERENCES public.game_submissions(id) ON DELETE SET NULL,
  campaign_id UUID,
  assigned_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  min_daily_plays_threshold INT NOT NULL DEFAULT 5,
  is_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  rotation_notes TEXT DEFAULT '',
  archived_reason TEXT,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce at most one active occupant per slot_number and one active slot per game
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_slot_number
  ON public.game_slots(slot_number)
  WHERE is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_slot_game
  ON public.game_slots(game_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_game_slots_schedule
  ON public.game_slots(is_active, starts_at, ends_at);

DROP TRIGGER IF EXISTS trg_game_slots_updated_at ON public.game_slots;
CREATE TRIGGER trg_game_slots_updated_at
  BEFORE UPDATE ON public.game_slots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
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
