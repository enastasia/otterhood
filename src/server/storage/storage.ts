import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../env";
import { DomainError } from "../errors";
import { VercelBlobStorage } from "./vercel-blob";

export interface StorageService {
  put(key: string, file: File): Promise<{ url: string }>;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const SIGNATURES = {
  jpg: { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  png: { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
} as const;

export type ImageExt = keyof typeof SIGNATURES;

function invalid(messageUk: string): DomainError {
  return new DomainError("VALIDATION", messageUk, { messageUk });
}

export async function validateImage(file: File): Promise<ImageExt> {
  if (!(file instanceof File) || file.size === 0) {
    throw invalid("Оберіть фото");
  }
  const ext = (Object.keys(SIGNATURES) as ImageExt[]).find(
    (k) => SIGNATURES[k].type === file.type,
  );
  if (!ext) throw invalid("Підходять лише фото JPEG або PNG");
  if (file.size > MAX_IMAGE_BYTES) throw invalid("Фото має бути до 5 МБ");
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!SIGNATURES[ext].bytes.every((b, i) => head[i] === b)) {
    throw invalid("Файл пошкоджений або це не фото");
  }
  return ext;
}

export function imageKey(folder: string, ext: ImageExt): string {
  return `${folder}/${randomUUID()}.${ext}`;
}

export const LOCAL_UPLOADS_DIR = path.join(process.cwd(), ".uploads");

export class LocalDiskStorage implements StorageService {
  async put(key: string, file: File): Promise<{ url: string }> {
    const target = path.join(LOCAL_UPLOADS_DIR, ...key.split("/"));
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, new Uint8Array(await file.arrayBuffer()));
    return { url: `/uploads/${key}` };
  }
}

export const storage: StorageService = env.BLOB_READ_WRITE_TOKEN
  ? new VercelBlobStorage(env.BLOB_READ_WRITE_TOKEN)
  : new LocalDiskStorage();
