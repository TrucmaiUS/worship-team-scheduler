'use client';

import { eventStyle } from '@/lib/eventColors';
import { EventColorPicker } from '@/components/admin/EventColorPicker';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ProfileNameForm } from '@/components/ui/ProfileNameForm';
import { Avatar } from '@/components/ui/Avatar';
import {
  adminAssignGuestMember,
  adminAssignMember,
  adminDeleteService,
  adminDeleteUser,
  adminRenameMember,
  adminFreezeMonthSnapshot,
  adminRemoveAssignment,
  adminUndoFreezeMonthSnapshot,
  adminUpdateService,
} from './actions';
import * as Dialog from '@radix-ui/react-dialog';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { sortMusicianAssignments, sortVocalAssignments } from '@/lib/rosterOrder';

const ROSTER_GROUPS = [
  {
    name: 'SINGER',
    headerBg: 'bg-brand-pink text-brand-white',
    slots: [
      { key: 'vocal_1', label: 'Vocal 1', team: 'SINGER', roleDetail: 'Vocal 1' },
      { key: 'vocal_2', label: 'Vocal 2', team: 'SINGER', roleDetail: 'Vocal 2' },
      { key: 'vocal_3', label: 'Vocal 3', team: 'SINGER', roleDetail: 'Vocal 3' },
      { key: 'vocal_4', label: 'Vocal 4', team: 'SINGER', roleDetail: 'Vocal 4' },
    ]
  },
  {
    name: 'MUSICIAN',
    headerBg: 'bg-brand-blue text-brand-white',
    slots: [
      { key: 'piano', label: 'Piano', team: 'MUSICIAN', roleDetail: 'Piano' },
      { key: 'acoustic', label: 'Acoustic Guitar', team: 'MUSICIAN', roleDetail: 'Acoustic Guitar' },
      { key: 'eguitar', label: 'E-Guitar', team: 'MUSICIAN', roleDetail: 'E-Guitar' },
      { key: 'bass', label: 'Bass', team: 'MUSICIAN', roleDetail: 'Bass' },
      { key: 'drum', label: 'Drum', team: 'MUSICIAN', roleDetail: 'Drum' },
    ]
  },
  {
    name: 'SOUND TEAM',
    headerBg: 'bg-brand-black text-brand-white',
    slots: [
      { key: 'sound', label: 'Sound Team', team: 'SOUND', roleDetail: null },
    ]
  }
];

