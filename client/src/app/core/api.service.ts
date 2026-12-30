import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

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

export const ACTIONS = ['view', 'add', 'edit', 'delete'] as const;

export type Module = (typeof MODULES)[number];
export type Action = (typeof ACTIONS)[number];
/** The fixed identity of a built-in Role. It stays when the Role is renamed. */
export type BuiltIn = 'admin' | 'doctor' | 'manager';

export interface Session {
  id: string;
  username: string;
  role: { id: string; builtIn: BuiltIn | null; name: string } | null;
  /** What the User may do, with the fixed rules already applied. */
  rights: Record<Module | 'users' | 'roles' | 'clinic-setup', Action[]>;
}

export interface Role {
  id: string;
  builtIn: BuiltIn | null;
  name: string;
  deleted: boolean;
  rights: Partial<Record<Module, Action[]>>;
}

/** A Role as the Users page needs it: enough to name it and to offer it. */
export type RoleChoice = Omit<Role, 'rights'>;

/** Who did something, with their current name. */
export interface Person {
  id: string;
  name: string;
}

export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  roleId: string | null;
  status: 'active' | 'disabled';
  deleted: boolean;
  /** This and the three below are a Doctor's, and are kept if the Role changes. */
  registrationNo: string;
  speciality: string;
  qualification: string;
  fee: number | null;
  /** Changes with the logo. Blank for a User without one. */
  logoVersion: string;
  /** Null when it was not recorded. */
  addedBy: Person | null;
  /** When a person last changed the User, and who. Null if nobody has. */
  lastUpdated: { at: string; by: Person } | null;
}

type DoctorField =
  | 'registrationNo'
  | 'speciality'
  | 'qualification'
  | 'fee';

/** What is filled in to add a User. The server checks it. */
export type NewUser = Record<
  'name' | 'username' | 'email' | 'phone' | 'roleId' | 'status',
  string
> &
  // Sent only for a Doctor.
  Partial<Record<DoctorField, string>>;

/** What Admin may change about a User. The status is not edited with these. */
export type UserDetails = Omit<NewUser, 'status'>;

/** Given to restore a User whose Role has been deleted. */
export interface RestoreChoice {
  roleId: string;
  /** Needed to restore as a Doctor someone who has none. */
  registrationNo?: string;
}

export interface Disease {
  id: string;
  name: string;
  category: string;
  status: 'active' | 'inactive';
  /** A deleted Disease is kept, and can be restored. */
  deleted: boolean;
}

/** What is filled in to add or edit a Disease. The server checks it. */
export type NewDisease = Pick<Disease, 'name' | 'category' | 'status'>;

export interface MedicineCategory {
  id: string;
  name: string;
  /** A deleted Medicine category is kept, and can be restored. */
  deleted: boolean;
}

export interface Medicine {
  id: string;
  name: string;
  categoryId: string;
  /** This and the two below may be blank. */
  strength: string;
  form: string;
  drugClass: string;
  status: 'active' | 'inactive';
  /** A deleted Medicine is kept, and can be restored. */
  deleted: boolean;
}

export interface MedicineList {
  categories: MedicineCategory[];
  medicines: Medicine[];
}

/** What is filled in to add or edit a Medicine. The server checks it. */
export type NewMedicine = Pick<
  Medicine,
  'name' | 'strength' | 'form' | 'drugClass' | 'status'
> & {
  /** The name of a category, which is created if there is none of that name. */
  category: string;
};

/** A Medicine as saved, with its category, which may be new. */
export interface SavedMedicine {
  medicine: Medicine;
  category: MedicineCategory;
}

/** As a new Medicine, but a category that was not changed is left out, and kept. */
export type MedicineEdit = Omit<NewMedicine, 'category'> & {
  category?: string;
};

export interface Health {
  status: 'ok' | 'degraded';
  storage: 'ok' | 'error';
  time: string;
}

export const SESSION_URL = '/api/session';

/** Set on a request whose failure the page shows itself, so no pop-up is needed. */
export const SHOWN_BY_CALLER = new HttpContextToken(() => false);
const shownByCaller = () => ({
  context: new HttpContext().set(SHOWN_BY_CALLER, true),
});

