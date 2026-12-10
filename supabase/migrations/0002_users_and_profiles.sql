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
