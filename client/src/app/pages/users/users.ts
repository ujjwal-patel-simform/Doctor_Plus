import { formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  LOCALE_ID,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApiService,
  NewUser,
  RestoreChoice,
  RoleChoice,
  User,
  UserDetails,
} from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { codeOf, detailsOf, messageFor } from '../../core/error.interceptor';

type Field = keyof NewUser;

/** The refusals that are about one field, by error code. */
const REFUSED_FIELDS = new Map<unknown, Field>([
  ['username_taken', 'username'],
  ['username_deleted', 'username'],
  ['email_taken', 'email'],
  ['email_deleted', 'email'],
  ['role_unavailable', 'roleId'],
  ['role_needed', 'roleId'],
  ['own_role', 'roleId'],
  ['role_not_allowed', 'roleId'],
  ['role_fixed', 'roleId'],
  ['username_deleted_ask_admin', 'username'],
  ['email_deleted_ask_admin', 'email'],
  ['registration_required', 'registrationNo'],
]);

/** The values that stay taken by a deleted User. */
type Unique = 'username' | 'email';

/** The refusals that mean a deleted User has the value, and which value. */
const DELETED_HAS = new Map<unknown, Unique>([
  ['username_deleted', 'username'],
  ['email_deleted', 'email'],
]);

/** What is wrong with each field, and with the form as a whole. */
type Errors = Partial<Record<Field | 'logo' | 'form', string>>;

/** The User with that person's name as it now is, wherever they are named. */
function renamed(user: User, { id, name }: User): User {
  const { addedBy, lastUpdated } = user;
  return {
    ...user,
    addedBy: addedBy?.id === id ? { id, name } : addedBy,
    lastUpdated: lastUpdated?.by.id === id ? { ...lastUpdated, by: { id, name } } : lastUpdated,
  };
}

function errorsIn(error: HttpErrorResponse): Errors {
  const field = REFUSED_FIELDS.get(codeOf(error));
  if (field) return { [field]: messageFor(error) };
  const errors: Errors = {};
  for (const detail of detailsOf(error)) {
    // The first message for a field is the one to act on.
    errors[detail.field.replace('body.', '') as Field] ??= detail.message;
  }
  return Object.keys(errors).length ? errors : { form: messageFor(error) };
}

@Component({
  selector: 'app-users',
  templateUrl: './users.html',
  styleUrl: './users.scss',
})
export class Users {
  private readonly api = inject(ApiService);
  private readonly locale = inject(LOCALE_ID);
  private readonly injector = inject(Injector);
  private readonly host = inject(ElementRef);
  private readonly session = inject(CurrentSession);
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form');
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
  /** These two are in the Doctor details of the open form. */
  private readonly logo = viewChild<ElementRef<HTMLInputElement>>('logo');
  private readonly removeLogo = viewChild<ElementRef<HTMLInputElement>>('removeLogo');

  private readonly restoreForm = viewChild<ElementRef<HTMLFormElement>>('restoreForm');

