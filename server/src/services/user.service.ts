import { randomUUID } from 'node:crypto';
import type { LogoRepository } from '../repositories/logo.repository.js';
import type { Entity } from '../repositories/repository.js';
import type { Role, RoleRepository } from '../repositories/role.repository.js';
import type {
  DoctorDetails,
  SampleDetails,
  User,
  UserRepository,
} from '../repositories/user.repository.js';
import { imageType } from './image-type.js';
import { hashPassword } from './password.js';
import { effectiveRights, may, type BuiltIn } from './rights.js';

/** The sample Users, and the built-in Role each holds. */
const FIRST_USERS = new Map<
  string,
  { builtIn: BuiltIn; name: string; registrationNo?: string }
>([
  ['admin', { builtIn: 'admin', name: 'Asha Admin' }],
  ['manager', { builtIn: 'manager', name: 'Nisha Manager' }],
  ['meera', { builtIn: 'doctor', name: 'Dr Meera Shah', registrationNo: 'SAMPLE-101' }],
]);

type History = 'addedById' | 'lastUpdatedAt' | 'lastUpdatedById';

export type NewUser = Required<Omit<User, 'passwordHash' | 'logoVersion' | 'deleted' | History>>;

/**
 * A User as callers see them. Never holds the password hash. `all` is every
 * User, to give the current names of whoever added and last updated them.
 */
function describe(user: Entity<User>, all: Entity<User>[]) {
  const person = (id: string | undefined) => {
    const found = all.find((other) => other.id === id);
    return found ? { id: found.id, name: found.name ?? found.username } : null;
  };
  const by = person(user.lastUpdatedById);
  const addedBy = person(user.addedById);
  const lastUpdated = by && user.lastUpdatedAt ? { at: user.lastUpdatedAt, by } : null;
  const { id, username, name = '', email = '', phone = '', roleId = null } = user;
  const { registrationNo = '', speciality = '', qualification = '', fee = null } = user;
  const { clinicName = '', clinicAddress = '' } = user;
  const { logoVersion = '' } = user;
  const { status = 'active', deleted = false } = user;
  return {
    ...{ id, username, name, email, phone, roleId, status, deleted },
    ...{ registrationNo, speciality, qualification, fee, clinicName, clinicAddress, logoVersion },
    ...{ addedBy, lastUpdated },
  };
}

type Refusal =
  | 'username_taken'
  | 'username_deleted'
  | 'email_taken'
  | 'email_deleted'
  | 'role_unavailable'
  | 'registration_required';

const same = (a: string | undefined, b: string) => a?.toLowerCase() === b.toLowerCase();

const roleOf = (fields: { roleId?: string }, roles: Entity<Role>[]) =>
  roles.find((role) => role.id === fields.roleId);

const isDoctor = (role: Role | undefined) => role?.builtIn === 'doctor';

/**
 * Why whoever is changing a User may no longer do so: they may have been
 * disabled, or given another Role, since their request came in. Checked in the
 * same step as the save, so that two Admins cannot leave none between them.
 */
function revoked(editorId: string, users: Entity<User>[], roles: Entity<Role>[]) {
  const editor = users.find((user) => user.id === editorId);
  if (!editor || editor.deleted || editor.status === 'disabled') return 'editor_disabled';
  const rights = effectiveRights(roleOf(editor, roles));
  return may({ rights }, 'edit', 'users') ? undefined : 'editor_forbidden';
}

export type Revoked = NonNullable<ReturnType<typeof revoked>>;

/** What may be given when restoring a User whose Role is deleted. */
export interface Chosen {
  roleId?: string | undefined;
  registrationNo?: string | undefined;
}

/** Editing leaves the status as it is. */
export type UserDetails = Omit<NewUser, 'status'>;

/** Why these details cannot be saved beside the other Users, if they cannot. */
function refusal(
  fields: UserDetails,
  others: Entity<User>[],
  roles: Entity<Role>[],
): Refusal | undefined {
  const username = others.find((user) => same(user.username, fields.username));
  if (username) return username.deleted ? 'username_deleted' : 'username_taken';
  const email = others.find((user) => same(user.email, fields.email));
  if (email) return email.deleted ? 'email_deleted' : 'email_taken';
  const role = roleOf(fields, roles);
  if (!role || role.deleted) return 'role_unavailable';
  if (isDoctor(role) && !fields.registrationNo) return 'registration_required';
  return undefined;
}

const DOCTOR_FIELDS = new Set<string>([
  'registrationNo',
  'speciality',
  'qualification',
  'fee',
  'clinicName',
  'clinicAddress',
] satisfies (keyof DoctorDetails)[]);

/**
 * The fields to store. Doctor details are only taken for the built-in Doctor
 * Role: otherwise whatever is already stored is left alone.
 */
function toSave<Fields extends DoctorDetails & { roleId: string }>(
  fields: Fields,
  roles: Entity<Role>[],
) {
  if (isDoctor(roleOf(fields, roles))) return fields;
  const kept = Object.entries(fields).filter(([field]) => !DOCTOR_FIELDS.has(field));
  return Object.fromEntries(kept) as Omit<Fields, keyof DoctorDetails>;
}

