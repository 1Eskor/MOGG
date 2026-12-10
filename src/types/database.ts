export type UserRole =
  | "player"
  | "creator"
  | "influencer"
  | "moderator"
  | "admin";

export type GameType = "ai_media" | "coded" | "hybrid";

export type GameStatus =
  | "draft"
  | "waiting_room"
  | "featured"
  | "archived"
  | "suspended";

export type AssetKind =
  | "thumbnail"
  | "preview_video"
  | "demo_media"
  | "game_package"
  | "hybrid_asset"
  | "licensed_collab";

export type SubmissionState =
  | "DRAFT"
  | "SUBMITTED"
  | "VALIDATING"
  | "PENDING"
  | "APPROVED"
  | "FEATURED"
  | "ARCHIVED"
  | "REJECTED"
  | "SUSPENDED";

export type VoteStatus = "active" | "flagged" | "disputed" | "voided";

export type SlotKind = "standard" | "featured_hero" | "influencer_exclusive";

export type SessionContext =
  | "studio_preview"
  | "waiting_room_demo"
  | "main_platform"
  | "collab_page";

export type CollabStatus =
  | "pending"
  | "active"
  | "paused"
  | "completed"
  | "terminated";

export interface CreatorBadge {
  id: string;
  label: string;
  description?: string;
  awarded_at: string;
}

export interface UserRecord {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  role: UserRole;
  arcade_points: number;
  is_suspended: boolean;
  suspended_reason: string | null;
  suspended_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreatorProfileRecord {
  user_id: string;
  handle: string;
  headline: string;
  studio_bio: string;
  website_url: string | null;
  reputation_score: number;
  badges: CreatorBadge[];
  total_submissions: number;
  approved_games: number;
  featured_placements: number;
  total_plays: number;
  total_votes_received: number;
  created_at: string;
  updated_at: string;
}

export interface RuntimeManifest {
  schemaVersion: "1.0";
  gameType: GameType;
  runtime: {
    engine: "phaser" | "mogg-media-tree";
    version: string;
    entry: string;
    viewport: {
      width: number;
      height: number;
    };
  };
  capabilities: {
    audio: boolean;
    pointer: boolean;
    keyboard: boolean;
    gamepad: boolean;
  };
  limits: {
    maxBundleBytes: number;
    maxMemoryMB: number;
    maxSessionMinutes: number;
  };
  assets: Array<{
    path: string;
    sha256?: string;
    bytes?: number;
  }>;
}

export interface GameRecord {
  id: string;
  slug: string;
  creator_id: string;
  active_version_id: string | null;
  title: string;
  short_description: string;
  description: string;
  rules: string;
  category: string;
  game_type: GameType;
  status: GameStatus;
  thumbnail_asset_id: string | null;
  preview_video_asset_id: string | null;
  is_staff_pick: boolean;
  rights_declaration: Record<string, unknown>;
  total_plays: number;
  unique_players: number;
  total_votes: number;
  avg_session_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface GameSubmissionRecord {
  id: string;
  game_id: string;
  version_id: string;
  creator_id: string;
  state: SubmissionState;
  voting_starts_at: string | null;
  voting_ends_at: string | null;
  validation_report: Record<string, unknown>;
  vote_count: number;
  trending_48h_votes: number;
  composite_rank_score: number;
  rights_confirmed: boolean;
  rejection_reason: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  featured_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GameSlotRecord {
  id: string;
  slot_number: number;
  slot_kind: SlotKind;
  game_id: string;
  submission_id: string | null;
  campaign_id: string | null;
  assigned_by: string | null;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  min_daily_plays_threshold: number;
  is_manual_override: boolean;
  rotation_notes: string;
  archived_reason: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreatorPublicDirectoryEntry {
  user: Pick<
    UserRecord,
    "id" | "username" | "display_name" | "avatar_url" | "bio" | "role" | "created_at"
  >;
  profile: CreatorProfileRecord;
  games: Array<
    Pick<
      GameRecord,
      | "id"
      | "slug"
      | "title"
      | "short_description"
      | "category"
      | "game_type"
      | "status"
      | "is_staff_pick"
      | "total_plays"
      | "total_votes"
      | "created_at"
    > & {
      thumbnail_url?: string | null;
    }
  >;
  submissions: Array<
    Pick<
      GameSubmissionRecord,
      "id" | "game_id" | "state" | "vote_count" | "submitted_at" | "created_at"
    > & {
      game_title?: string;
    }
  >;
}
