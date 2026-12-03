import { type Db, auditLog } from '@bm/db';
import { newId } from '../lib/ids';

export const insertAudit = (
  db: Db,
  a: {
    entity: string;
    entityId: string;
    action: string;
    before?: unknown;
    after?: unknown;
    actor: string;
    at: string;
  },
) =>
  db.insert(auditLog).values({
    id: newId('au'),
    entity: a.entity,
    entityId: a.entityId,
    action: a.action,
    beforeJson: a.before === undefined ? null : JSON.stringify(a.before),
    afterJson: a.after === undefined ? null : JSON.stringify(a.after),
    actor: a.actor,
    at: a.at,
  });
