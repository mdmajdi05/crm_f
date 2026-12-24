import { randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { fileTypeFromBuffer } from "file-type";
import { getEnv } from "./env";
import { ApiError } from "./handler";

export const UPLOAD_FOLDERS = [
  "products",
  "categories",
  "blogs",
  "logos",
  "pages",
  "avatars",
  "datasheets",
  "attachments",
] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
type AllowedMime = (typeof ALLOWED_MIME)[number];

const MB = 1024 * 1024;

export function maxBytesFor(folder: UploadFolder, mime: AllowedMime): number {
  if (folder === "avatars") return 2 * MB;
  if (mime === "application/pdf") return 10 * MB;
  if (folder === "attachments") return 10 * MB;
  return 5 * MB;
}

let configured = false;
function configure(): void {
  if (configured) return;
  const env = getEnv();
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
}

export interface StoredFile {
  url: string;
  publicId: string;
  mime: string;
  size: number;
  fileName: string;
}

function resolveMime(mime: string): AllowedMime | undefined {
  return ALLOWED_MIME.find((allowed) => allowed === mime);
}

/**
 * Detects the type from the bytes (never the file name or header), enforces the
 * size limits, uploads through a temporary file and always removes that file.
 */
export async function storeBuffer(
  buffer: Buffer,
  folder: UploadFolder,
  options: { fileName?: string; declaredMaxBytes?: number } = {},
): Promise<StoredFile> {
  configure();

  const detected = await fileTypeFromBuffer(buffer);
  const mime = detected ? resolveMime(detected.mime) : undefined;
  if (!detected || !mime) throw new ApiError(415, "UNSUPPORTED_TYPE");

  const maxBytes = Math.min(
    maxBytesFor(folder, mime),
    options.declaredMaxBytes ?? Number.POSITIVE_INFINITY,
  );
  if (buffer.byteLength > maxBytes) throw new ApiError(413, "FILE_TOO_LARGE", [{ maxBytes }]);

  const tempPath = join(tmpdir(), `${randomUUID()}.${detected.ext}`);
  try {
    await writeFile(tempPath, buffer, { mode: 0o600 });

    const isPdf = mime === "application/pdf";
    const publicId = isPdf ? `erp/${folder}/${randomUUID()}.pdf` : undefined;

    const result = await cloudinary.uploader.upload(tempPath, {
      folder: `erp/${folder}`,
      resource_type: isPdf ? "raw" : "image",
      type: folder === "attachments" ? "authenticated" : "upload",
      use_filename: false,
      unique_filename: true,
      ...(publicId ? { public_id: publicId } : {}),
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      mime,
      size: buffer.byteLength,
      fileName: options.fileName ?? `${randomUUID()}.${detected.ext}`,
    };
  } finally {
    await rm(tempPath, { force: true });
  }
}

export async function storeFile(file: File, folder: UploadFolder): Promise<StoredFile> {
  if (file.size > 10 * MB) throw new ApiError(413, "FILE_TOO_LARGE", [{ maxBytes: 10 * MB }]);
  const buffer = Buffer.from(await file.arrayBuffer());
  return storeBuffer(buffer, folder, { fileName: file.name || undefined });
}

export async function destroyAsset(publicId: string, folder?: UploadFolder): Promise<void> {
  configure();
  const resourceType =
    publicId.toLowerCase().endsWith(".pdf") || folder === "attachments" || folder === "datasheets"
      ? "raw"
      : "image";
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: folder === "attachments" ? "authenticated" : "upload",
      invalidate: true,
    });
  } catch (error) {
    // Deleting a missing asset must not fail the request; log for follow-up.
    console.error("[cloudinary] delete failed", publicId, error);
  }
}

/** Short-lived signed URL for authenticated email attachments. */
export function attachmentDownloadUrl(publicId: string, ttlSeconds = 300): string {
  configure();
  const resourceType = publicId.toLowerCase().endsWith(".pdf") ? "raw" : "image";
  return cloudinary.utils.private_download_url(publicId, "", {
    resource_type: resourceType,
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
    attachment: true,
  });
}

export async function uploadLogoFromUrl(url: string): Promise<StoredFile | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return await storeBuffer(buffer, "logos");
  } catch (error) {
    console.error("[cloudinary] logo ingest failed", error);
    return null;
  }
}

export { MB };