  private readonly users = signal<User[]>([]);
  protected readonly listed = computed(() => this.users().filter((user) => !user.deleted));
  protected readonly deleted = computed(() => this.users().filter((user) => user.deleted));
  private readonly roles = signal<RoleChoice[]>([]);
  /** The Roles that can be given to a User. */
  protected readonly choices = computed(() => this.roles().filter((role) => !role.deleted));
  /** Whether a Doctor is signed in, who sees only Managers. */
  protected readonly asDoctor = computed(
    () => this.session.session()?.role?.builtIn === 'doctor',
  );
  /** Whether that leaves nobody to add: the built-in Manager Role is deleted. */
  protected readonly noManagerRole = computed(
    () =>
      this.asDoctor() && this.roles().some((role) => role.builtIn === 'manager' && role.deleted),
  );
  private readonly roleNames = computed(
    () => new Map(this.roles().map((role) => [role.id, role.name])),
  );
  /** What the form is for: a new User, or the one being edited. */
  private readonly target = signal<User | 'new' | null>(null);
  /** The open form. A list, so that each target gets a form of its own. */
  protected readonly forms = computed(() => {
    const target = this.target();
    return target ? [target] : [];
  });
  /** The Role picked in the open form. */
  protected readonly chosenRole = signal('');
  /** Whether that is the built-in Doctor Role. */
  protected readonly doctor = computed(() => this.isDoctor(this.chosenRole()));
  /** The deleted User being asked for a new Role, by id. */
  protected readonly restoring = signal<string | null>(null);
  private readonly restoreRole = signal('');
  protected readonly restoreAsDoctor = computed(() => this.isDoctor(this.restoreRole()));
  protected readonly restoreErrors = signal<Errors>({});
  /** The value a new User was refused for, because a deleted User has it. */
  private readonly takenByDeleted = signal<{ field: Unique; value: string } | null>(null);
  /** The deleted User to offer to restore instead of adding. */
  protected readonly offered = computed(() => {
    const taken = this.takenByDeleted();
    return (
      taken && this.deleted().find((user) => user[taken.field].toLowerCase() === taken.value)
    );
  });
  protected readonly adding = computed(() => this.target() === 'new');
  protected readonly saving = signal(false);
  protected readonly errors = signal<Errors>({});
  /** What was just done. */
  protected readonly done = signal<string | null>(null);
  /** The Edit button that opened the form, to give the focus back to. */
  private editButton: HTMLElement | null = null;
  /** The Users being disabled or enabled. */
  private readonly changingStatus = new Set<string>();
  /** The Users being deleted or restored. */
  private readonly deletingOrRestoring = new Set<string>();

  constructor() {
    this.loadUsers();
    this.loadRoles();
  }

  // A failure to load is shown by the pop-up notice.
  private loadUsers(): void {
    this.api
      .users()
      .subscribe({ next: ({ users }) => this.users.set(users), error: () => undefined });
  }

  private loadRoles(): void {
    this.api
      .userRoles()
      .subscribe({ next: ({ roles }) => this.roles.set(roles), error: () => undefined });
  }

  /** Whether this is the built-in Doctor Role, whatever it is called. */
  private isDoctor(roleId: string): boolean {
    return this.roles().find((role) => role.id === roleId)?.builtIn === 'doctor';
  }

  /** Whether the signed-in User may give someone this Role. */
  protected mayGive(role: RoleChoice): boolean {
    return !this.asDoctor() || role.builtIn === 'manager';
  }

  /** Whether the signed-in User may change this one: a Doctor only those they added. */
  protected mayChange(user: User): boolean {
    return !this.asDoctor() || user.addedBy?.id === this.session.session()?.id;
  }

  protected roleName(user: User): string {
    return this.roleNames().get(user.roleId ?? '') ?? '';
  }

  /** Whether these are the details of whoever is signed in. */
  protected own(user: User): boolean {
    return user.id === this.session.session()?.id;
  }

  /** Such as "29 Dec 2026, Dr Meera Shah". */
  protected lastUpdated({ lastUpdated }: User): string {
    if (!lastUpdated) return '—';
    return `${formatDate(lastUpdated.at, 'd MMM y', this.locale)}, ${lastUpdated.by.name}`;
  }

  protected logoUrl(user: User): string {
    return this.api.logoUrl(user);
  }

  /** Disables an active User, or enables a disabled one. Failures show in the pop-up notice. */
  protected toggleStatus(user: User): void {
    if (this.changingStatus.has(user.id)) return;
    this.changingStatus.add(user.id);
    this.done.set(null);
    const status = user.status === 'disabled' ? 'active' : 'disabled';
    this.api.setStatus(user.id, status).subscribe({
      next: (saved) => {
        this.changingStatus.delete(user.id);
        // Only what this changed: the answer's details may be older than a save's.
        const { status: savedStatus, lastUpdated } = saved;
        this.users.update((users) =>
          users.map((u) => (u.id === saved.id ? { ...u, status: savedStatus, lastUpdated } : u)),
        );
        this.done.set(`${saved.name} was ${status === 'disabled' ? 'disabled' : 'enabled'}.`);
      },
      error: () => this.changingStatus.delete(user.id),
    });
  }

