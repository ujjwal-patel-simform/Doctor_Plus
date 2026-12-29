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
import { ApiService, NewUser, Role, User } from '../../core/api.service';
import { codeOf, detailsOf, messageFor } from '../../core/error.interceptor';

type Field = keyof NewUser;

/** The refusals that are about one field, by error code. */
const REFUSED_FIELDS = new Map<unknown, Field>([
  ['username_taken', 'username'],
  ['email_taken', 'email'],
  ['role_unavailable', 'roleId'],
]);

/** What is wrong with each field, and with the form as a whole. */
type Errors = Partial<Record<Field | 'form', string>>;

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
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form');
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');

  protected readonly users = signal<User[]>([]);
  private readonly roles = signal<Role[]>([]);
  /** The Roles that can be given to a User. */
  protected readonly choices = computed(() => this.roles().filter((role) => !role.deleted));
  private readonly roleNames = computed(
    () => new Map(this.roles().map((role) => [role.id, role.name])),
  );
  protected readonly adding = signal(false);
  protected readonly saving = signal(false);
  protected readonly errors = signal<Errors>({});
  /** The name of the User just added. */
  protected readonly added = signal<string | null>(null);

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

  protected open(): void {
    this.errors.set({});
    this.added.set(null);
    this.adding.set(true);
    this.afterRender(() => this.form()?.nativeElement.querySelector('input')?.focus());
  }

  protected close(): void {
    this.adding.set(false);
    this.afterRender(() => this.opener()?.nativeElement.focus());
  }

  protected save(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    this.saving.set(true);
    this.errors.set({});
    const fields = new FormData(event.target as HTMLFormElement);
    this.api.addUser(Object.fromEntries(fields) as NewUser).subscribe({
      next: (user) => {
        this.saving.set(false);
        this.users.update((users) => [...users, user]);
        this.added.set(user.name);
        this.close();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.errors.set(errorsIn(error));
        this.afterRender(() =>
          this.form()?.nativeElement.querySelector<HTMLElement>('[aria-invalid]')?.focus(),
        );
      },
    });
  }

  private afterRender(act: () => void): void {
    afterNextRender(act, { injector: this.injector });
  }
}