export default function AdminDashboardClient({ gridData, allUsers, monthlySnapshots = [] }: any) {
  const router = useRouter();
  const assignableUsers = allUsers.filter((u: any) => u.role !== 'ADMIN');
  const [activeTab, setActiveTab] = useState<'SCHEDULE' | 'TABLE' | 'MEMBERS'>('SCHEDULE');
  const [modalState, setModalState] = useState<{ open: boolean, serviceId: string, team: string }>({
    open: false,
    serviceId: '',
    team: ''
  });
  const [removeModalState, setRemoveModalState] = useState<{ open: boolean, registrationId: string }>({
    open: false,
    registrationId: '',
  });
  const [deleteUserModal, setDeleteUserModal] = useState<{ open: boolean, userId: string, userName: string }>({
    open: false,
    userId: '',
    userName: ''
  });
  const [deleteEventModal, setDeleteEventModal] = useState<{ open: boolean, serviceId: string, eventTitle: string, eventDate: string }>({
    open: false,
    serviceId: '',
    eventTitle: '',
    eventDate: ''
  });
  const [roleDetails, setRoleDetails] = useState<Record<string, string>>({});
  const [guestName, setGuestName] = useState('');
  const [guestRoleDetail, setGuestRoleDetail] = useState('');
  const [editEvent, setEditEvent] = useState<any | null>(null);
  const [editEventError, setEditEventError] = useState('');
  const [freezeMonthModalOpen, setFreezeMonthModalOpen] = useState(false);
  const [undoFreezeModalOpen, setUndoFreezeModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Table View Manage Service Modal State
  const [manageServiceId, setManageServiceId] = useState<string | null>(null);
  const [slotAssigns, setSlotAssigns] = useState<Record<string, string>>({});

  // Determine current month in YYYY-MM based on the NEXT upcoming service
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000; // offset in milliseconds
  const localDate = new Date(now.getTime() - tzOffset);
  const todayStr = localDate.toISOString().slice(0, 10);
  
  const upcomingService = gridData.find((s: any) => s.date >= todayStr);
  const defaultMonthStr = upcomingService ? upcomingService.date.slice(0, 7) : todayStr.slice(0, 7);
  
  const [selectedMonth, setSelectedMonth] = useState(defaultMonthStr);

  const currentModalService = gridData.find((s: any) => s.id === modalState.serviceId);

  const getAssignedRoleInModal = (userId: string) => {
    if (!currentModalService) return null;
    const inSound = currentModalService.sound?.find((m: any) => m.id === userId);
    if (inSound) return inSound.role_detail ? `Sound (${inSound.role_detail})` : 'Sound';
    const inSinger = currentModalService.singer?.find((m: any) => m.id === userId);
    if (inSinger) return inSinger.role_detail || 'Singer';
    const inMusician = currentModalService.musician?.find((m: any) => m.id === userId);
    if (inMusician) return inMusician.role_detail || 'Musician';
    return null;
  };

  const takenSingerRoles = (currentModalService?.singer || [])
    .map((s: any) => (s.role_detail || '').toLowerCase())
    .filter(Boolean);

  const takenMusicianRoles = (currentModalService?.musician || [])
    .map((m: any) => (m.role_detail || '').toLowerCase())
    .filter(Boolean);

  const handleAssign = async (userId: string) => {
    const existingRole = getAssignedRoleInModal(userId);
    if (existingRole) {
      toast.error('This member is already assigned to this service!');
      return;
    }
    const detail = roleDetails[userId] || null;
    if (!detail && (modalState.team === 'SINGER' || modalState.team === 'MUSICIAN')) {
      toast.error('Please select a specific role before assigning.');
      return;
    }
    setLoading(true);
    const res = await adminAssignMember(modalState.serviceId, userId, modalState.team, detail);
    setLoading(false);
    
    if (res?.error) {
      toast.error(res.error);
    } else {
      toast.success('Assigned successfully!');
      setModalState({ open: false, serviceId: '', team: '' });
      setRoleDetails({});
    }
  };

  const handleSlotAssign = async (slot: any) => {
    const userId = slotAssigns[slot.key];
    if (!userId || !manageServiceId) return;
    setLoading(true);
    const res = await adminAssignMember(manageServiceId, userId, slot.team, slot.roleDetail);
    setLoading(false);
    if (res?.error) {
      toast.error(res.error);
    } else {
      toast.success(`Assigned ${slot.label} successfully!`);
      setSlotAssigns(prev => ({ ...prev, [slot.key]: '' }));
    }
  };

  const handleAssignGuest = async () => {
    const detail = guestRoleDetail || null;
    if (!guestName.trim()) {
      toast.error('Please enter a guest name.');
      return;
    }
    if (!detail && (modalState.team === 'SINGER' || modalState.team === 'MUSICIAN')) {
      toast.error('Please select a specific role before assigning.');
      return;
    }

    setLoading(true);
    const res = await adminAssignGuestMember(modalState.serviceId, guestName, modalState.team, detail);
    setLoading(false);
    if (res?.error) {
      toast.error(res.error);
    } else {
      toast.success(`${guestName.trim()} added successfully!`);
      setGuestName('');
      setGuestRoleDetail('');
      setModalState({ open: false, serviceId: '', team: '' });
    }
  };

  const handleRemove = (registrationId: string) => {
    setRemoveModalState({ open: true, registrationId });
  };

  const confirmRemove = async () => {
    try {
      const res = await adminRemoveAssignment(removeModalState.registrationId);
      if (res?.error) throw new Error(res.error);
      toast.success('Member removed!');
    } catch (e: any) {
      toast.error('Failed to remove member: ' + e.message);
    } finally {
      setRemoveModalState({ open: false, registrationId: '' });
    }
  };

  const openEditEvent = (service: any) => {
    setManageServiceId(null);
    setEditEvent({
      id: service.id,
      title: service.title || '',
      date: service.date || '',
      start_time: service.start_time || '',
      end_time: service.end_time || '',
      notes: service.notes || '',
      color: service.color,
    });
    setEditEventError('');
  };

  const handleEditEventSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editEvent) return;
    setLoading(true);
    setEditEventError('');
    const result = await adminUpdateService(editEvent.id, {
      title: editEvent.title,
      date: editEvent.date,
      startTime: editEvent.start_time,
      endTime: editEvent.end_time,
      notes: editEvent.notes,
      color: new FormData(event.currentTarget).get('color') as string,
    });
    setLoading(false);
    if (result?.error) {
      setEditEventError(result.error);
      return;
    }
    toast.success('Event updated successfully!');
    setEditEvent(null);
  };

  const confirmFreezeMonth = async () => {
    setLoading(true);
    const result = await adminFreezeMonthSnapshot(selectedMonth);
    setLoading(false);
    if (result?.error) {
      toast.error(result.error);
      return;
    }
    toast.success("Members' votes frozen. Continue editing FINAL below.");
    setFreezeMonthModalOpen(false);
  };

  const confirmUndoFreezeMonth = async () => {
    setLoading(true);
    const result = await adminUndoFreezeMonthSnapshot(selectedMonth);
    setLoading(false);
    if (result?.error) {
      toast.error(result.error);
      return;
    }
    toast.success("Members' votes are no longer frozen. You can freeze them again when ready.");
    setUndoFreezeModalOpen(false);
    router.refresh();
  };

  const confirmDeleteUser = async () => {
    try {
      const res = await adminDeleteUser(deleteUserModal.userId);
      if (res?.error) throw new Error(res.error);
      toast.success('User deleted successfully!');
    } catch (e: any) {
      toast.error('Failed to delete user: ' + e.message);
    } finally {
      setDeleteUserModal({ open: false, userId: '', userName: '' });
    }
  };

  const confirmDeleteEvent = async () => {
    try {
      setLoading(true);
      const res = await adminDeleteService(deleteEventModal.serviceId);
      if (res?.error) throw new Error(res.error);
      toast.success('Event deleted successfully!');
      if (manageServiceId === deleteEventModal.serviceId) {
        setManageServiceId(null);
      }
    } catch (e: any) {
      toast.error('Failed to delete event: ' + e.message);
    } finally {
      setLoading(false);
      setDeleteEventModal({ open: false, serviceId: '', eventTitle: '', eventDate: '' });
    }
  };

  const renderTeamCell = (service: any, teamName: string, members: any[]) => {
    return (
      <div className="flex-1 p-4 border-r-4 border-brand-black last:border-r-0 min-w-[200px]">
        <h4 className="font-bold border-b-2 border-brand-black pb-1 mb-2">{teamName}</h4>
        <div className="space-y-1 mb-4">
          {members.length === 0 ? (
            <div className="text-sm font-bold text-brand-red">⚠ --</div>
          ) : (
            members.map(u => (
              <div key={u.id} className="text-xs font-bold flex justify-between items-center group bg-brand-white border border-brand-black/30 px-2 py-1 rounded shadow-[1px_1px_0_0_#111111] mb-1.5">
                <span className="flex items-center gap-1.5 truncate">
                  <span className="text-brand-black">✓ {u.full_name}</span>
                  {u.is_guest && (
                    <span className="bg-brand-yellow/30 text-brand-black/70 px-1.5 rounded text-[9px] font-extrabold border border-brand-black/20">GUEST</span>
                  )}
                  {u.role_detail && (
                    <span className="bg-brand-black/5 text-brand-black/70 px-1.5 py-0.2 rounded text-[10px] font-extrabold border border-brand-black/15">
                      {u.role_detail}
                    </span>
                  )}
                </span>
                <button 
                  onClick={() => handleRemove(u.registration_id)}
                  className="w-4 h-4 rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white flex items-center justify-center transition-colors shrink-0 ml-1"
                  title="Remove"
                >
                  <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))
          )}
        </div>
        <Button 
          variant="outline" 
          size="sm" 
          className="text-xs h-7 w-full border-2 border-dashed"
          onClick={() => setModalState({ open: true, serviceId: service.id, team: teamName })}
        >
          + Add
        </Button>
      </div>
    );
  };

  // All available months in data
  const allAvailableMonths = Array.from(new Set(gridData.map((s: any) => s.date.slice(0, 7)))).sort() as string[];
  
  // Fallback to current month if selected is not in data
  const filteredGridData = gridData.filter((s: any) => s.date.startsWith(selectedMonth));
  const selectedSnapshot = monthlySnapshots.find((snapshot: any) => snapshot.month_key === selectedMonth);
  const selectedSnapshotData = selectedSnapshot
    ? (typeof selectedSnapshot.snapshot_data === 'string'
      ? JSON.parse(selectedSnapshot.snapshot_data)
      : selectedSnapshot.snapshot_data)
    : null;
  const frozenGridData = Array.isArray(selectedSnapshotData?.services) ? selectedSnapshotData.services : [];

  // Group filtered data by Week (1-5)
  const groupedByWeek = [1, 2, 3, 4, 5].map(weekNum => {
    return {
      weekNum,
      services: filteredGridData.filter((s: any) => {
        const d = new Date(s.date + 'T00:00:00');
        const w = Math.ceil(d.getDate() / 7);
        return w === weekNum;
      })
    };
  });

  const handlePrevMonth = () => {
    const [year, month] = selectedMonth.split('-').map(Number);
    let newYear = year;
    let newMonth = month - 1;
    if (newMonth < 1) {
      newMonth = 12;
      newYear--;
    }
    setSelectedMonth(`${newYear}-${newMonth.toString().padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    const [year, month] = selectedMonth.split('-').map(Number);
    let newYear = year;
    let newMonth = month + 1;
    if (newMonth > 12) {
      newMonth = 1;
      newYear++;
    }
    setSelectedMonth(`${newYear}-${newMonth.toString().padStart(2, '0')}`);
  };

  // Upcoming Special Events (Next 1 month, not 'Vietnamese Service')
  const specialEvents = gridData.filter((s: any) => {
    if (s.title.toLowerCase().includes('vietnamese service')) return false;
    if (s.title.toLowerCase().includes('combine')) return false;
    if (s.date < todayStr) return false;
    
    // Check if within 1 month
    const eventDate = new Date(s.date + 'T00:00:00');
    const oneMonthFromNow = new Date(localDate);
    oneMonthFromNow.setMonth(oneMonthFromNow.getMonth() + 1);
    
    return eventDate <= oneMonthFromNow;
  });

  const selectedManageService = gridData.find((s: any) => s.id === manageServiceId);
  const assignedUserIds = selectedManageService 
    ? [...selectedManageService.sound, ...selectedManageService.singer, ...selectedManageService.musician].map((u: any) => u.id)
    : [];
  const availableUsers = assignableUsers.filter((u: any) => !assignedUserIds.includes(u.id));

  // Determine extra members if any (members whose roleDetail doesn't match standard slots)
  const allKnownIds = new Set<string>();
  if (selectedManageService) {
    ROSTER_GROUPS.forEach(g => {
      g.slots.forEach(slot => {
        let a: any = null;
        if (slot.team === 'SOUND') a = selectedManageService.sound[0];
        else if (slot.team === 'SINGER') a = selectedManageService.singer.find((s: any) => s.role_detail?.toLowerCase() === slot.roleDetail?.toLowerCase());
        else if (slot.team === 'MUSICIAN') a = selectedManageService.musician.find((s: any) => s.role_detail?.toLowerCase() === slot.roleDetail?.toLowerCase());
        if (a) allKnownIds.add(a.id);
      });
    });
  }

  const extraMembers = selectedManageService
    ? [...selectedManageService.sound, ...selectedManageService.singer, ...selectedManageService.musician].filter((u: any) => !allKnownIds.has(u.id))
    : [];

  const renderTableMembers = (members: any[]) => members.length > 0 ? (
    <div className="space-y-1">
      {members.map((member: any, index: number) => (
        <div key={`${member.id || member.full_name}-${member.role_detail || ''}-${index}`} className="leading-snug">
          {member.full_name}{member.role_detail ? ` (${member.role_detail})` : ''}
          {member.is_guest && <span className="ml-1 text-[9px] font-black text-brand-black/45">GUEST</span>}
        </div>
      ))}
    </div>
  ) : <span className="opacity-40 italic">None</span>;

  const renderScheduleTable = (services: any[], editable: boolean) => (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[700px]">
        <thead>
          <tr className="border-b-2 border-brand-black">
            <th className="p-2 border-r-2 border-brand-black w-1/5">Event</th>
            <th className="p-2 border-r-2 border-brand-black w-1/6">Date</th>
            <th className="p-2 border-r-2 border-brand-black w-1/4">Singer</th>
            <th className="p-2 border-r-2 border-brand-black w-1/4">Musician</th>
            <th className={`p-2 w-1/6 ${editable ? 'border-r-2 border-brand-black' : ''}`}>Sound</th>
            {editable && <th className="p-2 w-20 text-center">Action</th>}
          </tr>
        </thead>
        <tbody>
          {services.length === 0 ? (
            <tr>
              <td colSpan={editable ? 6 : 5} className="p-6 text-center font-bold opacity-50">No events found</td>
            </tr>
          ) : (
            services.map((service: any) => {
              const dateObj = new Date(service.date + 'T00:00:00');
              const dateStr = `${dateObj.getDate()}/${dateObj.getMonth() + 1}/${dateObj.getFullYear()}`;
              const editableCellClass = editable ? 'cursor-pointer' : '';
              const openRoster = editable ? () => setManageServiceId(service.id) : undefined;

              return (
                <tr
                  key={service.id}
                  style={eventStyle(service.color)}
                  className={`border-b border-brand-black last:border-b-0 ${editable ? '[&:hover>td]:bg-brand-pink/10 [&>td]:transition-colors group' : 'bg-brand-cream/20'}`}
                >
                  <td className={`p-2 pl-3 border-r border-brand-black font-bold ${editableCellClass}`} onClick={openRoster} title={editable ? 'Click to edit' : undefined}>
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        <span className="block">{service.title || ''}</span>
                        {service.notes && <span className="block text-[11px] font-bold italic text-brand-red mt-0.5">{service.notes}</span>}
                      </span>
                      {editable && (
                        <span className="text-[10px] bg-brand-pink text-white font-extrabold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-[1px_1px_0_0_#111111]">
                          Edit
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={`p-2 border-r border-brand-black text-center whitespace-nowrap ${editableCellClass}`} onClick={openRoster} title={editable ? 'Click to edit' : undefined}>{dateStr}</td>
                  <td className={`p-2 border-r border-brand-black ${editableCellClass}`} onClick={openRoster} title={editable ? 'Click to edit' : undefined}>{renderTableMembers(sortVocalAssignments(service.singer || []))}</td>
                  <td className={`p-2 border-r border-brand-black ${editableCellClass}`} onClick={openRoster} title={editable ? 'Click to edit' : undefined}>{renderTableMembers(sortMusicianAssignments(service.musician || []))}</td>
                  <td className={`p-2 ${editable ? 'border-r border-brand-black' : ''} ${editableCellClass}`} onClick={openRoster} title={editable ? 'Click to edit' : undefined}>{renderTableMembers(service.sound || [])}</td>
                  {editable && (
                    <td className="p-2 text-center whitespace-nowrap">
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          openEditEvent(service);
                        }}
                        className="w-7 h-7 mr-1 inline-flex items-center justify-center rounded-full bg-brand-blue/10 hover:bg-brand-blue text-brand-blue hover:text-white transition-colors"
                        title="Edit Event"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 3.487l3.651 3.651M18.688 1.662a2.582 2.582 0 113.65 3.65L8.72 18.932 3 21l2.068-5.72L18.688 1.662z" />
                        </svg>
                      </button>
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          setDeleteEventModal({
                            open: true,
                            serviceId: service.id,
                            eventTitle: service.title,
                            eventDate: service.date,
                          });
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white transition-colors"
                        title="Delete Event"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      {/* HEADER: TABS (Left) & FILTERS (Right) */}
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-6 mb-8">
        
        {/* TABS */}
        <div className="grid grid-cols-2 md:grid-cols-4 w-full md:w-auto border-4 border-brand-black bg-brand-white shadow-[4px_4px_0_0_#111111] overflow-hidden">
          {[
            { id: 'SCHEDULE', label: 'SCHEDULE' },
            { id: 'TABLE', label: 'TABLE VIEW' },
            { id: 'MEMBERS', label: 'MEMBERS' },
            { id: 'STATISTICS', label: 'STATISTICS' }
          ].map((tab, i) => {
            let borderClasses = '';
            if (i === 0) borderClasses = 'border-r-4 border-b-4 md:border-b-0 border-brand-black';
            if (i === 1) borderClasses = 'border-b-4 md:border-b-0 md:border-r-4 border-brand-black';
            if (i === 2) borderClasses = 'border-r-4 border-brand-black';
            if (i === 3) borderClasses = '';

            return (
              <button 
                key={tab.id}
                onClick={() => {
                  if (tab.id === 'STATISTICS') {
                    router.push('/admin/statistics');
                  } else {
                    setActiveTab(tab.id as any);
                  }
                }}
                className={`px-2 sm:px-4 py-3 font-bold uppercase tracking-widest text-xs sm:text-sm transition-colors text-center
                  ${borderClasses} 
                  ${activeTab === tab.id ? 'bg-brand-pink text-brand-white' : 'hover:bg-brand-cream text-brand-black'}
                `}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

      </div>

      {activeTab === 'SCHEDULE' && (
        <div className="animate-in fade-in slide-in-from-bottom-2">
          
          {/* SPECIAL EVENTS SECTION */}
          {specialEvents.length > 0 && (
            <div className="mb-12">
              <h2 className="editorial-heading text-2xl mb-6 text-brand-pink border-b-4 border-brand-pink inline-block pr-4">★ UPCOMING SPECIAL EVENTS</h2>
              <div className="space-y-8">
                {Object.entries(
                  specialEvents.reduce((groups: any, service: any) => {
                    const d = new Date(service.date + 'T00:00:00');
                    const month = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
                    if (!groups[month]) groups[month] = [];
                    groups[month].push(service);
                    return groups;
                  }, {})
                ).map(([monthName, services]: any) => (
                  <div key={monthName}>
                    <h3 className="font-bold uppercase tracking-widest text-brand-black/50 mb-4 pb-2 border-b border-brand-black/20 text-lg">{monthName}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {services.map((service: any) => (
                        <div key={service.id} style={eventStyle(service.color)} className="bg-brand-white border-2 border-brand-black p-4 relative flex flex-col justify-between shadow-[4px_4px_0_0_#FFA6C9] transition-transform hover:-translate-y-1">
                          <div>
                            <div className="flex justify-between items-start gap-2 mb-1">
                              <h3 className="font-bold uppercase tracking-widest text-brand-pink text-xs">
                                {new Date(service.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                              </h3>
                              <div className="flex gap-1">
                                <button
                                  onClick={() => openEditEvent(service)}
                                  className="w-5 h-5 rounded-full bg-brand-blue/10 hover:bg-brand-blue text-brand-blue hover:text-white flex items-center justify-center transition-colors shrink-0"
                                  title="Edit Event"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 3.487l3.651 3.651M18.688 1.662a2.582 2.582 0 113.65 3.65L8.72 18.932 3 21l2.068-5.72L18.688 1.662z" />
                                  </svg>
                                </button>
                                <button
                                  onClick={() => setDeleteEventModal({
                                    open: true,
                                    serviceId: service.id,
                                    eventTitle: service.title,
                                    eventDate: service.date
                                  })}
                                  className="w-5 h-5 rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white flex items-center justify-center transition-colors shrink-0"
                                  title="Delete Event"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                  </svg>
                                </button>
                              </div>
                            </div>
                            <h2 className="editorial-heading text-xl mb-1 leading-tight text-brand-black">{service.title}</h2>
                            {service.notes && <p className="text-[11px] leading-snug text-brand-red font-bold italic mb-1">{service.notes}</p>}
                            <p className="font-bold opacity-80 mb-3 text-xs">{service.start_time} - {service.end_time}</p>
                          </div>

                          <div className="border-t-2 border-brand-black pt-3 flex flex-col gap-3 mt-auto">
                            {/* Sounds */}
                            <div>
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-bold uppercase tracking-widest text-sm">Sound</span>
                                <button className="text-brand-blue font-bold text-sm hover:underline" onClick={() => setModalState({ open: true, serviceId: service.id, team: 'SOUND' })}>+ Add</button>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {service.sound.length > 0 ? service.sound.map((s:any) => (
                                  <span key={s.id} className="inline-flex items-center gap-1.5 bg-brand-white border-2 border-brand-black px-2.5 py-1 text-xs font-bold shadow-[2px_2px_0_0_#111111] rounded-md transition-transform hover:-translate-y-0.5">
                                    <span className="text-brand-black">{s.role_detail ? `${s.full_name} (${s.role_detail})` : s.full_name}</span>
                                    <button 
                                      onClick={() => handleRemove(s.registration_id)}
                                      className="w-4 h-4 rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white flex items-center justify-center transition-colors ml-0.5" 
                                      title="Remove"
                                    >
                                      <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                      </svg>
                                    </button>
                                  </span>
                                )) : <span className="opacity-50 italic text-sm font-bold">None</span>}
                              </div>
                            </div>
                            
                            {/* Singers */}
                            <div>
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-bold uppercase tracking-widest text-sm">Singer</span>
                                <button className="text-brand-blue font-bold text-sm hover:underline" onClick={() => setModalState({ open: true, serviceId: service.id, team: 'SINGER' })}>+ Add</button>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {service.singer.length > 0 ? service.singer.map((s:any) => (
                                  <span key={s.id} className="inline-flex items-center gap-1.5 bg-brand-white border-2 border-brand-black px-2.5 py-1 text-xs font-bold shadow-[2px_2px_0_0_#111111] rounded-md transition-transform hover:-translate-y-0.5">
                                    <span className="text-brand-black">{s.role_detail ? `${s.full_name} (${s.role_detail})` : s.full_name}</span>
                                    <button 
                                      onClick={() => handleRemove(s.registration_id)}
                                      className="w-4 h-4 rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white flex items-center justify-center transition-colors ml-0.5" 
                                      title="Remove"
                                    >
                                      <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                      </svg>
                                    </button>
                                  </span>
                                )) : <span className="opacity-50 italic text-sm font-bold">None</span>}
                              </div>
                            </div>

                            {/* Musicians */}
                            <div>
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-bold uppercase tracking-widest text-sm">Musician</span>
                                <button className="text-brand-blue font-bold text-sm hover:underline" onClick={() => setModalState({ open: true, serviceId: service.id, team: 'MUSICIAN' })}>+ Add</button>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {service.musician.length > 0 ? service.musician.map((s:any) => (
                                  <span key={s.id} className="inline-flex items-center gap-1.5 bg-brand-white border-2 border-brand-black px-2.5 py-1 text-xs font-bold shadow-[2px_2px_0_0_#111111] rounded-md transition-transform hover:-translate-y-0.5">
                                    <span className="text-brand-black">{s.role_detail ? `${s.full_name} (${s.role_detail})` : s.full_name}</span>
                                    <button 
                                      onClick={() => handleRemove(s.registration_id)}
                                      className="w-4 h-4 rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white flex items-center justify-center transition-colors ml-0.5" 
                                      title="Remove"
                                    >
                                      <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                      </svg>
                                    </button>
                                  </span>
                                )) : <span className="opacity-50 italic text-sm font-bold">None</span>}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* REGULAR MONTHLY SCHEDULE */}
          <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6">
            <h2 className="editorial-heading text-2xl">MONTHLY OVERVIEW</h2>
            <div className="flex justify-between items-center bg-brand-white px-4 py-2 border-4 border-brand-black shadow-[4px_4px_0_0_#111111] min-w-[280px]">
              <button 
                onClick={handlePrevMonth}
                className="font-black text-2xl hover:text-brand-blue hover:scale-110 transition-transform px-2"
              >
                &lt;
              </button>
              <div className="flex-1 flex justify-center">
                <select 
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="border-none bg-transparent font-bold text-lg outline-none cursor-pointer uppercase text-center"
                >
                  {Array.from(new Set([...allAvailableMonths, selectedMonth])).sort().map((m: any) => {
                    const [year, month] = m.split('-');
                    const dateObj = new Date(parseInt(year), parseInt(month) - 1, 1);
                    return (
                      <option key={m} value={m}>
                        {dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                      </option>
                    );
                  })}
                </select>
              </div>
              <button 
                onClick={handleNextMonth}
                className="font-black text-2xl hover:text-brand-blue hover:scale-110 transition-transform px-2"
              >
                &gt;
              </button>
            </div>
          </div>
          <div className="space-y-12">
            {filteredGridData.length === 0 ? (
              <div className="p-8 text-center font-bold text-xl opacity-50 border-4 border-brand-black bg-brand-white border-dashed">
                No events found for this month.
              </div>
            ) : (
              groupedByWeek.map(week => {
                if (week.services.length === 0) return null;
                
                return (
                  <div key={week.weekNum} className="relative">
                    <h3 className="absolute -top-4 left-4 bg-brand-blue text-brand-white font-bold px-4 py-1 border-4 border-brand-black z-10 shadow-[4px_4px_0_0_#111111] transform -rotate-1">
                      WEEK {week.weekNum}
                    </h3>
                    <div className="overflow-x-auto bg-brand-white border-4 border-brand-black shadow-[6px_6px_0_0_#111111] pt-6">
                      <div className="min-w-[800px]">
                        {week.services.map((service: any) => (
                          <div key={service.id} className="flex border-b-4 border-brand-black last:border-b-0 hover:bg-brand-cream/20 transition-colors">
                            <div style={eventStyle(service.color)} className="w-1/4 p-4 border-r-4 border-brand-black bg-brand-cream flex flex-col justify-between">
                              <div>
                                <h3 className="font-bold text-brand-blue uppercase tracking-widest">{new Date(service.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
                                <p className="font-black text-xl">{service.start_time}</p>
                                <p className="text-sm font-bold opacity-70 mt-1">{service.title}</p>
                                {service.notes && <p className="text-[11px] leading-snug text-brand-red font-bold italic mt-1">{service.notes}</p>}
                              </div>
                              <div className="mt-3 flex items-center gap-3">
                                <button
                                  onClick={() => openEditEvent(service)}
                                  className="text-xs font-bold text-brand-blue hover:underline opacity-70 hover:opacity-100 transition-opacity"
                                >
                                  Edit Event
                                </button>
                                <button
                                  onClick={() => setDeleteEventModal({
                                    open: true,
                                    serviceId: service.id,
                                    eventTitle: service.title,
                                    eventDate: service.date
                                  })}
                                  className="text-xs font-bold text-brand-red hover:underline opacity-70 hover:opacity-100 transition-opacity"
                                >
                                  Delete Event
                                </button>
                              </div>
                            </div>
                            
                            {renderTeamCell(service, 'SOUND', service.sound)}
                            {renderTeamCell(service, 'SINGER', service.singer)}
                            {renderTeamCell(service, 'MUSICIAN', service.musician)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === 'TABLE' && (
        <div className="animate-in fade-in slide-in-from-bottom-2 space-y-6">
          <div className="bg-brand-white p-4 border-4 border-brand-black shadow-[4px_4px_0_0_#111111] flex flex-col md:flex-row justify-between md:items-center gap-4">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-brand-black/45">Monthly schedule workflow</p>
              <h2 className="editorial-heading text-2xl text-brand-black">
                {new Date(selectedMonth + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </h2>
            </div>
            <div className="flex justify-between items-center bg-brand-white px-4 py-2 border-4 border-brand-black shadow-[4px_4px_0_0_#0038FF] min-w-[280px]">
              <button onClick={handlePrevMonth} className="font-black text-2xl hover:text-brand-blue hover:scale-110 transition-transform px-2">&lt;</button>
              <div className="flex-1 flex justify-center">
                <select
                  value={selectedMonth}
                  onChange={(event) => setSelectedMonth(event.target.value)}
                  className="border-none bg-transparent font-bold text-lg outline-none cursor-pointer uppercase text-center"
                >
                  {Array.from(new Set([...allAvailableMonths, selectedMonth])).sort().map((monthValue: any) => {
                    const [year, month] = monthValue.split('-');
                    const dateObj = new Date(parseInt(year), parseInt(month) - 1, 1);
                    return <option key={monthValue} value={monthValue}>{dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</option>;
                  })}
                </select>
              </div>
              <button onClick={handleNextMonth} className="font-black text-2xl hover:text-brand-blue hover:scale-110 transition-transform px-2">&gt;</button>
            </div>
          </div>

          {selectedSnapshot ? (
            <section className="bg-brand-white border-4 border-brand-black shadow-[6px_6px_0_0_#FF2E93] overflow-hidden">
              <div className="bg-brand-pink/10 border-b-4 border-brand-black px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 bg-brand-pink text-brand-white border-2 border-brand-black flex items-center justify-center shrink-0 font-black">✓</div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">Frozen</p>
                    <h3 className="editorial-heading text-xl">MEMBERS&apos; VOTES</h3>
                    <p className="text-xs font-bold text-brand-black/55 mt-0.5">
                      Frozen by {selectedSnapshot.frozen_by_name} on {new Date(selectedSnapshot.frozen_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                </div>
                <div className="self-start sm:self-auto flex flex-wrap items-center gap-2">
                  <span className="bg-brand-black text-brand-white border-2 border-brand-black px-3 py-1 text-[10px] font-black tracking-widest">FROZEN</span>
                  <button
                    type="button"
                    onClick={() => setUndoFreezeModalOpen(true)}
                    className="bg-brand-white text-brand-red border-2 border-brand-black px-3 py-1 text-[10px] font-black tracking-widest hover:bg-brand-red hover:text-brand-white transition-colors"
                  >
                    UNDO FREEZE
                  </button>
                </div>
              </div>
              {renderScheduleTable(frozenGridData, false)}
            </section>
          ) : (
            <section className="bg-brand-yellow/15 border-4 border-brand-black shadow-[6px_6px_0_0_#FACC15] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-brand-yellow border-2 border-brand-black flex items-center justify-center shrink-0 font-black text-lg">!</div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/50">Before editing</p>
                  <h3 className="editorial-heading text-xl">FREEZE MEMBERS&apos; VOTES</h3>
                  <p className="text-sm font-bold text-brand-black/60 max-w-2xl mt-1">
                    Save an immutable copy of everyone&apos;s choices before you start adjusting the official schedule.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                disabled={filteredGridData.length === 0}
                onClick={() => setFreezeMonthModalOpen(true)}
                className="bg-brand-black text-brand-white whitespace-nowrap shadow-[4px_4px_0_0_#FF2E93]"
              >
                FREEZE VOTES
              </Button>
            </section>
          )}

          <section className="bg-brand-white border-4 border-brand-black shadow-[6px_6px_0_0_#0038FF] overflow-hidden">
            <div className="bg-brand-blue/10 border-b-4 border-brand-black px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-blue">Official</p>
                <h3 className="editorial-heading text-xl">FINAL</h3>
                <p className="text-xs font-bold text-brand-black/55 mt-0.5">Every edit is saved automatically. Members only see this version.</p>
              </div>
            </div>
            {renderScheduleTable(filteredGridData, true)}
          </section>

          <div className="text-center opacity-60 font-bold text-sm">MEMBERS&apos; VOTES stay frozen. FINAL saves every change automatically.</div>
        </div>
      )}

      {activeTab === 'MEMBERS' && (
        <div className="animate-in fade-in slide-in-from-bottom-2">
          <div className="bg-brand-white border-4 border-brand-black overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[500px]">
              <thead className="bg-brand-pink text-brand-white font-bold uppercase tracking-widest border-b-8 border-brand-black">
                <tr>
                  <th className="p-3 sm:p-4 border-r-4 border-brand-black">Name</th>
                  <th className="p-3 sm:p-4 border-r-4 border-brand-black">Email</th>
                  <th className="p-3 sm:p-4 border-r-4 border-brand-black">Role</th>
                  <th className="p-3 sm:p-4">Actions</th>
                </tr>
              </thead>
              <tbody className="font-bold">
                {allUsers.map((u: any) => (
                  <tr key={u.id} className="border-b-4 border-brand-black last:border-b-0 hover:bg-brand-cream transition-colors">
                    <td className="p-3 sm:p-4 border-r-4 border-brand-black">
                      <div className="flex items-center gap-3">
                        <Avatar 
                          name={u.full_name} 
                          imgUrl={u.avatar_url} 
                          className="w-10 h-10 text-xs sm:text-sm shrink-0 shadow-[2px_2px_0_0_#111111]" 
                        />
                        <span className="truncate">{u.full_name}</span>
                      </div>
                    </td>
                    <td className="p-3 sm:p-4 border-r-4 border-brand-black opacity-70 text-sm">{u.email}</td>
                    <td className="p-3 sm:p-4 border-r-4 border-brand-black">
                      <span className={`px-2 py-1 border-2 border-brand-black ${u.role === 'ADMIN' ? 'bg-brand-blue text-brand-white' : 'bg-brand-white'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3 sm:p-4">
                      {u.role !== 'ADMIN' && (
                        <div className="flex flex-wrap items-center gap-3">
                          <ProfileNameForm
                            initialName={u.full_name}
                            memberEmail={u.email}
                            updateAction={adminRenameMember.bind(null, u.id)}
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs h-7 border-2 border-brand-red text-brand-red hover:bg-brand-red hover:text-brand-white"
                            onClick={() => setDeleteUserModal({ open: true, userId: u.id, userName: u.full_name })}
                          >
                            DELETE
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL */}
      <Dialog.Root open={modalState.open} onOpenChange={(open) => {
        if (!open) {
          setModalState({ open: false, serviceId: '', team: '' });
          setGuestName('');
          setGuestRoleDetail('');
        }
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/50 backdrop-blur-sm z-50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-50 w-[95vw] max-w-xl translate-x-[-50%] translate-y-[-50%] bg-brand-cream border-8 border-brand-black p-8 shadow-[12px_12px_0_0_#FFA6C9] max-h-[80vh] flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] outline-none">
            <div className="mb-4">
              <Dialog.Title className="editorial-heading text-2xl">Assign to {modalState.team}</Dialog.Title>
              {currentModalService && (
                <p className="font-bold text-xs text-brand-black/70 mt-1">
                  {currentModalService.title} • {new Date(currentModalService.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} ({currentModalService.start_time} - {currentModalService.end_time})
                </p>
              )}
            </div>
            <div className="flex-1 overflow-y-auto border-4 border-brand-black bg-brand-white p-2 mb-4 space-y-2">
              {assignableUsers.map((u: any) => {
                const assignedRole = getAssignedRoleInModal(u.id);
                const isAssigned = !!assignedRole;

                return (
                  <div 
                    key={u.id} 
                    className={`flex justify-between items-center p-2 border-b-2 border-brand-black last:border-0 transition-colors ${
                      isAssigned ? 'bg-brand-black/5 opacity-50' : 'hover:bg-brand-cream'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate pr-2">
                      <Avatar 
                        name={u.full_name} 
                        imgUrl={u.avatar_url} 
                        className="w-7 h-7 text-[10px] shrink-0 shadow-[1px_1px_0_0_#111111]" 
                      />
                      <span className={`font-bold ${isAssigned ? 'text-brand-black/60' : 'text-brand-black'}`}>
                        {u.full_name}
                      </span>
                      {isAssigned && (
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-brand-black/10 text-brand-black/70 border border-brand-black/20 shrink-0">
                          {assignedRole}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2 items-center shrink-0">
                      {modalState.team === 'SINGER' && (
                        <select 
                          disabled={isAssigned || loading}
                          className="border-2 border-brand-black px-2 py-1 text-xs font-bold bg-brand-white shadow-[2px_2px_0_0_#111111] hover:shadow-[2px_2px_0_0_#0038FF] focus:outline-none focus:shadow-[2px_2px_0_0_#FFA6C9] transition-all cursor-pointer outline-none disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none" 
                          value={roleDetails[u.id] || ''} 
                          onChange={e => setRoleDetails({...roleDetails, [u.id]: e.target.value})}
                        >
                          <option value="">-Select-</option>
                          <option value="Vocal 1" disabled={takenSingerRoles.includes('vocal 1')}>
                            Vocal 1 {takenSingerRoles.includes('vocal 1') ? '(Taken)' : ''}
                          </option>
                          <option value="Vocal 2" disabled={takenSingerRoles.includes('vocal 2')}>
                            Vocal 2 {takenSingerRoles.includes('vocal 2') ? '(Taken)' : ''}
                          </option>
                          <option value="Vocal 3" disabled={takenSingerRoles.includes('vocal 3')}>
                            Vocal 3 {takenSingerRoles.includes('vocal 3') ? '(Taken)' : ''}
                          </option>
                          <option value="Vocal 4" disabled={takenSingerRoles.includes('vocal 4')}>
                            Vocal 4 {takenSingerRoles.includes('vocal 4') ? '(Taken)' : ''}
                          </option>
                        </select>
                      )}
                      {modalState.team === 'MUSICIAN' && (
                        <select 
                          disabled={isAssigned || loading}
                          className="border-2 border-brand-black px-2 py-1 text-xs font-bold bg-brand-white shadow-[2px_2px_0_0_#111111] hover:shadow-[2px_2px_0_0_#0038FF] focus:outline-none focus:shadow-[2px_2px_0_0_#FFA6C9] transition-all cursor-pointer outline-none disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none" 
                          value={roleDetails[u.id] || ''} 
                          onChange={e => setRoleDetails({...roleDetails, [u.id]: e.target.value})}
                        >
                          <option value="">-Select-</option>
                          <option value="E-Guitar" disabled={takenMusicianRoles.includes('e-guitar')}>
                            E-Guitar {takenMusicianRoles.includes('e-guitar') ? '(Taken)' : ''}
                          </option>
                          <option value="Acoustic Guitar" disabled={takenMusicianRoles.includes('acoustic guitar')}>
                            Acoustic Guitar {takenMusicianRoles.includes('acoustic guitar') ? '(Taken)' : ''}
                          </option>
                          <option value="Bass" disabled={takenMusicianRoles.includes('bass')}>
                            Bass {takenMusicianRoles.includes('bass') ? '(Taken)' : ''}
                          </option>
                          <option value="Drum" disabled={takenMusicianRoles.includes('drum')}>
                            Drum {takenMusicianRoles.includes('drum') ? '(Taken)' : ''}
                          </option>
                          <option value="Piano" disabled={takenMusicianRoles.includes('piano')}>
                            Piano {takenMusicianRoles.includes('piano') ? '(Taken)' : ''}
                          </option>
                        </select>
                      )}
                      <Button 
                        size="sm" 
                        onClick={() => handleAssign(u.id)} 
                        disabled={loading || isAssigned}
                        variant={isAssigned ? "outline" : "primary"}
                        className={isAssigned ? "opacity-50 cursor-not-allowed border-2 border-brand-black/30 text-xs h-7 pointer-events-none" : "text-xs h-7"}
                      >
                        {isAssigned ? 'Assigned' : 'Assign'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="border-4 border-brand-black bg-brand-white p-3 shadow-[3px_3px_0_0_#0038FF]">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <h3 className="font-black uppercase tracking-wider text-sm">Add someone outside the user list</h3>
                  <p className="text-[11px] font-bold text-brand-black/50">Enter a display name only — no account will be created.</p>
                </div>
                <span className="text-[10px] font-black bg-brand-yellow/40 border-2 border-brand-black px-2 py-1">GUEST</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={guestName}
                  onChange={(event) => setGuestName(event.target.value)}
                  maxLength={100}
                  placeholder="Guest name"
                  className="min-w-0 flex-1 border-2 border-brand-black px-3 py-2 text-sm font-bold bg-brand-cream focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
                />
                {modalState.team !== 'SOUND' && (
                  <select
                    value={guestRoleDetail}
                    onChange={(event) => setGuestRoleDetail(event.target.value)}
                    className="border-2 border-brand-black px-2 py-2 text-xs font-bold bg-brand-white focus:outline-none"
                  >
                    <option value="">Select role</option>
                    {(modalState.team === 'SINGER'
                      ? ['Vocal 1', 'Vocal 2', 'Vocal 3', 'Vocal 4']
                      : ['E-Guitar', 'Acoustic Guitar', 'Bass', 'Drum', 'Piano']
                    ).map((role) => {
                      const isTaken = modalState.team === 'SINGER'
                        ? takenSingerRoles.includes(role.toLowerCase())
                        : takenMusicianRoles.includes(role.toLowerCase());
                      return <option key={role} value={role} disabled={isTaken}>{role}{isTaken ? ' (Taken)' : ''}</option>;
                    })}
                  </select>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={loading || !guestName.trim() || (modalState.team !== 'SOUND' && !guestRoleDetail)}
                  onClick={handleAssignGuest}
                  className="h-auto min-h-9 bg-brand-blue text-white"
                >
                  ADD GUEST
                </Button>
              </div>
            </div>
            <div className="flex justify-end mt-4">
              <Dialog.Close asChild>
                <Button variant="ghost">CLOSE</Button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {/* MANAGE SERVICE MODAL (FROM TABLE VIEW) */}
      <Dialog.Root open={!!manageServiceId} onOpenChange={(open) => {
        if (!open) {
          setManageServiceId(null);
          setSlotAssigns({});
        }
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/50 backdrop-blur-sm z-[60] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-[60] w-[95vw] max-w-lg translate-x-[-50%] translate-y-[-50%] bg-white border-4 border-brand-black p-6 shadow-[8px_8px_0_0_#111111] max-h-[85vh] flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] outline-none">
            {selectedManageService && (
              <>
                <div className="mb-4 pb-3 border-b-2 border-brand-black flex justify-between items-start gap-2">
                  <div>
                    <Dialog.Title className="editorial-heading text-2xl text-brand-black">
                      MANAGE ROSTER
                    </Dialog.Title>
                    <p className="font-bold text-xs text-brand-black/70 mt-0.5">
                      {selectedManageService.title} • {(() => {
                        const d = new Date(selectedManageService.date + 'T00:00:00');
                        return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
                      })()} ({selectedManageService.start_time} - {selectedManageService.end_time})
                    </p>
                    {selectedManageService.notes && (
                      <p className="text-[11px] italic text-brand-red font-bold mt-1">{selectedManageService.notes}</p>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditEvent(selectedManageService)}
                      className="border-2 border-brand-blue text-brand-blue hover:bg-brand-blue hover:text-white text-xs h-7 px-2 font-bold"
                    >
                      Edit Event
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteEventModal({
                        open: true,
                        serviceId: selectedManageService.id,
                        eventTitle: selectedManageService.title,
                        eventDate: selectedManageService.date
                      })}
                      className="border-2 border-brand-red text-brand-red hover:bg-brand-red hover:text-white text-xs h-7 px-2 font-bold"
                    >
                      Delete Event
                    </Button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                  {ROSTER_GROUPS.map((group) => {
                    const assignedInGroup = group.slots.filter(slot => {
                      if (slot.team === 'SOUND') return selectedManageService.sound.length > 0;
                      if (slot.team === 'SINGER') return selectedManageService.singer.some((s: any) => s.role_detail?.toLowerCase() === slot.roleDetail?.toLowerCase());
                      if (slot.team === 'MUSICIAN') return selectedManageService.musician.some((s: any) => s.role_detail?.toLowerCase() === slot.roleDetail?.toLowerCase());
                      return false;
                    }).length;

                    return (
                      <div key={group.name} className="border-2 border-brand-black bg-white rounded-lg overflow-hidden shadow-[2px_2px_0_0_#111111]">
                        <div className={`${group.headerBg} px-3.5 py-2 uppercase tracking-wide flex items-center justify-between border-b-2 border-brand-black`}>
                          <span className="text-base sm:text-lg font-bold">{group.name}</span>
                          <span className="text-xs font-bold opacity-85">
                            ({assignedInGroup}/{group.slots.length})
                          </span>
                        </div>
                        <div className="p-2.5 sm:p-3 space-y-2 bg-brand-cream/30">
                          {group.slots.map((slot) => {
                            let assignee: any = null;
                            if (slot.team === 'SOUND') {
                              assignee = selectedManageService.sound[0] || null;
                            } else if (slot.team === 'SINGER') {
                              assignee = selectedManageService.singer.find((s: any) => 
                                s.role_detail?.toLowerCase() === slot.roleDetail?.toLowerCase()
                              ) || null;
                            } else if (slot.team === 'MUSICIAN') {
                              assignee = selectedManageService.musician.find((s: any) => 
                                s.role_detail?.toLowerCase() === slot.roleDetail?.toLowerCase()
                              ) || null;
                            }

                            return assignee ? (
                              /* ASSIGNED CARD (MATCHING USER SCREENSHOT) */
                              <div 
                                key={slot.key} 
                                className="flex items-center justify-between bg-white border-2 border-brand-black px-3 py-2 rounded-lg shadow-[2px_2px_0_0_#111111]"
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <Avatar 
                                    name={assignee.full_name} 
                                    imgUrl={assignee.avatar_url} 
                                    className="w-6 h-6 text-[10px] shrink-0 shadow-[1px_1px_0_0_#111111]" 
                                  />
                                  <span className="font-black text-sm text-brand-black flex items-center gap-1.5 truncate">
                                    <span>✓</span>
                                    <span>{assignee.full_name}</span>
                                  </span>
                                  {assignee.is_guest && (
                                    <span className="bg-brand-yellow/30 text-brand-black/70 px-1.5 py-0.5 rounded text-[9px] font-extrabold border border-brand-black/20 shrink-0">GUEST</span>
                                  )}
                                  <span className="bg-brand-black/5 text-brand-black/70 px-2 py-0.5 rounded text-[11px] font-extrabold border border-brand-black/15 shrink-0">
                                    {slot.roleDetail || slot.label}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={loading}
                                  onClick={() => handleRemove(assignee.registration_id)}
                                  className="w-5 h-5 rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white flex items-center justify-center transition-colors ml-2 shrink-0"
                                  title="Remove"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </div>
                            ) : (
                              /* EMPTY SLOT */
                              <div 
                                key={slot.key} 
                                className="flex items-center justify-between bg-white/70 border-2 border-dashed border-brand-black/25 px-3 py-1.5 rounded-lg"
                              >
                                <span className="font-bold text-xs text-brand-black/60">
                                  {slot.label}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <select
                                    className="border-2 border-brand-black text-xs font-bold py-1 px-2 bg-white rounded shadow-[1px_1px_0_0_#111111] max-w-[140px] sm:max-w-[180px] focus:outline-none"
                                    value={slotAssigns[slot.key] || ''}
                                    onChange={(e) => setSlotAssigns(prev => ({ ...prev, [slot.key]: e.target.value }))}
                                  >
                                    <option value="">Select</option>
                                    {availableUsers.map((u: any) => (
                                      <option key={u.id} value={u.id}>{u.full_name}</option>
                                    ))}
                                  </select>
                                  <Button
                                    size="sm"
                                    disabled={loading || !slotAssigns[slot.key]}
                                    onClick={() => handleSlotAssign(slot)}
                                    className="text-xs h-7 px-2.5 font-bold shadow-[1px_1px_0_0_#111111] rounded"
                                  >
                                    Assign
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* EXTRA MEMBERS (IF ANY) */}
                  {extraMembers.length > 0 && (
                    <div className="border-2 border-brand-black bg-white rounded-lg overflow-hidden shadow-[2px_2px_0_0_#111111]">
                      <div className="bg-brand-black text-white px-3.5 py-2 uppercase tracking-wide border-b-2 border-brand-black">
                        <span className="text-base sm:text-lg font-bold">OTHER MEMBERS</span>
                      </div>
                      <div className="p-2.5 sm:p-3 space-y-2 bg-brand-cream/30">
                        {extraMembers.map((u: any) => (
                          <div key={u.id} className="flex items-center justify-between bg-white border-2 border-brand-black px-3 py-2 rounded-lg shadow-[2px_2px_0_0_#111111]">
                            <div className="flex items-center gap-2 truncate">
                              <Avatar 
                                name={u.full_name} 
                                imgUrl={u.avatar_url} 
                                className="w-6 h-6 text-[10px] shrink-0 shadow-[1px_1px_0_0_#111111]" 
                              />
                              <span className="font-black text-sm text-brand-black flex items-center gap-1.5 truncate">
                                <span>✓</span>
                                <span>{u.full_name}</span>
                              </span>
                              {u.is_guest && (
                                <span className="bg-brand-yellow/30 text-brand-black/70 px-1.5 py-0.5 rounded text-[9px] font-extrabold border border-brand-black/20 shrink-0">GUEST</span>
                              )}
                              {u.role_detail && (
                                <span className="bg-brand-black/5 text-brand-black/70 px-2 py-0.5 rounded text-[11px] font-extrabold border border-brand-black/15 shrink-0">
                                  {u.role_detail}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => handleRemove(u.registration_id)}
                              className="w-5 h-5 rounded-full bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white flex items-center justify-center transition-colors ml-2 shrink-0"
                              title="Remove"
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-3 border-t-2 border-brand-black mt-4">
                  <Dialog.Close asChild>
                    <Button variant="ghost">CLOSE</Button>
                  </Dialog.Close>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* REMOVE MODAL */}
      <Dialog.Root open={removeModalState.open} onOpenChange={(open) => !open && setRemoveModalState({ open: false, registrationId: '' })}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/50 backdrop-blur-sm z-[70] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-[70] w-[95vw] max-w-md translate-x-[-50%] translate-y-[-50%] bg-brand-cream border-8 border-brand-black p-8 shadow-[12px_12px_0_0_#FFA6C9] flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] outline-none">
            <Dialog.Title className="editorial-heading text-3xl mb-4 text-brand-red">CONFIRM REMOVAL</Dialog.Title>
            <Dialog.Description className="text-lg font-bold mb-8">
              Are you sure you want to remove this member from the service? This action cannot be undone.
            </Dialog.Description>
            <div className="flex justify-end gap-4">
              <Dialog.Close asChild>
                <Button variant="ghost">CANCEL</Button>
              </Dialog.Close>
              <Button variant="primary" className="bg-brand-red shadow-[4px_4px_0_0_#111111]" onClick={confirmRemove}>
                YES, REMOVE
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* DELETE USER MODAL */}
      <Dialog.Root open={deleteUserModal.open} onOpenChange={(open) => !open && setDeleteUserModal({ open: false, userId: '', userName: '' })}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/50 backdrop-blur-sm z-[70] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-[70] w-[95vw] max-w-md translate-x-[-50%] translate-y-[-50%] bg-brand-cream border-8 border-brand-black p-8 shadow-[12px_12px_0_0_#FFA6C9] flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] outline-none">
            <Dialog.Title className="editorial-heading text-3xl mb-4 text-brand-red">DELETE USER</Dialog.Title>
            <Dialog.Description className="text-lg font-bold mb-8">
              Are you sure you want to delete {deleteUserModal.userName}? This will remove all their registrations and cannot be undone.
            </Dialog.Description>
            <div className="flex justify-end gap-4">
              <Dialog.Close asChild>
                <Button variant="ghost">CANCEL</Button>
              </Dialog.Close>
              <Button variant="primary" className="bg-brand-red shadow-[4px_4px_0_0_#111111]" onClick={confirmDeleteUser}>
                YES, DELETE
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* FREEZE MONTH CONFIRMATION */}
      <Dialog.Root open={freezeMonthModalOpen} onOpenChange={(open) => !loading && setFreezeMonthModalOpen(open)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/60 backdrop-blur-sm z-[90] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-[90] w-[95vw] max-w-md translate-x-[-50%] translate-y-[-50%] bg-brand-cream border-8 border-brand-black p-7 shadow-[12px_12px_0_0_#FACC15] outline-none">
            <div className="w-12 h-12 bg-brand-yellow border-4 border-brand-black flex items-center justify-center font-black text-2xl mb-4">!</div>
            <Dialog.Title className="editorial-heading text-3xl mb-2">FREEZE MEMBERS&apos; VOTES?</Dialog.Title>
            <Dialog.Description className="text-sm font-bold text-brand-black/70 mb-6 leading-relaxed">
              This will permanently save the current Table View for{' '}
              <span className="text-brand-pink font-black">
                {new Date(selectedMonth + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>.
              You can continue editing the official schedule, but this frozen vote snapshot cannot be replaced.
            </Dialog.Description>
            <div className="bg-brand-white border-2 border-brand-black p-3 mb-6 text-xs font-bold">
              {filteredGridData.length} event{filteredGridData.length === 1 ? '' : 's'} and their current assignments will be captured.
            </div>
            <div className="flex justify-end gap-3">
              <Dialog.Close asChild>
                <Button type="button" variant="outline" disabled={loading}>CANCEL</Button>
              </Dialog.Close>
              <Button type="button" disabled={loading} onClick={confirmFreezeMonth} className="bg-brand-black text-brand-white shadow-[4px_4px_0_0_#FF2E93]">
                {loading ? 'FREEZING...' : 'FREEZE'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* UNDO FREEZE CONFIRMATION */}
      <Dialog.Root open={undoFreezeModalOpen} onOpenChange={(open) => !loading && setUndoFreezeModalOpen(open)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/60 backdrop-blur-sm z-[90] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-[90] w-[95vw] max-w-md translate-x-[-50%] translate-y-[-50%] bg-brand-cream border-8 border-brand-black p-7 shadow-[12px_12px_0_0_#FF2E2E] outline-none">
            <div className="w-12 h-12 bg-brand-red text-brand-white border-4 border-brand-black flex items-center justify-center font-black text-2xl mb-4">!</div>
            <Dialog.Title className="editorial-heading text-3xl mb-2">UNDO FREEZE?</Dialog.Title>
            <Dialog.Description className="text-sm font-bold text-brand-black/70 mb-6 leading-relaxed">
              This removes the frozen MEMBERS&apos; VOTES copy for{' '}
              <span className="text-brand-red font-black">
                {new Date(selectedMonth + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>.
              {' '}FINAL will not change, and you can freeze the month again later.
            </Dialog.Description>
            <div className="flex justify-end gap-3">
              <Dialog.Close asChild>
                <Button type="button" variant="outline" disabled={loading}>CANCEL</Button>
              </Dialog.Close>
              <Button type="button" disabled={loading} onClick={confirmUndoFreezeMonth} className="bg-brand-red text-brand-white shadow-[4px_4px_0_0_#111111]">
                {loading ? 'UNDOING...' : 'UNDO FREEZE'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* EDIT EVENT MODAL */}
      <Dialog.Root open={!!editEvent} onOpenChange={(open) => {
        if (!open && !loading) {
          setEditEvent(null);
          setEditEventError('');
        }
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/60 backdrop-blur-sm z-[90] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-[90] w-[95vw] max-w-md translate-x-[-50%] translate-y-[-50%] bg-brand-white border-8 border-brand-black p-6 sm:p-8 shadow-[12px_12px_0_0_#0038FF] outline-none max-h-[90vh] overflow-y-auto">
            <Dialog.Title className="editorial-heading text-3xl mb-1 text-brand-blue">EDIT EVENT</Dialog.Title>
            <Dialog.Description className="font-bold text-xs uppercase tracking-widest text-brand-black/50 mb-6">
              Update the event details, note and color.
            </Dialog.Description>
            {editEvent && (
              <form onSubmit={handleEditEventSubmit} className="space-y-4">
                {editEventError && (
                  <div className="bg-brand-red text-brand-white p-3 border-2 border-brand-black font-bold text-sm">{editEventError}</div>
                )}
                <div>
                  <label className="block font-bold mb-1 uppercase tracking-widest text-xs opacity-70">Event Title</label>
                  <input
                    required
                    maxLength={150}
                    value={editEvent.title}
                    onChange={(event) => setEditEvent({ ...editEvent, title: event.target.value })}
                    className="w-full p-3 border-4 border-brand-black bg-brand-cream focus:outline-none focus:ring-4 focus:ring-brand-blue/20"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 uppercase tracking-widest text-xs opacity-70">Note <span className="normal-case tracking-normal font-medium">(optional)</span></label>
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={editEvent.notes}
                    onChange={(event) => setEditEvent({ ...editEvent, notes: event.target.value })}
                    placeholder="A short note shown below the event title"
                    className="w-full resize-none p-3 border-4 border-brand-black bg-brand-cream focus:outline-none focus:ring-4 focus:ring-brand-blue/20"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 uppercase tracking-widest text-xs opacity-70">Date</label>
                  <input
                    required
                    type="date"
                    value={editEvent.date}
                    onChange={(event) => setEditEvent({ ...editEvent, date: event.target.value })}
                    className="w-full p-3 border-4 border-brand-black bg-brand-cream focus:outline-none focus:ring-4 focus:ring-brand-blue/20"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1 uppercase tracking-widest text-xs opacity-70">Start Time</label>
                    <input
                      required
                      type="time"
                      value={editEvent.start_time}
                      onChange={(event) => setEditEvent({ ...editEvent, start_time: event.target.value })}
                      className="w-full p-3 border-4 border-brand-black bg-brand-cream focus:outline-none focus:ring-4 focus:ring-brand-blue/20"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1 uppercase tracking-widest text-xs opacity-70">End Time</label>
                    <input
                      required
                      type="time"
                      value={editEvent.end_time}
                      onChange={(event) => setEditEvent({ ...editEvent, end_time: event.target.value })}
                      className="w-full p-3 border-4 border-brand-black bg-brand-cream focus:outline-none focus:ring-4 focus:ring-brand-blue/20"
                    />
                  </div>
                </div>
                <EventColorPicker initialColor={editEvent.color} />
                <div className="flex justify-end gap-3 pt-4">
                  <Dialog.Close asChild>
                    <Button type="button" variant="outline" disabled={loading}>CANCEL</Button>
                  </Dialog.Close>
                  <Button type="submit" disabled={loading} className="bg-brand-blue text-brand-white">
                    {loading ? 'SAVING...' : 'SAVE CHANGES'}
                  </Button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* DELETE EVENT MODAL */}
      <Dialog.Root open={deleteEventModal.open} onOpenChange={(open) => !open && setDeleteEventModal({ open: false, serviceId: '', eventTitle: '', eventDate: '' })}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-brand-black/50 backdrop-blur-sm z-[80] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-[50%] top-[50%] z-[80] w-[95vw] max-w-md translate-x-[-50%] translate-y-[-50%] bg-brand-cream border-8 border-brand-black p-8 shadow-[12px_12px_0_0_#FFA6C9] flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] outline-none">
            <Dialog.Title className="editorial-heading text-3xl mb-4 text-brand-red">DELETE EVENT</Dialog.Title>
            <Dialog.Description className="text-base font-bold mb-8">
              Are you sure you want to delete <span className="text-brand-red font-black">&quot;{deleteEventModal.eventTitle}&quot;</span> ({deleteEventModal.eventDate})? This will permanently remove the event and all assigned roles. This action cannot be undone.
            </Dialog.Description>
            <div className="flex justify-end gap-4">
              <Dialog.Close asChild>
                <Button variant="ghost" disabled={loading}>CANCEL</Button>
              </Dialog.Close>
              <Button 
                variant="primary" 
                className="bg-brand-red shadow-[4px_4px_0_0_#111111]" 
                disabled={loading}
                onClick={confirmDeleteEvent}
              >
                {loading ? 'DELETING...' : 'YES, DELETE EVENT'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

    </div>
  );
}


