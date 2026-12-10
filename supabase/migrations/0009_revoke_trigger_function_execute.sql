-- ============================================================================
-- MOGG AI Migration 0009: Revoke Direct RPC Execute on Trigger Functions
-- ============================================================================

REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.recalculate_submission_votes() FROM PUBLIC, anon, authenticated;
