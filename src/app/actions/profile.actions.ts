"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSessionUser } from "@/services/auth.service";
import { updateCreatorAndUserProfile } from "@/services/profiles.service";

export interface ProfileActionState {
  error?: string;
  success?: string;
}

export async function updateProfileAction(
  _prevState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const session = await getCurrentSessionUser();
  if (!session) {
    return { error: "You must be signed in to update your profile." };
  }

  if (session.user.is_suspended) {
    return { error: "Suspended accounts cannot edit public profiles." };
  }

  const raw = {
    displayName: String(formData.get("displayName") ?? ""),
    bio: String(formData.get("bio") ?? ""),
    avatarUrl: String(formData.get("avatarUrl") ?? ""),
    handle: String(formData.get("handle") ?? ""),
    headline: String(formData.get("headline") ?? ""),
    studioBio: String(formData.get("studioBio") ?? ""),
    websiteUrl: String(formData.get("websiteUrl") ?? ""),
  };

  try {
    await updateCreatorAndUserProfile(session.user.id, raw);
    revalidatePath("/", "layout");
    revalidatePath("/settings/profile");
    revalidatePath(`/creators/${raw.handle.trim().toLowerCase()}`);
    return { success: "Profile and Creator identity updated." };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Failed to save profile.",
    };
  }
}
