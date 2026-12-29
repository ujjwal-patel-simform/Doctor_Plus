import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService, NewUser, Role, User, UserDetails } from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { codeOf, detailsOf, messageFor } from '../../core/error.interceptor';

type Field = keyof NewUser;

/** The refusals that are about one field, by error code. */
const REFUSED_FIELDS = new Map<unknown, Field>([
  ['username_taken', 'username'],
  ['email_taken', 'email'],
  ['role_unavailable', 'roleId'],
  ['own_role', 'roleId'],
  ['registration_required', 'registrationNo'],
]);

/** What is wrong with each field, and with the form as a whole. */
type Errors = Partial<Record<Field | 'logo' | 'form', string>>;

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
  private readonly injector = inject(Injector);
  private readonly current = inject(CurrentSession);
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form');
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
  /** These two are in the Doctor details of the open form. */
  private readonly logo = viewChild<ElementRef<HTMLInputElement>>('logo');
  private readonly removeLogo = viewChild<ElementRef<HTMLInputElement>>('removeLogo');

  protected readonly users = signal<User[]>([]);
  private readonly roles = signal<Role[]>([]);
  /** The Roles that can be given to a User. */
  protected readonly choices = computed(() => this.roles().filter((role) => !role.deleted));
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
  /** Whether that is the built-in Doctor Role, whatever it is called. */
  protected readonly doctor = computed(
    () => this.roles().find((role) => role.id === this.chosenRole())?.builtIn === 'doctor',
  );
  protected readonly adding = computed(() => this.target() === 'new');
  protected readonly saving = signal(false);
  protected readonly errors = signal<Errors>({});
  /** What was just done. */
  protected readonly done = signal<string | null>(null);
  /** The Edit button that opened the form, to give the focus back to. */
  private editButton: HTMLElement | null = null;
  /** The Users being disabled or enabled. */
  private readonly changingStatus = new Set<string>();

  constructor() {
    // A failure is shown by the pop-up notice.
    this.api
      .users()
      .subscribe({ next: ({ users }) => this.users.set(users), error: () => undefined });
    this.api
      .roles()
      .subscribe({ next: ({ roles }) => this.roles.set(roles), error: () => undefined });
  }

  protected roleName(user: User): string {
    return this.roleNames().get(user.roleId ?? '') ?? '';
  }

  /** Whether these are the details of whoever is signed in. */
  protected own(user: User): boolean {
    return user.id === this.current.session()?.id;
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
        // Only the status: the answer's details may be older than a save's.
        this.users.update((users) =>
          users.map((u) => (u.id === saved.id ? { ...u, status: saved.status } : u)),
        );
        this.done.set(`${saved.name} was ${status === 'disabled' ? 'disabled' : 'enabled'}.`);
      },
      error: () => this.changingStatus.delete(user.id),
    });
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
      error: (error: HttpErrorResponse) => this.refuse(errorsIn(error)),
    });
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
    this.users.update((users) => users.map((user) => (user.id === saved.id ? saved : user)));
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
