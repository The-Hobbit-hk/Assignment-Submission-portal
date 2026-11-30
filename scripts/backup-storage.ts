/**
 * Incremental storage backup.
 *
 * Keeps a persistent local mirror under backups/storage/live/<bucket>/…
 * Supabase buckets are still listed. Cloudflare R2 is listed too:
 * the public bucket lands in live/uploads, and the private bucket in
 * live/event-registrations. Each run only downloads objects that are
 * missing locally or whose size changed. Existing files are never deleted.
 *
 *   npm run backup:storage
 */
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";
import path from "node:path";
import { GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";
import { createR2Client } from "../src/lib/storage/r2-client";
import { readR2Config } from "../src/lib/storage/r2-config";

config({ path: ".env.local" });
config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    "Storage backup skipped: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local."
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function bucketName(envValue: string | undefined, fallback: string) {
  const v = (envValue ?? "").trim();
  // Reject empty / placeholder values left over from broken env files.
  if (!v || !/^[a-z0-9._-]+$/i.test(v)) return fallback;
  return v;
}

const BUCKETS = [
  bucketName(process.env.SUPABASE_UPLOAD_BUCKET, "uploads"),
  bucketName(process.env.SUPABASE_PRIVATE_BUCKET, "event-registrations"),
];

/** Persistent mirror — not timestamped, not pruned. */
const rootDir = path.join(process.cwd(), "backups", "storage", "live");
const logPath = path.join(process.cwd(), "backups", "storage", "sync-log.jsonl");

const PAGE = 100;

type RemoteObject = {
  path: string;
  size: number | null;
  updatedAt: string | null;
};

function timestamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(
    d.getMinutes()
  )}${p(d.getSeconds())}`;
}

async function listAllObjects(bucket: string, prefix = ""): Promise<RemoteObject[]> {
  const results: RemoteObject[] = [];
  let offset = 0;

  for (;;) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .list(prefix, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });

    if (error) {
      throw new Error(`Failed to list ${bucket}/${prefix}: ${error.message}`);
    }
    if (!data || data.length === 0) break;

    for (const entry of data) {
      const full = prefix ? `${prefix}/${entry.name}` : entry.name;
      // Supabase marks folders with a null id (no metadata).
      if (entry.id === null) {
        results.push(...(await listAllObjects(bucket, full)));
      } else {
        const meta = entry.metadata as { size?: number } | null;
        results.push({
          path: full,
          size: typeof meta?.size === "number" ? meta.size : null,
          updatedAt: entry.updated_at ?? null,
        });
      }
    }

    if (data.length < PAGE) break;
    offset += PAGE;
  }

  return results;
}

function safeDest(localFolder: string, objectKey: string): string | null {
  const parts = objectKey.split("/");
  if (
    !objectKey ||
    objectKey.includes("\\") ||
    parts.some((part) => part.length === 0 || part === "." || part === "..")
  ) {
    return null;
  }
  const root = path.resolve(rootDir, localFolder);
  const dest = path.resolve(root, ...parts);
  if (dest !== root && !dest.startsWith(`${root}${path.sep}`)) return null;
  return dest;
}

function needsDownload(dest: string, remote: RemoteObject): boolean {
  if (!existsSync(dest)) return true;
  try {
    const st = statSync(dest);
    if (!st.isFile()) return true;
    // Prefer size match when Supabase reports size; otherwise keep existing file.
    if (remote.size != null && st.size !== remote.size) return true;
    return false;
  } catch {
    return true;
  }
}

async function backupBucket(bucket: string) {
  console.log(`→ Bucket "${bucket}"…`);
  let objects: RemoteObject[];
  try {
    objects = await listAllObjects(bucket);
  } catch (err) {
    console.warn(`  ! Skipped: ${(err as Error).message}`);
    return { downloaded: 0, skipped: 0, failed: 0, total: 0 };
  }

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  for (const object of objects) {
    const dest = path.join(rootDir, bucket, object.path);
    if (!needsDownload(dest, object)) {
      skipped += 1;
      continue;
    }

    const { data, error } = await supabase.storage.from(bucket).download(object.path);
    if (error || !data) {
      console.warn(`  ! Failed to download ${object.path}: ${error?.message ?? "no data"}`);
      failed += 1;
      continue;
    }

    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, Buffer.from(await data.arrayBuffer()));
    downloaded += 1;
  }

  console.log(
    `  ✓ remote=${objects.length} downloaded=${downloaded} skipped(already local)=${skipped} failed=${failed}`
  );
  return { downloaded, skipped, failed, total: objects.length };
}

async function listR2Objects(bucket: string): Promise<RemoteObject[]> {
  const config = readR2Config();
  if (!config) throw new Error("R2 is not configured.");
  const client = createR2Client(config);
  const results: RemoteObject[] = [];
  let token: string | undefined;

  do {
    const page = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: token,
        MaxKeys: 1000,
      })
    );
    for (const item of page.Contents ?? []) {
      if (!item.Key || item.Key.endsWith("/")) continue;
      results.push({
        path: item.Key,
        size: typeof item.Size === "number" ? item.Size : null,
        updatedAt: item.LastModified?.toISOString() ?? null,
      });
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);

  return results;
}

async function backupR2Bucket(bucket: string, localFolder: string) {
  console.log(`→ R2 "${bucket}" → live/${localFolder}…`);
  const config = readR2Config();
  if (!config) throw new Error("R2 is not configured.");
  const client = createR2Client(config);
  const objects = await listR2Objects(bucket);

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  for (const object of objects) {
    const dest = safeDest(localFolder, object.path);
    if (!dest) {
      console.warn(`  ! Skipped unsafe key ${object.path}`);
      failed += 1;
      continue;
    }
    if (!needsDownload(dest, object)) {
      skipped += 1;
      continue;
    }

    try {
      const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: object.path }));
      if (!response.Body) throw new Error("no data");
      const bytes = Buffer.from(await response.Body.transformToByteArray());
      mkdirSync(path.dirname(dest), { recursive: true });
      const partial = `${dest}.${randomUUID()}.partial`;
      writeFileSync(partial, bytes);
      renameSync(partial, dest);
      downloaded += 1;
    } catch (err) {
      console.warn(`  ! Failed to download ${object.path}: ${(err as Error).message}`);
      failed += 1;
    }
  }

  console.log(
    `  ✓ remote=${objects.length} downloaded=${downloaded} skipped(already local)=${skipped} failed=${failed}`
  );
  return { downloaded, skipped, failed, total: objects.length };
}

async function main() {
  mkdirSync(rootDir, { recursive: true });
  console.log(`\nIncremental storage mirror → ${path.relative(process.cwd(), rootDir)}\n`);
  console.log("(Existing local files are kept; only new/changed objects are downloaded.)\n");

  const started = timestamp();
  let downloaded = 0;
  let skipped = 0;
  let failed = 0;
  let total = 0;

  for (const bucket of BUCKETS) {
    const r = await backupBucket(bucket);
    downloaded += r.downloaded;
    skipped += r.skipped;
    failed += r.failed;
    total += r.total;
  }

  const r2 = readR2Config();
  if (!r2) {
    console.error("R2 backup skipped: set the R2 server variables in .env.local.");
    process.exit(1);
  }

  let r2Public = 0;
  try {
    const publicResult = await backupR2Bucket(r2.publicBucket, "uploads");
    downloaded += publicResult.downloaded;
    skipped += publicResult.skipped;
    failed += publicResult.failed;
    total += publicResult.total;
    r2Public = publicResult.total;
    if (publicResult.total === 0) {
      console.error("R2 public bucket listed 0 objects. Local files were not changed or deleted.");
      failed += 1;
    }
  } catch (err) {
    console.error(`R2 public backup failed: ${(err as Error).message}`);
    console.error("Local files were not deleted.");
    failed += 1;
  }

  try {
    const privateResult = await backupR2Bucket(r2.privateBucket, "event-registrations");
    downloaded += privateResult.downloaded;
    skipped += privateResult.skipped;
    failed += privateResult.failed;
    total += privateResult.total;
  } catch (err) {
    console.error(`R2 private backup failed: ${(err as Error).message}`);
    console.error("Local files were not deleted.");
    failed += 1;
  }

  if (r2Public > 0) {
    mkdirSync(path.dirname(logPath), { recursive: true });
    appendFileSync(
      logPath,
      `${JSON.stringify({
        at: started,
        downloaded,
        skipped,
        failed,
        remoteObjects: total,
        buckets: [...BUCKETS, r2.publicBucket, r2.privateBucket],
        r2PublicObjects: r2Public,
      })}\n`
    );
  } else {
    console.error("Sync log was not given a zero R2 count.");
  }

  console.log(
    `\nDone. downloaded=${downloaded} skipped=${skipped} failed=${failed} (remote objects seen=${total})\n`
  );
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
