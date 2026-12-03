import { app } from './app';
import { handleEmail } from './email/handler';
import type { Env } from './env';
import { runScheduled } from './jobs';

export default {
  fetch: app.fetch,
  // Awaited (not waitUntil) so a failed insert rejects the message and the sender retries
  email: (message, env) => handleEmail(message, env),
  scheduled: (_event, env, ctx) => {
    ctx.waitUntil(runScheduled(env));
  },
} satisfies ExportedHandler<Env>;
