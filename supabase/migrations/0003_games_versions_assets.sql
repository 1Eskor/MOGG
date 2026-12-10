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
