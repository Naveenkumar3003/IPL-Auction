const FRANCHISES = [
  ['CSK', 'CSK'],
  ['MI', 'MI'],
  ['RCB', 'RCB'],
  ['KKR', 'KKR'],
  ['SRH', 'SRH'],
  ['RR', 'RR'],
  ['DC', 'DC'],
  ['PBKS', 'PBKS'],
  ['GT', 'GT'],
  ['LSG', 'LSG'],
];

const NATIONALITIES = [
  ['IND', 'India'],
  ['AUS', 'Australia'],
  ['ENG', 'England'],
  ['SA', 'South Africa'],
  ['NZ', 'New Zealand'],
  ['WI', 'West Indies'],
  ['SL', 'Sri Lanka'],
  ['AFG', 'Afghanistan'],
];

const ROLES = [
  ['Batsman', 'Batsman'],
  ['Bowler', 'Bowler'],
  ['All-Rounder', 'All-Rounder'],
  ['Wicket-Keeper', 'Wicket-Keeper'],
];

export const GRID_CATEGORIES = [
  ...FRANCHISES.map(([id, label]) => ({
    id: `team_${id}`,
    label,
    group: 'team',
    match: (p) => Array.isArray(p.teams) && p.teams.includes(id),
  })),
  ...NATIONALITIES.map(([code, label]) => ({
    id: `nat_${code}`,
    label,
    group: 'nationality',
    match: (p) => p.country === code,
  })),
  ...ROLES.map(([role, label]) => ({
    id: `role_${role}`,
    label,
    group: 'role',
    match: (p) => p.role === role,
  })),
  {
    id: 'stat_runs_1000',
    label: '1,000+ Runs',
    group: 'stat_bat',
    match: (p) => (p.r || 0) >= 1000,
  },
  {
    id: 'stat_runs_3000',
    label: '3,000+ Runs',
    group: 'stat_bat',
    match: (p) => (p.r || 0) >= 3000,
  },
  {
    id: 'stat_sixes_100',
    label: '100+ Sixes',
    group: 'stat_bat',
    match: (p) => (p.f6 || 0) >= 100,
  },
  {
    id: 'stat_century',
    label: '1+ Century',
    group: 'stat_bat',
    match: (p) => (p.c100 || 0) >= 1,
  },
  {
    id: 'stat_wickets_50',
    label: '50+ Wickets',
    group: 'stat_bowl',
    match: (p) => (p.w || 0) >= 50,
  },
  {
    id: 'stat_wickets_100',
    label: '100+ Wickets',
    group: 'stat_bowl',
    match: (p) => (p.w || 0) >= 100,
  },
  {
    id: 'stat_matches_100',
    label: '100+ Matches',
    group: 'stat_exp',
    match: (p) => (p.m || 0) >= 100,
  },
];

export const GRID_CATEGORY_BY_ID = new Map(GRID_CATEGORIES.map((c) => [c.id, c]));

