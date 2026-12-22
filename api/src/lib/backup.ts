// Media backup (owner, 22 Dec 2026): a second copy of every uploaded file in the private warkah-backups bucket.
//
//   warkah-backups/<app>/current/<key>   a copy of each file in MEDIA, refreshed when the file changes
//   warkah-backups/<app>/deleted/<key>   a file the app has since deleted (expired uploads, archived drafts, deleted cards and accounts);
//                                        the bucket's lifecycle rule "<app>-deleted-7d" erases it 7 days after it moves here
//
// The privacy notice promises deletion after the access window, so a deleted file must not live on in the backup: it is kept
// only 7 days, for recovery from a mistake, then erased by Cloudflare. The same module runs in Warkah Kenang (under kenang/). Database exports are a separate weekly job (warkah-engine
// .github/workflows/backup-d1.yml). Each run does at most `budget` copies or moves, so a busy wedding day never runs past the
// Worker's limits; the next run carries on where this one stopped.

const SOURCE_ETAG = "source-etag";

export interface BackupResult { copied: number; moved: number; pending: number }

/** Every key in a bucket under `prefix`, with its etag (or the source file's etag recorded on a backup copy). */
async function listAll(bucket: R2Bucket, prefix = ""): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000, include: ["customMetadata"] });
    for (const o of page.objects) out.set(o.key.slice(prefix.length), o.customMetadata?.[SOURCE_ETAG] ?? o.etag);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}

export async function backupMedia(media: R2Bucket, backup: R2Bucket | undefined, app: string, budget = 200): Promise<BackupResult> {
  if (!backup) return { copied: 0, moved: 0, pending: 0 };
  const current = `${app}/current/`, deleted = `${app}/deleted/`;
  const [source, copies] = await Promise.all([listAll(media), listAll(backup, current)]);
  const toCopy = [...source].filter(([key, etag]) => copies.get(key) !== etag).map(([key]) => key);
  const toMove = [...copies.keys()].filter((key) => !source.has(key));
  let copied = 0, moved = 0;
  for (const key of toCopy) {
    if (copied + moved >= budget) break;
    const obj = await media.get(key);
    if (!obj) continue;   // deleted between the listing and now: the next run moves its old copy, if any
    // a stream of stated length: R2 refuses a body whose size it cannot know in advance
    await backup.put(current + key, obj.body.pipeThrough(new FixedLengthStream(obj.size)), {
      httpMetadata: obj.httpMetadata,
      customMetadata: { ...obj.customMetadata, [SOURCE_ETAG]: obj.etag }
    });
    copied++;
  }
  for (const key of toMove) {
    if (copied + moved >= budget) break;
    const obj = await backup.get(current + key);
    if (obj) {
      await backup.put(deleted + key, obj.body.pipeThrough(new FixedLengthStream(obj.size)), {
        httpMetadata: obj.httpMetadata,
        customMetadata: { ...obj.customMetadata, "deleted-at": new Date().toISOString() }
      });
    }
    await backup.delete(current + key);
    moved++;
  }
  const result = { copied, moved, pending: toCopy.length + toMove.length - copied - moved };
  console.log("backup", app, JSON.stringify(result));
  return result;
}
