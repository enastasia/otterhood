import type { StorageService } from "./storage";

export class VercelBlobStorage implements StorageService {
  constructor(private readonly token: string) {}

  async put(key: string, file: File): Promise<{ url: string }> {
    const res = await fetch(
      `https://blob.vercel-storage.com/${encodeURI(key)}`,
      {
        method: "PUT",
        headers: {
          authorization: `Bearer ${this.token}`,
          "x-api-version": "7",
          "x-content-type": file.type,
          "x-add-random-suffix": "0",
        },
        body: file,
      },
    );
    if (!res.ok) throw new Error(`Vercel Blob: ${res.status}`);
    const json = (await res.json()) as { url: string };
    return { url: json.url };
  }
}
