import {
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { getR2Config } from "@/lib/env";
import { getR2Client } from "@/lib/r2/client";
import type { AssetKind } from "@/types/database";

export interface AssetUploadConstraint {
  allowedMimeTypes: readonly string[];
  maxBytes: number;
  isPublicReadable: boolean;
  folderPrefix: string;
}

export const ASSET_POLICIES: Record<AssetKind, AssetUploadConstraint> = {
  thumbnail: {
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/avif"],
    maxBytes: 8 * 1024 * 1024, // 8 MB
    isPublicReadable: true,
    folderPrefix: "public/thumbnails",
  },
  preview_video: {
    allowedMimeTypes: ["video/mp4", "video/webm"],
    maxBytes: 120 * 1024 * 1024, // 120 MB
    isPublicReadable: true,
    folderPrefix: "public/previews",
  },
  demo_media: {
    allowedMimeTypes: [
      "video/mp4",
      "video/webm",
      "image/png",
      "image/jpeg",
      "image/webp",
      "audio/mpeg",
      "audio/ogg",
    ],
    maxBytes: 150 * 1024 * 1024, // 150 MB
    isPublicReadable: true,
    folderPrefix: "public/ai-media",
  },
  game_package: {
    allowedMimeTypes: [
      "application/zip",
      "application/x-zip-compressed",
    ],
    maxBytes: 50 * 1024 * 1024, // 50 MB
    isPublicReadable: false,
    folderPrefix: "packages/quarantine",
  },
  hybrid_asset: {
    allowedMimeTypes: [
      "image/png",
      "image/jpeg",
      "image/webp",
      "audio/mpeg",
      "audio/ogg",
      "audio/wav",
      "video/mp4",
      "video/webm",
      "application/json",
    ],
    maxBytes: 60 * 1024 * 1024, // 60 MB
    isPublicReadable: true,
    folderPrefix: "public/hybrid-assets",
  },
  licensed_collab: {
    allowedMimeTypes: [
      "image/png",
      "image/jpeg",
      "image/webp",
      "video/mp4",
      "video/webm",
    ],
    maxBytes: 80 * 1024 * 1024, // 80 MB
    isPublicReadable: true,
    folderPrefix: "public/collabs",
  },
};

export function sanitizeUploadFileName(fileName: string): string {
  const baseName = fileName.split(/[\\/]/).pop() ?? "asset";
  const cleaned = baseName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "");

  if (!cleaned || cleaned.includes("..")) {
    throw new Error("Invalid upload file name.");
  }
  return cleaned.slice(0, 100);
}

export function validateUploadPolicy(params: {
  assetKind: AssetKind;
  mimeType: string;
  byteSize: number;
  fileName: string;
}) {
  const policy = ASSET_POLICIES[params.assetKind];
  if (!policy) {
    throw new Error(`Unsupported asset kind: ${params.assetKind}`);
  }
  if (params.byteSize <= 0 || params.byteSize > policy.maxBytes) {
    throw new Error(
      `File size ${params.byteSize} bytes exceeds limit (${policy.maxBytes} bytes) for ${params.assetKind}.`
    );
  }
  if (!policy.allowedMimeTypes.includes(params.mimeType)) {
    throw new Error(
      `MIME type "${params.mimeType}" is not permitted for ${params.assetKind}.`
    );
  }
  sanitizeUploadFileName(params.fileName);
  return policy;
}

export function buildR2ObjectKey(params: {
  assetKind: AssetKind;
  uploaderId: string;
  gameId?: string;
  fileName: string;
  uniqueToken?: string;
}): string {
  const policy = ASSET_POLICIES[params.assetKind];
  const safeName = sanitizeUploadFileName(params.fileName);
  const safeUploader = params.uploaderId.replace(/[^a-zA-Z0-9-]/g, "");
  const safeGame = params.gameId
    ? params.gameId.replace(/[^a-zA-Z0-9-]/g, "")
    : "unassigned";
  const token = params.uniqueToken ?? randomUUID();

  return `${policy.folderPrefix}/${safeUploader}/${safeGame}/${token}-${safeName}`;
}

export async function createPresignedAssetUpload(params: {
  assetKind: AssetKind;
  uploaderId: string;
  gameId?: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256Hash?: string;
}) {
  const policy = validateUploadPolicy(params);
  const cfg = getR2Config();
  const s3 = getR2Client();

  const r2Key = buildR2ObjectKey({
    assetKind: params.assetKind,
    uploaderId: params.uploaderId,
    gameId: params.gameId,
    fileName: params.fileName,
  });

  const command = new PutObjectCommand({
    Bucket: cfg.bucketName,
    Key: r2Key,
    ContentType: params.mimeType,
    ContentLength: params.byteSize,
    Metadata: {
      uploader_id: params.uploaderId,
      asset_kind: params.assetKind,
      ...(params.sha256Hash ? { sha256: params.sha256Hash } : {}),
    },
  });

  const expiresInSeconds = 600;
  const uploadUrl = await getSignedUrl(s3, command, {
    expiresIn: expiresInSeconds,
  });

  const publicUrl =
    policy.isPublicReadable && cfg.publicBaseUrl
      ? `${cfg.publicBaseUrl}/${r2Key}`
      : null;

  return {
    uploadUrl,
    r2Bucket: cfg.bucketName,
    r2Key,
    publicUrl,
    expiresInSeconds,
  };
}

export async function createPresignedAssetDownload(
  r2Key: string,
  expiresInSeconds = 300
): Promise<string> {
  const cfg = getR2Config();
  const s3 = getR2Client();
  const command = new GetObjectCommand({
    Bucket: cfg.bucketName,
    Key: r2Key,
  });
  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds });
}