  /** Deletes the User once that is confirmed. Failures show in the pop-up notice. */
  protected remove(user: User): void {
    if (this.deletingOrRestoring.has(user.id)) return;
    const question = `Delete ${user.name}? Their record is kept, and you can restore them.`;
    if (!window.confirm(question)) return;
    this.deletingOrRestoring.add(user.id);
    this.done.set(null);
    this.api.deleteUser(user.id).subscribe({
      next: (saved) => {
        this.deletingOrRestoring.delete(user.id);
        this.replace(saved);
        const target = this.target();
        if (target !== 'new' && target?.id === saved.id) this.target.set(null);
        this.done.set(`${saved.name} was deleted.`);
        // The button pressed goes with its User.
        this.afterRender(() => {
          if (document.activeElement !== document.body) return;
          // The Add user button is not there while adding.
          const open = this.form()?.nativeElement.querySelector('input');
          (this.opener()?.nativeElement ?? open)?.focus();
        });
      },
      error: () => this.deletingOrRestoring.delete(user.id),
    });
  }

  protected restoreWithRole(event: Event, user: User): void {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.target as HTMLFormElement));
    this.restoreErrors.set({});
    this.restore(user, fields as unknown as RestoreChoice);
  }

  protected chooseRestoreRole(roleId: string): void {
    this.restoreRole.set(roleId);
  }

  protected cancelRestore(button: HTMLElement): void {
    this.restoring.set(null);
    this.afterRender(() => button.focus());
  }

  /**
   * Brings the User back. If their Role has been deleted, asks for a new one,
   * which is then given as `choice`.
   */
  protected restore(user: User, choice?: RestoreChoice): void {
    // Already asked: what was picked is left as it is.
    if (!choice && this.restoring() === user.id) return this.focusRestoreRole();
    if (this.deletingOrRestoring.has(user.id)) return;
    this.deletingOrRestoring.add(user.id);
    this.done.set(null);
    this.api.restoreUser(user.id, choice).subscribe({
      next: (saved) => {
        this.deletingOrRestoring.delete(user.id);
        // The form offering this is for someone who is not to be added after all.
        if (this.offered()?.id === saved.id) this.target.set(null);
        this.replace(saved);
        if (this.restoring() === saved.id) this.restoring.set(null);
        this.done.set(`${saved.name} was restored.`);
        this.afterRender(() => this.editButtonOf(saved)?.focus());
      },
      error: (error: HttpErrorResponse) => {
        this.deletingOrRestoring.delete(user.id);
        // It has been deleted since the Roles were read.
        if (codeOf(error) === 'manager_deleted') this.loadRoles();
        if (!choice && codeOf(error) === 'role_needed') this.askForRole(user);
        else if (choice) {
          if (codeOf(error) === 'role_unavailable') {
            this.restoreRole.set('');
            this.loadRoles();
          }
          this.showRestoreErrors(errorsIn(error));
        }
      },
    });
  }

  private askForRole(user: User): void {
    // The Roles here may be from before theirs was deleted.
    this.loadRoles();
    if (this.offered()?.id === user.id) this.target.set(null);
    this.restoreRole.set('');
    this.restoreErrors.set({});
    this.restoring.set(user.id);
    this.focusRestoreRole();
  }

  private focusRestoreRole(): void {
    this.afterRender(() => this.restoreForm()?.nativeElement.querySelector('select')?.focus());
  }

  private showRestoreErrors(errors: Errors): void {
    this.restoreErrors.set(errors);
    this.afterRender(() =>
      this.restoreForm()?.nativeElement.querySelector<HTMLElement>('[aria-invalid]')?.focus(),
    );
  }

  private editButtonOf(user: User): HTMLElement | null {
    const host = this.host.nativeElement as HTMLElement;
    return host.querySelector(`[data-edit="${user.id}"]`);
  }

  protected add(): void {
    this.editButton = null;
    this.show('new');
  }

  protected edit(user: User, button: HTMLElement): void {
    this.editButton = button;
    this.show(user);
  }

  private show(target: User | 'new'): void {
    this.errors.set({});
    this.takenByDeleted.set(null);
    this.done.set(null);
    // A form that is already open keeps what was picked in it.
    if (target !== this.target()) {
      this.chosenRole.set(target === 'new' ? '' : (target.roleId ?? ''));
    }
    this.target.set(target);
    this.afterRender(() => this.form()?.nativeElement.querySelector('input')?.focus());
  }

  protected close(): void {
    const wasNew = this.adding();
    this.target.set(null);
    this.afterRender(() =>
      // A User just added has no Edit button that opened their form.
      ((!wasNew && this.editButton) || this.opener()?.nativeElement)?.focus(),
    );
  }

  protected save(event: Event): void {
    event.preventDefault();
    const target = this.target();
    if (this.saving() || !target) return;
    this.saving.set(true);
    this.errors.set({});
    this.takenByDeleted.set(null);
    // Read now: the form may have changed by the time the details are saved.
    const logoChange = this.logoChange();
    const fields = Object.fromEntries(new FormData(event.target as HTMLFormElement));
    const request =
      target === 'new'
        ? this.api.addUser(fields as NewUser)
        : // A Role that cannot be changed is not in the form's data.
          this.api.editUser(target.id, { roleId: target.roleId, ...fields } as UserDetails);
    request.subscribe({
      next: (user) => {
        this.applySaved(target, user);
        if (logoChange) this.saveLogo(user, logoChange(user.id));
        else this.finish();
      },
      error: (error: HttpErrorResponse) => {
        if (target === 'new') this.offerRestore(codeOf(error), fields as NewUser);
        // It has been deleted since the Roles were read.
        if (codeOf(error) === 'manager_deleted') this.loadRoles();
        this.refuse(errorsIn(error));
      },
    });
  }

  /** The offer to restore is for the value as refused, so changing it ends that. */
  protected typed(event: Event): void {
    const { name } = event.target as HTMLInputElement;
    if (name === this.takenByDeleted()?.field) this.takenByDeleted.set(null);
  }

  /** If a new User was refused because a deleted User has a value, offers that one. */
  private offerRestore(code: unknown, fields: NewUser): void {
    const field = DELETED_HAS.get(code);
    if (!field) return;
    this.takenByDeleted.set({ field, value: fields[field].trim().toLowerCase() });
    // They may have been deleted since the list was read.
    if (!this.offered()) this.loadUsers();
  }

  /** The request that makes the logo what the form says, if it says to change it. */
  private logoChange(): ((userId: string) => Observable<User>) | null {
    if (!this.doctor()) return null;
    const file = this.logo()?.nativeElement.files?.[0];
    if (file) return (userId) => this.api.uploadLogo(userId, file);
    if (this.removeLogo()?.nativeElement.checked) return (userId) => this.api.removeLogo(userId);
    return null;
  }

  /** The details are saved by now, so a refusal leaves the form editing them. */
  private saveLogo(user: User, change: Observable<User>): void {
    change.subscribe({
      next: (saved) => {
        this.replace(saved);
        this.finish();
      },
      error: (error: HttpErrorResponse) => {
        // The form shows what was saved, and saving again does not add the User twice.
        this.target.set(user);
        this.refuse({ logo: messageFor(error) });
      },
    });
  }

  private finish(): void {
    this.saving.set(false);
    this.close();
  }

  private refuse(errors: Errors): void {
    this.saving.set(false);
    this.errors.set(errors);
    this.afterRender(() =>
      this.form()?.nativeElement.querySelector<HTMLElement>('[aria-invalid]')?.focus(),
    );
  }

  private replace(saved: User): void {
    this.users.update((users) =>
      users.map((user) => (user.id === saved.id ? saved : renamed(user, saved))),
    );
  }

  /** Puts the saved User in the list, and says so. */
  private applySaved(target: User | 'new', saved: User): void {
    if (target === 'new') {
      this.users.update((users) => [...users, saved]);
      this.done.set(`${saved.name} was added.`);
      return;
    }
    this.replace(saved);
    this.done.set(`${saved.name} was saved.`);
  }

  private afterRender(act: () => void): void {
    afterNextRender(act, { injector: this.injector });
  }
}
