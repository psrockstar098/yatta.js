import { createStorage } from "../types/storage";

declare module "../types/storage" {
  interface StorageRegister {
    disks: "local" | "s3";
  }
}

/*
 * Safe default: with no `authorize` callback and no
 * `publicReads: true`, the /storage mount serves nothing publicly —
 * the explorer UI and direct GET /storage/files/<key> reads answer
 * 403, while signed URLs (storage.sign(key) / disk.signedUrl(key))
 * keep working because the signature is the credential.
 *
 * To open it up, pick one:
 *   publicReads: true   acknowledge that file reads are public
 *                       (the explorer stays closed), or
 *   authorize: (ctx) => ...   decide per action/key (also unlocks
 *                       the explorer, list, upload, delete, sign).
 */
export const storage = createStorage({
  default: "local",
  disks: {
    local: {
      driver: "local",
      baseDir: "./storage/uploads",
      publicUrl: "/storage/files",
    },
    s3: {
      driver: "s3",
      bucket: process.env.S3_BUCKET || "my-bucket",
      endpoint: process.env.S3_ENDPOINT,
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  },
});
