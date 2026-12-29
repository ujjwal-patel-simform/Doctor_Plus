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
import { ApiService, RestoreChoice, RoleChoice, User } from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { codeOf, messageFor } from '../../core/error.interceptor';
import { Errors, errorsIn } from './errors';
import { UserForm } from './user-form';

/** The User with that person's name as it now is, wherever they are named. */
function renamed(user: User, { id, name }: User): User {
  const { addedBy, lastUpdated } = user;
  return {
    ...user,
    addedBy: addedBy?.id === id ? { id, name } : addedBy,
    lastUpdated: lastUpdated?.by.id === id ? { ...lastUpdated, by: { id, name } } : lastUpdated,
  };
}

@Component({
  selector: 'app-users',
  imports: [UserForm],
  templateUrl: './users.html',
  styleUrl: './users.scss',
})
export class Users {
  private readonly api = inject(ApiService);
  private readonly locale = inject(LOCALE_ID);
  private readonly injector = inject(Injector);
  private readonly host = inject(ElementRef);
  protected readonly session = inject(CurrentSession);
  private readonly form = viewChild(UserForm);
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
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
  /** What the popup is for: a new User, or the one being edited. Null while it is closed. */
  protected readonly target = signal<User | 'new' | null>(null);
  /** The deleted User being asked for a new Role, by id. */
  protected readonly restoring = signal<string | null>(null);
  private readonly restoreRole = signal('');
  protected readonly restoreAsDoctor = computed(() => this.isDoctor(this.restoreRole()));
  protected readonly restoreErrors = signal<Errors>({});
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
  protected loadUsers(): void {
    this.api
      .users()
      .subscribe({ next: ({ users }) => this.users.set(users), error: () => undefined });
  }

  protected loadRoles(): void {
    this.api
      .userRoles()
      .subscribe({ next: ({ roles }) => this.roles.set(roles), error: () => undefined });
  }

  /** Whether this is the built-in Doctor Role, whatever it is called. */
  private isDoctor(roleId: string): boolean {
    return this.roles().find((role) => role.id === roleId)?.builtIn === 'doctor';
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
        this.done.set(`${saved.name} was deleted.`);
        // The button pressed goes with its User.
        this.afterRender(() => {
          if (document.activeElement === document.body) this.opener()?.nativeElement.focus();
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
        // Restored from the popup: that User is not to be added after all.
        if (this.target() === 'new') this.target.set(null);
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
        } else {
          // The pop-up notice is behind the popup, if that is open.
          this.form()?.refuse({ form: messageFor(error) });
        }
      },
    });
  }

  private askForRole(user: User): void {
    // The Roles here may be from before theirs was deleted.
    this.loadRoles();
    this.target.set(null);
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
    this.done.set(null);
    this.target.set(target);
  }

  protected close(): void {
    const wasNew = this.target() === 'new';
    this.target.set(null);
    this.afterRender(() =>
      // A User just added has no Edit button that opened their form.
      ((!wasNew && this.editButton) || this.opener()?.nativeElement)?.focus(),
    );
  }

  protected replace(saved: User): void {
    this.users.update((users) =>
      users.map((user) => (user.id === saved.id ? saved : renamed(user, saved))),
    );
  }

  protected added(user: User): void {
    this.users.update((users) => [...users, user]);
    this.done.set(`${user.name} was added.`);
  }

  protected saved(user: User): void {
    this.replace(user);
    this.done.set(`${user.name} was saved.`);
  }

  private afterRender(act: () => void): void {
    afterNextRender(act, { injector: this.injector });
  }
}
