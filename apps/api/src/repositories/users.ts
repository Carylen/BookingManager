import { type Db, rolePermissions, roles, users } from '@bm/db';
import { type MeDto, PERMISSIONS, type Permission } from '@bm/shared';
import { and, asc, eq } from 'drizzle-orm';

export const insertUserIfMissing = (
  db: Db,
  row: { id: string; email: string; name: string; roleId: string },
) => db.insert(users).values(row).onConflictDoNothing({ target: users.email });

export async function findUserWithPermissions(db: Db, email: string): Promise<MeDto | null> {
  const row = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      roleId: users.roleId,
      roleName: roles.name,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.email, email))
    .get();
  if (!row) return null;
  const perms = await db.select().from(rolePermissions).where(eq(rolePermissions.roleId, row.roleId)).all();
  const set = new Set(perms.map((p) => p.permission));
  return { ...row, permissions: PERMISSIONS.filter((p) => set.has(p)) };
}

export const listRoles = (db: Db) => db.select().from(roles).orderBy(asc(roles.sort)).all();

export const getRole = (db: Db, id: string) => db.select().from(roles).where(eq(roles.id, id)).get();

export const listRolePermissions = (db: Db) => db.select().from(rolePermissions).all();

export const listUsers = (db: Db) =>
  db
    .select({ email: users.email, name: users.name, roleName: roles.name })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .all();

export const grantPermission = (db: Db, roleId: string, permission: Permission) =>
  db.insert(rolePermissions).values({ roleId, permission }).onConflictDoNothing();

export const revokePermission = (db: Db, roleId: string, permission: Permission) =>
  db
    .delete(rolePermissions)
    .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permission, permission)));
