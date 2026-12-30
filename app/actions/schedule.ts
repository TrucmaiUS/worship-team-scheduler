'use server';

import db from '@/lib/db';
import { getSession } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

export async function joinService(serviceId: string, team: string, roleDetail = '') {
  return updateRegistration(serviceId, { type: 'join', team, roleDetail });
}

export async function changeRole(serviceId: string, team: string, roleDetail = '') {
  return updateRegistration(serviceId, { type: 'change', team, roleDetail });
}

export async function cancelRegistration(serviceId: string) {
  return updateRegistration(serviceId, { type: 'cancel' });
}

type RegistrationChange =
  | { type: 'join' | 'change'; team: string; roleDetail: string }
  | { type: 'cancel' };

async function updateRegistration(serviceId: string, change: RegistrationChange) {
  const session = await getSession();
  if (!session) return { error: 'Unauthorized' };

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Freeze locks the same services. Read the snapshot after acquiring the lock
    // so a vote waiting behind Freeze sees the newly committed month.
    const { rows: services } = await client.query(
      'SELECT LEFT(date, 7) AS month_key FROM services WHERE id = $1 FOR UPDATE',
      [serviceId]
    );
    if (!services.length) {
      await client.query('ROLLBACK');
      return { error: 'Event not found.' };
    }
    const { rows: frozen } = await client.query(
      'SELECT month_key FROM schedule_snapshots WHERE month_key = $1',
      [services[0].month_key]
    );
    if (frozen.length) {
      await client.query('ROLLBACK');
      revalidatePath('/schedule');
      return { error: 'This month’s schedule is frozen. Voting is closed.', frozen: true };
    }

    if (change.type === 'cancel') {
      await client.query(
        'DELETE FROM registrations WHERE service_id = $1 AND user_id = $2',
        [serviceId, session.id]
      );
    } else {
      const { team, roleDetail } = change;
      const existing = await client.query(
        'SELECT id FROM registrations WHERE service_id = $1 AND user_id = $2',
        [serviceId, session.id]
      );
      if (change.type === 'join' && existing.rows.length) {
        await client.query('ROLLBACK');
        return { error: 'You are already registered for this service!' };
      }
      if (change.type === 'change' && !existing.rows.length) {
        await client.query('ROLLBACK');
        return { error: 'Registration not found. Refresh the schedule and try again.' };
      }

      const conflict = await client.query(
        `SELECT COALESCE(u.full_name, r.guest_name) AS user_name
         FROM registrations r
         LEFT JOIN users u ON r.user_id = u.id
         WHERE r.service_id = $1 AND r.team = $2 AND r.user_id IS DISTINCT FROM $3
           AND ($2 = 'SOUND' OR LOWER(COALESCE(r.role_detail, '')) = LOWER($4))`,
        [serviceId, team, session.id, roleDetail]
      );
      if (conflict.rows.length) {
        await client.query('ROLLBACK');
        const roleName = roleDetail || (team === 'SOUND' ? 'Sound Team' : team);
        return { error: `${roleName} is already taken by ${conflict.rows[0].user_name}!` };
      }

      if (change.type === 'join') {
        await client.query(
          'INSERT INTO registrations (id, service_id, user_id, team, role_detail) VALUES ($1, $2, $3, $4, $5)',
          [`r_${Date.now()}`, serviceId, session.id, team, roleDetail]
        );
      } else {
        await client.query(
          'UPDATE registrations SET team = $1, role_detail = $2 WHERE service_id = $3 AND user_id = $4',
          [team, roleDetail, serviceId, session.id]
        );
      }
    }

    await client.query('COMMIT');
  } catch {
    await client.query('ROLLBACK');
    return { error: 'Could not save your registration. Please try again.' };
  } finally {
    client.release();
  }

  revalidatePath('/schedule');
  return { success: true };
}
