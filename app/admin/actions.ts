'use server';

import { isEventColor } from '@/lib/eventColors';
import db from '@/lib/db';
import { getSession } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

const VALID_TEAMS = new Set(['SOUND', 'SINGER', 'MUSICIAN']);

function revalidateSchedules() {
  revalidatePath('/admin');
  revalidatePath('/schedule');
  revalidatePath('/');
}

async function findRoleConflict(serviceId: string, team: string, roleDetail: string | null, excludedUserId?: string) {
  const params: Array<string> = [serviceId, team];
  let roleFilter = '';
  let excludedUserFilter = '';

  if (team !== 'SOUND') {
    params.push(roleDetail || '');
    roleFilter = `AND LOWER(COALESCE(r.role_detail, '')) = LOWER($${params.length})`;
  }
  if (excludedUserId) {
    params.push(excludedUserId);
    excludedUserFilter = `AND r.user_id IS DISTINCT FROM $${params.length}`;
  }

  return db.query(
    `SELECT r.id, COALESCE(u.full_name, r.guest_name) AS member_name
     FROM registrations r
     LEFT JOIN users u ON r.user_id = u.id
     WHERE r.service_id = $1 AND r.team = $2
       ${roleFilter}
       ${excludedUserFilter}
     LIMIT 1`,
    params
  );
}

export async function adminAssignMember(serviceId: string, userId: string, team: string, roleDetail: string | null = null) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

  try {
    const check = await db.query('SELECT * FROM registrations WHERE service_id = $1 AND user_id = $2', [serviceId, userId]);
    if (check.rows.length > 0) {
      return { error: 'This member is already assigned to this service!' };
    }

    if (!VALID_TEAMS.has(team)) return { error: 'Invalid team' };
    const roleCheck = await findRoleConflict(serviceId, team, roleDetail, userId);

    if (roleCheck.rows.length > 0) {
      const existingUser = roleCheck.rows[0].member_name;
      const roleName = roleDetail || (team === 'SOUND' ? 'Sound Team' : team);
      return { error: `${roleName} is already assigned to ${existingUser}!` };
    }

    const id = `r_${Date.now()}`;
    await db.query(
      'INSERT INTO registrations (id, service_id, user_id, team, role_detail) VALUES ($1, $2, $3, $4, $5)',
      [id, serviceId, userId, team, roleDetail]
    );
    revalidateSchedules();
    return { success: true };
  } catch (err) {
    return { error: 'Failed to assign member' };
  }
}

export async function adminAssignGuestMember(serviceId: string, guestName: string, team: string, roleDetail: string | null = null) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

  const cleanName = guestName.trim().replace(/\s+/g, ' ');
  if (!cleanName) return { error: 'Please enter a guest name' };
  if (cleanName.length > 100) return { error: 'Guest name is too long' };
  if (!VALID_TEAMS.has(team)) return { error: 'Invalid team' };
  if (team !== 'SOUND' && !roleDetail) return { error: 'Please select a specific role' };

  try {
    const duplicateGuest = await db.query(
      `SELECT id FROM registrations
       WHERE service_id = $1 AND user_id IS NULL AND LOWER(guest_name) = LOWER($2)`,
      [serviceId, cleanName]
    );
    if (duplicateGuest.rows.length > 0) {
      return { error: 'This guest is already assigned to this event!' };
    }

    const roleCheck = await findRoleConflict(serviceId, team, roleDetail);
    if (roleCheck.rows.length > 0) {
      const roleName = roleDetail || (team === 'SOUND' ? 'Sound Team' : team);
      return { error: `${roleName} is already assigned to ${roleCheck.rows[0].member_name}!` };
    }

    const id = `r_guest_${Date.now()}`;
    await db.query(
      `INSERT INTO registrations (id, service_id, user_id, guest_name, team, role_detail)
       VALUES ($1, $2, NULL, $3, $4, $5)`,
      [id, serviceId, cleanName, team, roleDetail]
    );
    revalidateSchedules();
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Failed to assign guest' };
  }
}

export async function adminRemoveAssignment(registrationId: string) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

  try {
    await db.query('DELETE FROM registrations WHERE id = $1', [registrationId]);
    revalidateSchedules();
    return { success: true };
  } catch (err) {
    return { error: 'Failed to remove' };
  }
}

export async function adminUpdateService(
  serviceId: string,
  data: { title: string; date: string; startTime: string; endTime: string; notes?: string; color?: string }
) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

  const color = data.color ?? '';
  if (color !== '' && !isEventColor(color)) return { error: 'Invalid event color' };

  const title = data.title.trim();
  const notes = (data.notes || '').trim();
  if (!serviceId || !title || !data.date || !data.startTime || !data.endTime) {
    return { error: 'Please fill in all required fields' };
  }
  if (title.length > 150 || notes.length > 300) {
    return { error: 'Title or note is too long' };
  }

  try {
    const result = await db.query(
      `UPDATE services
       SET title = $2, date = $3, start_time = $4, end_time = $5, notes = $6, color = CASE WHEN $7 THEN $8 ELSE color END
       WHERE id = $1`,
      [serviceId, title, data.date, data.startTime, data.endTime, notes || null, data.color !== undefined, color || null]
    );
    if (result.rowCount === 0) return { error: 'Event not found' };
    revalidateSchedules();
    revalidatePath('/profile');
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Failed to update event' };
  }
}