/** Every call to the API goes through here. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  health(): Observable<Health> {
    return this.http.get<Health>('/api/health');
  }

  /** Answers 401 when signed out. */
  session(): Observable<Session> {
    return this.http.get<Session>(SESSION_URL);
  }

  roles(): Observable<{ roles: Role[] }> {
    return this.http.get<{ roles: Role[] }>('/api/roles');
  }

  /** The new Role has nothing ticked. */
  addRole(name: string): Observable<Role> {
    return this.http.post<Role>('/api/roles', { name }, shownByCaller());
  }

  renameRole(roleId: string, name: string): Observable<Role> {
    return this.http.patch<Role>(`/api/roles/${roleId}`, { name }, shownByCaller());
  }

  /** Keeps the Role's name and ticks, so that it can be restored. */
  deleteRole(roleId: string): Observable<Role> {
    return this.http.delete<Role>(`/api/roles/${roleId}`);
  }

  restoreRole(roleId: string): Observable<Role> {
    return this.http.post<Role>(`/api/roles/${roleId}/restore`, {});
  }

  /** Replaces the four actions of one Role and Module. */
  setRights(roleId: string, module: Module, actions: Action[]): Observable<Role> {
    return this.http.put<Role>(`/api/roles/${roleId}/rights/${module}`, {
      actions,
    });
  }

  users(): Observable<{ users: User[] }> {
    return this.http.get<{ users: User[] }>('/api/users');
  }

  /** Every Role, for whoever may view Users, who may not open the Roles page. */
  userRoles(): Observable<{ roles: RoleChoice[] }> {
    return this.http.get<{ roles: RoleChoice[] }>('/api/users/roles');
  }

  /** The new User signs in with the Starting password. */
  addUser(user: NewUser): Observable<User> {
    return this.http.post<User>('/api/users', user, shownByCaller());
  }

  /** Replaces the User's details. */
  editUser(userId: string, details: UserDetails): Observable<User> {
    return this.http.put<User>(`/api/users/${userId}`, details, shownByCaller());
  }

  /** A User who is disabled is signed out, and cannot sign in until enabled. */
  setStatus(userId: string, status: User['status']): Observable<User> {
    return this.http.put<User>(`/api/users/${userId}/status`, { status });
  }

  /** Keeps the User's record, so that they can be restored. */
  deleteUser(userId: string): Observable<User> {
    return this.http.delete<User>(`/api/users/${userId}`);
  }

  /** Without a choice the User keeps their Role: 409 `role_needed` if it is deleted. */
  restoreUser(userId: string, choice?: RestoreChoice): Observable<User> {
    const url = `/api/users/${userId}/restore`;
    return this.http.post<User>(url, choice ?? {}, choice ? shownByCaller() : {});
  }

  /** Where a User's logo is read. The version stops an old one being shown. */
  logoUrl(user: User): string {
    return `/api/users/${user.id}/logo?v=${encodeURIComponent(user.logoVersion)}`;
  }

  /** Replaces a Doctor's logo. The server checks what the file holds. */
  uploadLogo(userId: string, file: File): Observable<User> {
    // As plain bytes, whatever the browser takes the file to be.
    const headers = { 'Content-Type': 'application/octet-stream' };
    const options = { ...shownByCaller(), headers };
    return this.http.put<User>(`/api/users/${userId}/logo`, file, options);
  }

  removeLogo(userId: string): Observable<User> {
    return this.http.delete<User>(`/api/users/${userId}/logo`, shownByCaller());
  }

  diseases(): Observable<{ diseases: Disease[] }> {
    return this.http.get<{ diseases: Disease[] }>('/api/diseases');
  }

  addDisease(disease: NewDisease): Observable<Disease> {
    return this.http.post<Disease>('/api/diseases', disease, shownByCaller());
  }

  editDisease(id: string, disease: NewDisease): Observable<Disease> {
    return this.http.put<Disease>(`/api/diseases/${id}`, disease, shownByCaller());
  }

  /** Keeps the Disease's record, so that it can be restored. */
  deleteDisease(id: string): Observable<Disease> {
    return this.http.delete<Disease>(`/api/diseases/${id}`, shownByCaller());
  }

  restoreDisease(id: string): Observable<Disease> {
    return this.http.post<Disease>(`/api/diseases/${id}/restore`, {}, shownByCaller());
  }

  medicines(): Observable<MedicineList> {
    return this.http.get<MedicineList>('/api/medicines');
  }

  addMedicine(medicine: NewMedicine): Observable<SavedMedicine> {
    return this.http.post<SavedMedicine>('/api/medicines', medicine, shownByCaller());
  }

  editMedicine(id: string, medicine: MedicineEdit): Observable<SavedMedicine> {
    const url = `/api/medicines/${encodeURIComponent(id)}`;
    return this.http.put<SavedMedicine>(url, medicine, shownByCaller());
  }

  /** Keeps the Medicine's record, so that it can be restored. */
  deleteMedicine(id: string): Observable<SavedMedicine> {
    const url = `/api/medicines/${encodeURIComponent(id)}`;
    return this.http.delete<SavedMedicine>(url, shownByCaller());
  }

  restoreMedicine(id: string): Observable<SavedMedicine> {
    const url = `/api/medicines/${encodeURIComponent(id)}/restore`;
    return this.http.post<SavedMedicine>(url, {}, shownByCaller());
  }

  /** The new category has no Medicines. */
  addMedicineCategory(name: string): Observable<MedicineCategory> {
    const url = '/api/medicines/categories';
    return this.http.post<MedicineCategory>(url, { name }, shownByCaller());
  }

  renameMedicineCategory(id: string, name: string): Observable<MedicineCategory> {
    const url = `/api/medicines/categories/${encodeURIComponent(id)}`;
    return this.http.put<MedicineCategory>(url, { name }, shownByCaller());
  }

  /** Keeps the category's record, so that it can be restored. */
  deleteMedicineCategory(id: string): Observable<MedicineCategory> {
    const url = `/api/medicines/categories/${encodeURIComponent(id)}`;
    return this.http.delete<MedicineCategory>(url, shownByCaller());
  }

  restoreMedicineCategory(id: string): Observable<MedicineCategory> {
    const url = `/api/medicines/categories/${encodeURIComponent(id)}/restore`;
    return this.http.post<MedicineCategory>(url, {}, shownByCaller());
  }

  signOut(): Observable<void> {
    return this.http.delete<void>(SESSION_URL);
  }

  signIn(username: string, password: string): Observable<Session> {
    return this.http.post<Session>(SESSION_URL, { username, password });
  }
}
