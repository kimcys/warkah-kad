// The card builder on Cloudflare Containers. The container image is the engine's Dockerfile (private, built at deploy time); inside it the pull build
// server asks this Worker for jobs (POST /api/build/claim), builds the preview or real card and uploads the files back (see warkah-engine/container).
//
// The container sleeps when idle and costs nothing then. It is woken (and kept awake for `sleepAfter`) by a request to it: the Worker sends one when a
// job is queued, and the cron below sends one every minute while any job is waiting or being built.
import { Container, getContainer } from "@cloudflare/containers";

export class Builder extends Container<Cloudflare.Env> {
  defaultPort = 8080;
  sleepAfter = "3m";

  constructor(ctx: DurableObjectState<{}>, env: Cloudflare.Env) {
    super(ctx, env);
    this.envVars = { KAD_URL: env.PUBLIC_ORIGIN, BUILD_SECRET: env.BUILD_SECRET ?? "" };
  }
}

/** Starts the builder if it is asleep and keeps it awake a while longer. A no-op where there is no builder (local development, tests). */
export async function wakeBuilder(env: Cloudflare.Env): Promise<void> {
  if (!env.BUILDER) return;
  const res = await getContainer(env.BUILDER, "main").fetch(new Request("http://builder/health"));
  await res.arrayBuffer();
}

/** True while any build is waiting or running (the cron keeps the builder awake exactly then). */
export async function buildsPending(db: D1Database): Promise<boolean> {
  return !!(await db.prepare("SELECT 1 AS x FROM card_jobs WHERE state IN ('queued', 'building') LIMIT 1").first());
}
