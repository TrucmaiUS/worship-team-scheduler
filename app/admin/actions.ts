'use server';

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
  data: { title: string; date: string; startTime: string; endTime: string; notes?: string }
) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return { error: 'Unauthorized' };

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
       SET title = $2, date = $3, start_time = $4, end_time = $5, notes = $6
       WHERE id = $1`,
      [serviceId, title, data.date, data.startTime, data.endTime, notes || null]
    );
    if (result.rowCount === 0) return { error: 'Event not found' };
    revalidateSchedules();
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Failed to update event' };
  }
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

