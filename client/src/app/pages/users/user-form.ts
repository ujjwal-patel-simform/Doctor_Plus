import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService, NewUser, RoleChoice, User, UserDetails } from '../../core/api.service';
import { codeOf, messageFor } from '../../core/error.interceptor';
import { Errors, errorsIn } from './errors';

/** The values that stay taken by a deleted User. */
type Unique = 'username' | 'email';

/** The refusals that mean a deleted User has the value, and which value. */
const DELETED_HAS = new Map<unknown, Unique>([
  ['username_deleted', 'username'],
  ['email_deleted', 'email'],
]);

/** The popup that adds a User, or edits one. */
@Component({
  selector: 'app-user-form',
  templateUrl: './user-form.html',
  styleUrl: './user-form.scss',
})
export class UserForm {
  /** The User to edit, or null to add one. */
  readonly user = input.required<User | null>();
  /** The Roles that can be given to a User. */
  readonly roles = input.required<RoleChoice[]>();
  readonly deleted = input.required<User[]>();
  /** Whether a Doctor is signed in, who may give only the Manager Role. */
  readonly asDoctor = input.required<boolean>();
  /** The id of whoever is signed in. */
  readonly ownId = input.required<string | undefined>();

  readonly added = output<User>();
  readonly saved = output<User>();
  readonly logoSaved = output<User>();
  /** A deleted User is to be restored instead of adding one. */
  readonly restore = output<User>();
  readonly rolesStale = output<void>();
  readonly usersStale = output<void>();
  readonly closed = output<void>();

  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form');
  /** These two are in the Doctor details. */
  private readonly logo = viewChild<ElementRef<HTMLInputElement>>('logo');
  private readonly removeLogo = viewChild<ElementRef<HTMLInputElement>>('removeLogo');

  /** What the form is for. A new User becomes one being edited once they are added. */
  private readonly target = linkedSignal<User | 'new'>(() => this.user() ?? 'new');
  /** A list, so that each target gets a form of its own. */
  protected readonly targets = computed(() => [this.target()]);
  /** The Role picked in the form. */
  protected readonly chosenRole = linkedSignal(() => this.user()?.roleId ?? '');
  /** Whether that is the built-in Doctor Role, whatever it is called. */
  protected readonly doctor = computed(
    () => this.roles().find((role) => role.id === this.chosenRole())?.builtIn === 'doctor',
  );
  /** The value a new User was refused for, because a deleted User has it. */
  private readonly takenByDeleted = signal<{ field: Unique; value: string } | null>(null);
  /** The deleted User to offer to restore instead of adding. */
  protected readonly offered = computed(() => {
    const taken = this.takenByDeleted();
    return (
      taken && this.deleted().find((user) => user[taken.field].toLowerCase() === taken.value)
    );
  });
  protected readonly saving = signal(false);
  protected readonly errors = signal<Errors>({});

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.form()?.nativeElement.querySelector('input')?.focus();
    });
  }

  /** Whether the signed-in User may give someone this Role. */
  protected mayGive(role: RoleChoice): boolean {
    return !this.asDoctor() || role.builtIn === 'manager';
  }

  /** Whether these are the details of whoever is signed in. */
  protected own(user: User): boolean {
    return user.id === this.ownId();
  }

  protected logoUrl(user: User): string {
    return this.api.logoUrl(user);
  }

  /** Closes the popup, unless a save is still running. */
  protected close(): void {
    if (!this.saving()) this.closed.emit();
  }

  /** Shows what is wrong, and moves to the first field that is. */
  refuse(errors: Errors): void {
    this.saving.set(false);
    this.errors.set(errors);
    this.afterRender(() =>
      this.form()?.nativeElement.querySelector<HTMLElement>('[aria-invalid]')?.focus(),
    );
  }

  protected save(event: Event): void {
    event.preventDefault();
    const target = this.target();
    if (this.saving()) return;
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
        (target === 'new' ? this.added : this.saved).emit(user);
        if (logoChange) this.saveLogo(user, logoChange(user.id));
        else this.finish();
      },
      error: (error: HttpErrorResponse) => {
        if (target === 'new') this.offerRestore(codeOf(error), fields as NewUser);
        // It has been deleted since the Roles were read.
        if (codeOf(error) === 'manager_deleted') this.rolesStale.emit();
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
    if (!this.offered()) this.usersStale.emit();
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
        this.logoSaved.emit(saved);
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
    this.closed.emit();
  }

  private afterRender(act: () => void): void {
    afterNextRender(act, { injector: this.injector });
  }
}
