import { getSession } from '@/lib/auth';
import db from '@/lib/db';
import { redirect } from 'next/navigation';
import AdminDashboardClient from './AdminDashboardClient';
import { AddEventButton } from '@/components/admin/AddEventButton';

export default async function AdminPage() {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    redirect('/login');
  }

  let services, users, registrations, monthlySnapshots;
  try {
    const [resServices, resUsers, resRegs, resSnapshots] = await Promise.all([
      db.query('SELECT * FROM services ORDER BY date ASC, start_time ASC'),
      db.query('SELECT id, full_name, email, role, avatar_url FROM users'),
      db.query('SELECT * FROM registrations'),
      db.query(`
        SELECT ss.month_key, ss.snapshot_data, ss.frozen_at,
               COALESCE(u.full_name, 'Admin') AS frozen_by_name
        FROM schedule_snapshots ss
        LEFT JOIN users u ON ss.frozen_by = u.id
        ORDER BY ss.month_key ASC
      `)
    ]);
    
    services = resServices.rows;
    users = resUsers.rows;
    registrations = resRegs.rows;
    monthlySnapshots = resSnapshots.rows;
  } catch (err: any) {
    return (
      <div className="p-8 text-red-500 font-bold text-2xl">
        FATAL ADMIN ERROR: {err.message}
      </div>
    );
  }

  // Stats
  const stats = {
    services: services.length,
    members: users.length,
    registrations: registrations.length,
  };

  // Build grid data for services
  const gridData = services.map((s: any) => {
    const serviceRegs = registrations.filter((r: any) => r.service_id === s.id);
    const mapRegistration = (r: any) => {
      const user = r.user_id ? users.find((u: any) => u.id === r.user_id) : null;
      if (user) return { ...user, registration_id: r.id, role_detail: r.role_detail, is_guest: false };
      if (r.guest_name) {
        return {
          id: `guest_${r.id}`,
          registration_id: r.id,
          full_name: r.guest_name,
          avatar_url: null,
          role_detail: r.role_detail,
          is_guest: true,
        };
      }
      return null;
    };
    return {
      ...s,
      sound: serviceRegs.filter((r: any) => r.team === 'SOUND').map(mapRegistration).filter(Boolean),
      singer: serviceRegs.filter((r: any) => r.team === 'SINGER').map(mapRegistration).filter(Boolean),
      musician: serviceRegs.filter((r: any) => r.team === 'MUSICIAN').map(mapRegistration).filter(Boolean),
    };
  });

  return (
    <div className="min-h-screen flex flex-col bg-brand-cream">
      <main className="flex-1 container mx-auto px-4 py-8 pb-32">
        <div className="mb-8 border-b-8 border-brand-black pb-4">
          <h1 className="editorial-heading text-4xl text-brand-blue mb-2">ADMIN DASHBOARD</h1>
          <p className="font-bold uppercase tracking-widest text-brand-black/60">Manage Services & Teams</p>
        </div>

        {/* STATS */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-12">
          <div className="bg-brand-white border-2 sm:border-4 border-brand-black p-2 sm:p-4 text-center shadow-[2px_2px_0_0_#0038FF] sm:shadow-[4px_4px_0_0_#0038FF]">
            <h3 className="font-bold text-[10px] sm:text-sm uppercase tracking-widest mb-1 sm:mb-2 opacity-70 truncate">Services</h3>
            <p className="editorial-heading text-2xl sm:text-4xl">{stats.services}</p>
          </div>
          <div className="bg-brand-white border-2 sm:border-4 border-brand-black p-2 sm:p-4 text-center shadow-[2px_2px_0_0_#FF2E93] sm:shadow-[4px_4px_0_0_#FF2E93]">
            <h3 className="font-bold text-[10px] sm:text-sm uppercase tracking-widest mb-1 sm:mb-2 opacity-70 truncate">Members</h3>
            <p className="editorial-heading text-2xl sm:text-4xl">{stats.members}</p>
          </div>
          <div className="bg-brand-white border-2 sm:border-4 border-brand-black p-2 sm:p-4 text-center shadow-[2px_2px_0_0_#111111] sm:shadow-[4px_4px_0_0_#111111]">
            <h3 className="font-bold text-[10px] sm:text-sm uppercase tracking-widest mb-1 sm:mb-2 opacity-70 truncate">Assignments</h3>
            <p className="editorial-heading text-2xl sm:text-4xl">{stats.registrations}</p>
          </div>
        </div>

        {/* OVERVIEW GRID */}
        <div className="flex justify-between items-center mb-4">
          <h2 className="editorial-heading text-2xl">SCHEDULE OVERVIEW</h2>
          <AddEventButton />
        </div>
        <AdminDashboardClient gridData={gridData} allUsers={users} monthlySnapshots={monthlySnapshots} />
      </main>
    </div>
  );
}

