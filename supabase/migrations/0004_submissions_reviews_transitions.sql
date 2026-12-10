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
