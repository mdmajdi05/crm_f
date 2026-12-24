import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  writeFile: vi.fn(async () => undefined),
  rm: vi.fn(async () => undefined),
  upload: vi.fn(async () => {
    throw new Error("cloudinary unavailable");
  }),
  fileType: vi.fn(async () => ({ mime: "image/png", ext: "png" })),
}));

vi.mock("node:fs/promises", () => ({ writeFile: h.writeFile, rm: h.rm }));
vi.mock("cloudinary", () => ({
  v2: {
    config: vi.fn(),
    uploader: { upload: h.upload },
    utils: { private_download_url: vi.fn() },
  },
}));
vi.mock("file-type", () => ({ fileTypeFromBuffer: h.fileType }));
vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    CLOUDINARY_CLOUD_NAME: "test",
    CLOUDINARY_API_KEY: "test",
    CLOUDINARY_API_SECRET: "test",
  }),
}));

describe("upload temp-file handling", () => {
  it("removes the temporary file when the Cloudinary upload fails", async () => {
    const { storeBuffer } = await import("@/lib/cloudinary");
    h.upload.mockImplementationOnce(async () => {
      throw new Error("cloudinary unavailable");
    });

    await expect(storeBuffer(Buffer.from("fake png"), "products")).rejects.toThrow(
      "cloudinary unavailable",
    );

    expect(h.writeFile).toHaveBeenCalledTimes(1);
    expect(h.rm).toHaveBeenCalledTimes(1);
    expect(h.rm).toHaveBeenCalledWith(expect.stringMatching(/\.png$/), { force: true });
  });

  it("rejects a disallowed type before writing a temp file", async () => {
    const { storeBuffer } = await import("@/lib/cloudinary");
    h.fileType.mockResolvedValueOnce({ mime: "image/svg+xml", ext: "svg" });

    await expect(storeBuffer(Buffer.from("<svg/>"), "logos")).rejects.toMatchObject({
      status: 415,
      code: "UNSUPPORTED_TYPE",
    });

    expect(h.writeFile).not.toHaveBeenCalled();
    expect(h.rm).not.toHaveBeenCalled();
  });

  it("enforces the smaller avatar limit", async () => {
    const { storeBuffer } = await import("@/lib/cloudinary");
    const tooLarge = Buffer.alloc(3 * 1024 * 1024);

    await expect(storeBuffer(tooLarge, "avatars")).rejects.toMatchObject({
      status: 413,
      code: "FILE_TOO_LARGE",
    });
  });
});
