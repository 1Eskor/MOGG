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
