import { db } from './index.ts';
import { users } from './schema.ts';
import { eq } from 'drizzle-orm';

const PROFESSOR_EMAILS = new Set(['eduardoenriquesanameduran@gmail.com']);

export async function getOrCreateUser(uid: string, email: string) {
  const cleanEmail = email.trim().toLowerCase();
  const isProfEmail = PROFESSOR_EMAILS.has(cleanEmail);
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const resolvedRole = isProfEmail
      ? 'profesor'
      : existing[0]?.rol || 'estudiante';

    const result = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        rol: resolvedRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          ...(isProfEmail ? { rol: 'profesor' } : {}),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('No se pudo sincronizar el usuario.', { cause: error });
  }
}
