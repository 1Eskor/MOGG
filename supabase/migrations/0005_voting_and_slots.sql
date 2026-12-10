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
