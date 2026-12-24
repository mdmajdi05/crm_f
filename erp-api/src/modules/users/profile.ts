import { audit } from "@/lib/audit";
import {
  hashPassword,
  loadSessionUserById,
  revokeAllSessions,
  startSession,
  verifyPassword,
} from "@/lib/auth";
import { destroyAsset, storeFile } from "@/lib/cloudinary";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { serializeMe } from "@/modules/auth/serializer";

export interface ProfileInput {
  name?: string;
  phone?: string;
}

export async function getProfile(userId: string) {
  const user = await loadSessionUserById(userId);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED");
  return serializeMe(user);
}

export async function updateProfile(userId: string, input: ProfileInput) {
  const data: { name?: string; phone?: string | null } = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.phone !== undefined) data.phone = input.phone.trim() || null;

  await prisma.user.update({ where: { id: userId }, data });
  await audit({
    actorId: userId,
    action: "profile.update",
    entity: "User",
    entityId: userId,
    meta: { fields: Object.keys(data) },
  });

  const user = await loadSessionUserById(userId);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED");
  return serializeMe(user);
}

export async function updateAvatar(userId: string, file: File) {
  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarPublicId: true },
  });
  if (!current) throw new ApiError(404, "NOT_FOUND");

  const stored = await storeFile(file, "avatars");
  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: stored.url, avatarPublicId: stored.publicId },
  });

  if (current.avatarPublicId) await destroyAsset(current.avatarPublicId, "avatars");

  const user = await loadSessionUserById(userId);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED");
  return serializeMe(user);
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user?.passwordHash) throw new ApiError(422, "INVALID_CURRENT_PASSWORD");

  const matches = await verifyPassword(currentPassword, user.passwordHash);
  if (!matches) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "currentPassword", message: "Current password is incorrect" },
    ]);
  }

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(newPassword) },
  });

  // Sign out every existing session, then start a fresh one for this device.
  await revokeAllSessions(userId);
  const tokens = await startSession(userId);

  await audit({
    actorId: userId,
    action: "profile.password",
    entity: "User",
    entityId: userId,
  });

  return tokens;
}
