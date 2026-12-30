import { cache } from 'react';
import db from '@/lib/db';

// The JWT can still contain the name from before an admin renamed this member.
export const getDisplayName = cache(async (userId: string, fallback: string) => {
  try {
    const { rows } = await db.query('SELECT full_name FROM users WHERE id = $1', [userId]);
    return rows[0]?.full_name ?? fallback;
  } catch {
    return fallback;
  }
});
