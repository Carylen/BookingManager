// Email Worker entry: save raw first, then (later) verify → classify → parse → upsert → outbox.
import { createDb } from '@bm/db';
import type { Env } from '../env';
import { createClock } from '../lib/clock';
import { newId } from '../lib/ids';
import { insertInboundEmail } from '../repositories/inbound-emails';

const MAX_BODY = 512 * 1024;

export async function handleEmail(message: ForwardableEmailMessage, env: Env) {
  const db = createDb(env.DB);
  const clock = createClock(env.DEMO_TODAY);
  const raw = await new Response(message.raw).text();
  const messageId = message.headers.get('message-id') ?? `${message.from}:${clock.nowIso()}`;

  // Step 1: store before anything else; UNIQUE(message_id) makes retries idempotent
  await insertInboundEmail(db, {
    id: newId('ie'),
    messageId,
    from: message.from,
    subject: message.headers.get('subject') ?? '',
    receivedAt: clock.nowIso(),
    body: raw.slice(0, MAX_BODY),
    parseStatus: 'pending',
  });

  // TODO(parser, Fase 1): DKIM check, classify, extract via channel rules, upsert booking,
  // insert notifications outbox. Pending rows are picked up by cron once the parser exists.
}