export const userService = (
  users: UserRepository,
  roles: RoleRepository,
  logos: LogoRepository,
  startingPassword: string,
  now: () => Date,
) => {
  /** Marks a save as made by a person, to go with the fields they changed. */
  const updatedBy = (editorId: string) => ({
    lastUpdatedAt: now().toISOString(),
    lastUpdatedById: editorId,
  });

  /** The saved User as callers see them. A refusal, or undefined, is passed back. */
  async function describeSaved<Refused extends string>(result: Entity<User> | Refused | undefined) {
    return typeof result === 'object' ? describe(result, await users.list()) : result;
  }

  return {
    async list() {
      const all = await users.list();
      return all.map((user) => describe(user, all));
    },

    /** Adds a User with the Starting password. The text must already be trimmed. */
    async add(fields: NewUser, editorId: string) {
      const passwordHash = await hashPassword(startingPassword);
      const result = await users.add<Refusal>(
        (all, allRoles) =>
          refusal(fields, all, allRoles) ?? {
            ...toSave(fields, allRoles),
            ...updatedBy(editorId),
            addedById: editorId,
            passwordHash,
          },
      );
      return describeSaved(result);
    },

    /**
     * Replaces a User's details. The text must already be trimmed. `editorId` is
     * the id of whoever is editing, who cannot change their own Role.
     * Undefined when there is no such User.
     */
    async edit(id: string, fields: UserDetails, editorId: string) {
      const result = await users.change<Revoked | Refusal | 'own_role'>(id, (user, all, allRoles) => {
        const lost = revoked(editorId, all, allRoles);
        if (lost) return lost;
        if (id === editorId && user.roleId !== fields.roleId) return 'own_role';
        const others = all.filter((other) => other.id !== id);
        return (
          refusal(fields, others, allRoles) ?? {
            ...toSave(fields, allRoles),
            ...updatedBy(editorId),
          }
        );
      });
      return describeSaved(result);
    },

    /**
     * Disables or enables a User. `editorId` is the id of whoever is doing it,
     * who cannot disable themselves. Undefined when there is no such User.
     */
    async setStatus(id: string, status: NewUser['status'], editorId: string) {
      const result = await users.change<Revoked | 'own_status'>(id, (_user, all, allRoles) => {
        const lost = revoked(editorId, all, allRoles);
        if (lost) return lost;
        if (id === editorId && status === 'disabled') return 'own_status';
        return { status, ...updatedBy(editorId) };
      });
      return describeSaved(result);
    },

    /**
     * Marks a User deleted, keeping their record. `editorId` is the id of whoever
     * is doing it, who cannot delete themselves. Undefined when there is no such
     * User to delete.
     */
    async remove(id: string, editorId: string) {
      const result = await users.change<Revoked | 'own_delete'>(id, (_user, all, allRoles) => {
        const lost = revoked(editorId, all, allRoles);
        if (lost) return lost;
        if (id === editorId) return 'own_delete';
        return { deleted: true, ...updatedBy(editorId) };
      });
      return describeSaved(result);
    },

    /**
     * Brings back a deleted User as they were. If their Role has been deleted they
     * need the new one given, and a registration no. if that is Doctor and they
     * have none. Undefined when there is no such User.
     */
    async restore(id: string, chosen: Chosen, editorId: string) {
      type Result = Revoked | 'role_needed' | 'role_unavailable' | 'registration_required';
      const result = await users.changeIncludingDeleted<Result>(id, (user, all, allRoles) => {
        const lost = revoked(editorId, all, allRoles);
        if (lost) return lost;
        const kept = roleOf(user, allRoles);
        // Nothing to restore, so nobody has updated them.
        if (!user.deleted) return { deleted: false };
        const restored = { deleted: false, ...updatedBy(editorId) };
        if (kept && !kept.deleted) return restored;
        if (!chosen.roleId) return 'role_needed';
        const role = roleOf(chosen, allRoles);
        if (!role || role.deleted) return 'role_unavailable';
        const changes = { ...restored, roleId: role.id };
        if (!isDoctor(role) || user.registrationNo) return changes;
        const { registrationNo } = chosen;
        return registrationNo ? { ...changes, registrationNo } : 'registration_required';
      });
      return describeSaved(result);
    },

    /**
     * Saves a Doctor's logo, replacing any they have. The content decides whether
     * it is an image. Undefined when there is no such User.
     */
    async setLogo(id: string, content: Buffer, editorId: string) {
      const result = await users.change<'logo_type' | 'not_doctor'>(
        id,
        async (user, _all, allRoles) => {
          if (!imageType(content)) return 'logo_type';
          if (!isDoctor(roleOf(user, allRoles))) return 'not_doctor';
          await logos.save(user.id, content);
          return { logoVersion: randomUUID(), ...updatedBy(editorId) };
        },
      );
      return describeSaved(result);
    },

    /** Undefined when there is no such User. */
    async removeLogo(id: string, editorId: string) {
      const result = await users.change<'not_doctor'>(id, async (user, _all, allRoles) => {
        if (!isDoctor(roleOf(user, allRoles))) return 'not_doctor';
        await logos.remove(user.id);
        return { logoVersion: '', ...updatedBy(editorId) };
      });
      return describeSaved(result);
    },

    /** Undefined when there is no such User, or they have no logo. */
    async logo(id: string) {
      const user = await users.get(id);
      if (!user?.logoVersion) return undefined;
      const content = await logos.read(user.id);
      const type = content && imageType(content);
      return type ? { type, content } : undefined;
    },

    /** Creates the sample Users if there are no Users, and completes any stored without details. */
    async createFirstUsers() {
      const builtIn = await roles.list();
      const details = new Map<string, SampleDetails>();
      for (const [username, { builtIn: identity, ...sample }] of FIRST_USERS) {
        const role = builtIn.find((r) => r.builtIn === identity && !r.deleted);
        details.set(username, {
          ...sample,
          email: `${username}@example.com`,
          ...(role && { roleId: role.id }),
        });
      }
      await users.addIfNone(() =>
        Promise.all(
          [...FIRST_USERS.keys()].map(async (username) => ({
            username,
            passwordHash: await hashPassword(startingPassword),
          })),
        ),
      );
      await users.addMissingDetails(details);
    },
  };
};

export type UserService = ReturnType<typeof userService>;
