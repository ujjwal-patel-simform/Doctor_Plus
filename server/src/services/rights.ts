/** The parts of Doctor+ that a Role can be ticked for. */
export const MODULES = [
  'dashboard',
  'todays-queue',
  'patients',
  'prescriptions',
  'receipts',
  'patient-reports',
  'all-records',
  'medicine-master',
  'disease-master',
  'report-master',
] as const;

/**
 * These cannot be ticked: they belong to Admin alone, but for the built-in
 * Doctor Role's fixed rights over Users. Which Users those reach is decided by
 * the Users service.
 */
const UNTICKABLE_AREAS = ['users', 'roles', 'clinic-setup'] as const;

export const ACTIONS = ['view', 'add', 'edit', 'delete'] as const;

export type Module = (typeof MODULES)[number];
export type Area = Module | (typeof UNTICKABLE_AREAS)[number];
export type Action = (typeof ACTIONS)[number];
export type Ticks = Partial<Record<Module, Action[]>>;
export type Rights = Record<Area, Action[]>;

/** The fixed identity of a built-in Role. It stays when the Role is renamed. */
export type BuiltIn = 'admin' | 'doctor' | 'manager';

const all: Action[] = [...ACTIONS];
const view: Action[] = ['view'];

const ADMIN_RIGHTS: Ticks & Partial<Rights> = {
  dashboard: view,
  'all-records': view,
  users: all,
  roles: all,
  'clinic-setup': all,
};

export const BUILT_IN_ROLES: { builtIn: BuiltIn; name: string; ticks: Ticks }[] = [
  { builtIn: 'admin', name: 'Admin', ticks: {} },
  {
    builtIn: 'doctor',
    name: 'Doctor',
    ticks: {
      dashboard: view,
      'todays-queue': all,
      patients: all,
      prescriptions: all,
      receipts: view,
      'patient-reports': all,
      'all-records': view,
      'medicine-master': all,
      'disease-master': all,
      'report-master': all,
    },
  },
  {
    builtIn: 'manager',
    name: 'Manager',
    ticks: {
      dashboard: view,
      'todays-queue': all,
      patients: ['view', 'add', 'edit'],
      prescriptions: view,
      receipts: ['view', 'edit'],
      'patient-reports': ['view', 'add', 'edit'],
    },
  },
];

/** What a Role really grants: the fixed rules applied over its ticks. No Role, no rights. */
export function effectiveRights(
  role: { builtIn: BuiltIn | null; ticks: Ticks } | undefined,
): Rights {
  const granted = (area: Area): Action[] => {
    if (!role) return [];
    if (role.builtIn === 'admin') return ADMIN_RIGHTS[area] ?? [];
    if (role.builtIn === 'doctor' && area === 'users') return all;
    const module = MODULES.find((m) => m === area);
    if (!module) return [];
    const ticked = role.ticks[module] ?? [];
    // Only a Doctor writes prescriptions.
    const allowed = module === 'prescriptions' && role.builtIn !== 'doctor' ? view : all;
    const counted = allowed.filter((a) => ticked.includes(a));
    // Add, Edit and Delete always include View.
    return allowed.filter((a) => counted.includes(a) || (a === 'view' && counted.length > 0));
  };
  const areas = [...MODULES, ...UNTICKABLE_AREAS];
  return Object.fromEntries(areas.map((area) => [area, [...granted(area)]])) as Rights;
}

/**
 * The ticks to store when Admin sets a Role's row, or why that is refused.
 * The request is the whole row, so a row without View, where View is in force,
 * means View was unticked.
 */
export function tickedRow(
  role: { builtIn: BuiltIn | null; ticks: Ticks },
  module: Module,
  requested: Action[],
): Action[] | 'admin_rights_fixed' | 'prescriptions_doctor_only' {
  if (role.builtIn === 'admin') return 'admin_rights_fixed';
  const beyondView = requested.some((action) => action !== 'view');
  if (module === 'prescriptions' && role.builtIn !== 'doctor' && beyondView) {
    return 'prescriptions_doctor_only';
  }
  const view = requested.includes('view');
  if (!view && effectiveRights(role)[module].includes('view')) return [];
  return ACTIONS.filter((a) => requested.includes(a) || (a === 'view' && beyondView));
}

/** Whether this User may do the action there. Every route that needs a right asks this. */
export function may(user: { rights: Rights }, action: Action, area: Area): boolean {
  return user.rights[area].includes(action);
}