export async function adminFreezeMonthSnapshot(monthKey: string) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
    return { error: 'Invalid month' };
  }

  const client = await db.connect();
  try {
    // Wait for in-flight votes before reading registrations in a fresh statement.
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT month_key FROM schedule_snapshots WHERE month_key = $1',
      [monthKey]
    );
    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');
      return { error: 'Vote results for this month have already been frozen.' };
    }

    const { rows: services } = await client.query(
      `SELECT id, title, date, start_time, end_time, notes, color
       FROM services
       WHERE date LIKE $1
       ORDER BY date ASC, start_time ASC
       FOR UPDATE`,
      [`${monthKey}-%`]
    );
    if (services.length === 0) {
      await client.query('ROLLBACK');
      return { error: 'There are no events to freeze for this month.' };
    }

    const serviceIds = services.map((service: any) => service.id);
    const { rows: registrations } = await client.query(
      `SELECT r.id, r.service_id, r.team, r.role_detail, r.user_id,
              COALESCE(u.full_name, r.guest_name) AS full_name,
              (r.user_id IS NULL) AS is_guest
       FROM registrations r
       LEFT JOIN users u ON r.user_id = u.id
       WHERE r.service_id = ANY($1::text[])
       ORDER BY r.created_at ASC`,
      [serviceIds]
    );

    const snapshotServices = services.map((service: any) => {
      const serviceRegistrations = registrations.filter((registration: any) => registration.service_id === service.id);
      const mapAssignment = (registration: any) => ({
        id: registration.user_id || `guest_${registration.id}`,
        registration_id: registration.id,
        full_name: registration.full_name,
        role_detail: registration.role_detail,
        is_guest: registration.is_guest,
      });

      return {
        ...service,
        sound: serviceRegistrations.filter((registration: any) => registration.team === 'SOUND').map(mapAssignment),
        singer: serviceRegistrations.filter((registration: any) => registration.team === 'SINGER').map(mapAssignment),
        musician: serviceRegistrations.filter((registration: any) => registration.team === 'MUSICIAN').map(mapAssignment),
      };
    });

    await client.query(
      `INSERT INTO schedule_snapshots (month_key, snapshot_data, frozen_by)
       VALUES ($1, $2::jsonb, $3)`,
      [monthKey, JSON.stringify({ version: 1, services: snapshotServices }), session.id]
    );
    await client.query('COMMIT');
    revalidateSchedules();
    return { success: true };
  } catch (err: any) {
    await client.query('ROLLBACK');
    return { error: err.message || 'Failed to freeze vote results' };
  } finally {
    client.release();
  }
}

export async function adminUndoFreezeMonthSnapshot(monthKey: string) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
    return { error: 'Invalid month' };
  }

  try {
    const result = await db.query(
      'DELETE FROM schedule_snapshots WHERE month_key = $1',
      [monthKey]
    );
    if (result.rowCount === 0) {
      return { error: 'There is no frozen snapshot for this month.' };
    }

    revalidateSchedules();
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Failed to undo freeze' };
  }
}

export async function adminRenameMember(userId: string, newName: string) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

  if (typeof userId !== 'string' || !userId) return { error: 'Member not found.' };
  const name = typeof newName === 'string' ? newName.trim() : '';
  if (name.length < 2) return { error: 'Name must be at least 2 characters.' };

  try {
    const result = await db.query(
      "UPDATE users SET full_name = $1 WHERE id = $2 AND role <> 'ADMIN'",
      [name, userId]
    );
    if (result.rowCount === 0) return { error: 'Member not found. Refresh the list and try again.' };
  } catch {
    return { error: 'Could not update the name. Please try again.' };
  }

  revalidatePath('/', 'layout');
  return { success: true };
}

export async function adminDeleteUser(userId: string) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

  try {
    // Delete their registrations first (just in case no cascade)
    await db.query('DELETE FROM registrations WHERE user_id = $1', [userId]);
    // Then delete user
    await db.query('DELETE FROM users WHERE id = $1', [userId]);
    
    revalidateSchedules();
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Failed to delete user' };
  }
}

export async function adminDeleteService(serviceId: string) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

  try {
    await db.query('DELETE FROM registrations WHERE service_id = $1', [serviceId]);
    await db.query('DELETE FROM services WHERE id = $1', [serviceId]);
    
    revalidateSchedules();
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Failed to delete service' };
  }
}

