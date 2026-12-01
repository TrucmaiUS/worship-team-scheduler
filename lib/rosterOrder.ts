type RoleAssignment = {
  role_detail?: string | null;
};

const MUSICIAN_ROLE_ORDER = [
  'acoustic guitar',
  'piano',
  'bass',
  'drum',
  'e-guitar',
];

function stableSortByRank<T>(members: T[], getRank: (member: T) => number): T[] {
  return members
    .map((member, index) => ({ member, index, rank: getRank(member) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ member }) => member);
}

export function sortVocalAssignments<T extends RoleAssignment>(members: T[]): T[] {
  return stableSortByRank(members, (member) => {
    const match = member.role_detail?.trim().match(/^vocal\s*(\d+)$/i);
    return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
  });
}

export function sortMusicianAssignments<T extends RoleAssignment>(members: T[]): T[] {
  return stableSortByRank(members, (member) => {
    const role = member.role_detail?.trim().toLowerCase() || '';
    const index = MUSICIAN_ROLE_ORDER.indexOf(role);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  });
}
