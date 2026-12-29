import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { ACTIONS, Action, ApiService, MODULES, Module, Role } from '../../core/api.service';
import { detailsOf, messageFor } from '../../core/error.interceptor';

const LABELS: Record<Module, string> = {
  dashboard: 'Dashboard',
  'todays-queue': 'Today’s queue',
  patients: 'Patients',
  prescriptions: 'Prescriptions',
  receipts: 'Receipts',
  'patient-reports': 'Patient reports',
  'all-records': 'All records',
  'medicine-master': 'Medicine master',
  'disease-master': 'Disease master',
  'report-master': 'Report master',
};

/** A refused name says what is wrong with it in its first detail. */
const reason = (error: HttpErrorResponse) => detailsOf(error)[0]?.message ?? messageFor(error);

@Component({
  selector: 'app-roles',
  templateUrl: './roles.html',
  styleUrl: './roles.scss',
})
export class Roles {
  private readonly api = inject(ApiService);
  /** Rows being saved, as last ticked. A row is its Role's id and its Module. */
  private readonly unsaved = signal<Partial<Record<string, Action[]>>>({});
  private readonly roles = signal<Role[]>([]);
  private readonly chosen = signal<string | null>(null);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  private saving = { add: false, rename: false };
  /** The Roles being deleted or restored. */
  private readonly deletingOrRestoring = new Set<string>();
  private readonly injector = inject(Injector);

  protected readonly addError = signal<string | null>(null);
  private readonly renameError = signal<{ roleId: string; message: string } | null>(null);
  protected readonly tabs = computed(() => this.roles().filter((role) => !role.deleted));
  protected readonly deleted = computed(() => this.roles().filter((role) => role.deleted));
  protected readonly selected = computed(
    () => this.tabs().find((role) => role.id === this.chosen()) ?? this.tabs()[0],
  );
  /** Why the open tab's Role was not renamed. */
  protected readonly nameError = computed(() => {
    const error = this.renameError();
    return error && error.roleId === this.selected()?.id ? error.message : null;
  });
  protected readonly modules = MODULES.map((id) => ({ id, label: LABELS[id] }));
  protected readonly actions = ACTIONS.map((id) => ({
    id,
    label: id.charAt(0).toUpperCase() + id.slice(1),
  }));

  constructor() {
    // A failure is shown by the pop-up notice.
    this.api
      .roles()
      .subscribe({ next: ({ roles }) => this.roles.set(roles), error: () => undefined });
  }

  /** The row's ticks as the boxes show them. */
  protected row(role: Role, module: Module): Action[] {
    return this.unsaved()[`${role.id}/${module}`] ?? role.rights[module] ?? [];
  }

  /** Only a Doctor writes prescriptions, so those boxes cannot be ticked elsewhere. */
  protected unavailable(role: Role, module: Module, action: Action): boolean {
    return module === 'prescriptions' && action !== 'view' && role.builtIn !== 'doctor';
  }

  /** Saves at once. Add, Edit and Delete include View; without View there is nothing. */
  protected tick(role: Role, module: Module, action: Action, checked: boolean): void {
    const row = this.row(role, module);
    const next =
      action === 'view' && !checked
        ? []
        : ACTIONS.filter((a) =>
            a === action ? checked : row.includes(a) || (a === 'view' && checked),
          );
    const key = `${role.id}/${module}`;
    const saving = !!this.unsaved()[key];
    this.unsaved.update((rows) => ({ ...rows, [key]: next }));
    if (!saving) this.save(role.id, module, next);
  }

  /**
   * One save at a time for each row, so that an older one cannot arrive last.
   * Ticks made meanwhile are sent together when it returns.
   */
  private save(roleId: string, module: Module, sent: Action[]): void {
    const key = `${roleId}/${module}`;
    const done = () => this.unsaved.update((rows) => ({ ...rows, [key]: undefined }));
    this.api.setRights(roleId, module, sent).subscribe({
      next: (saved) => {
        // Only this row: the answer may be older than another row's.
        this.roles.update((roles) =>
          roles.map((role) =>
            role.id === roleId
              ? { ...role, rights: { ...role.rights, [module]: saved.rights[module] } }
              : role,
          ),
        );
        const latest = this.unsaved()[key]!;
        if (latest === sent) done();
        else this.save(roleId, module, latest);
      },
      // The pop-up notice says why, and the boxes go back to what is saved.
      error: done,
    });
  }

  protected select(role: Role): void {
    this.chosen.set(role.id);
    this.renameError.set(null);
  }

  /** Adds a Role and opens its tab. */
  protected add(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    if (this.saving.add) return;
    this.saving.add = true;
    this.addError.set(null);
    this.api.addRole(input.value).subscribe({
      next: (role) => {
        this.saving.add = false;
        input.value = '';
        this.roles.update((roles) => [...roles, role]);
        this.select(role);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.add = false;
        this.addError.set(reason(error));
      },
    });
  }

  protected rename(event: Event, role: Role, input: HTMLInputElement): void {
    event.preventDefault();
    if (this.saving.rename) return;
    this.saving.rename = true;
    this.renameError.set(null);
    this.api.renameRole(role.id, input.value).subscribe({
      next: ({ name }) => {
        this.saving.rename = false;
        // Only the name: the answer's rights may be older than a tick's.
        this.roles.update((roles) => roles.map((r) => (r.id === role.id ? { ...r, name } : r)));
        // The binding leaves typed spaces in place when the name is unchanged.
        if (this.selected()?.id === role.id) input.value = name;
      },
      error: (error: HttpErrorResponse) => {
        this.saving.rename = false;
        this.renameError.set({ roleId: role.id, message: reason(error) });
      },
    });
  }

  /** A tick still on its way would be lost if its Role were deleted first. */
  protected savingTicks(role: Role): boolean {
    return Object.entries(this.unsaved()).some(
      ([key, row]) => row && key.startsWith(`${role.id}/`),
    );
  }

  /** Deletes the Role once Admin confirms. Failures show in the pop-up notice. */
  protected remove(role: Role): void {
    if (this.deletingOrRestoring.has(role.id)) return;
    const question = `Delete the Role “${role.name}”? Its name and ticks are kept, and you can restore it.`;
    if (!window.confirm(question)) return;
    this.deletingOrRestoring.add(role.id);
    this.api.deleteRole(role.id).subscribe({
      next: () => {
        this.deletingOrRestoring.delete(role.id);
        // Only the flag: the answer's rights may be older than a tick's.
        this.roles.update((roles) =>
          roles.map((r) => (r.id === role.id ? { ...r, deleted: true } : r)),
        );
        if (this.chosen() === role.id) this.chosen.set(null);
        this.keepFocus();
      },
      error: () => this.deletingOrRestoring.delete(role.id),
    });
  }

  /** Brings the Role back and opens its tab. */
  protected restore(role: Role): void {
    if (this.deletingOrRestoring.has(role.id)) return;
    this.deletingOrRestoring.add(role.id);
    this.api.restoreRole(role.id).subscribe({
      next: (restored) => {
        this.deletingOrRestoring.delete(role.id);
        this.roles.update((roles) => roles.map((r) => (r.id === role.id ? restored : r)));
        this.select(restored);
        this.keepFocus();
      },
      error: () => this.deletingOrRestoring.delete(role.id),
    });
  }

  /** The button pressed goes with its Role, so the focus it had moves to the open tab. */
  private keepFocus(): void {
    afterNextRender(
      () => {
        if (document.activeElement !== document.body) return;
        const open = this.tabs().findIndex((role) => role.id === this.selected()?.id);
        this.tabButtons()[open]?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /** Arrow keys, Home and End move between tabs, and open the one they reach. */
  protected move(event: KeyboardEvent, from: number): void {
    const count = this.tabs().length;
    const to = new Map([
      ['ArrowRight', (from + 1) % count],
      ['ArrowLeft', (from - 1 + count) % count],
      // The list runs downwards on a wide screen.
      ['ArrowDown', (from + 1) % count],
      ['ArrowUp', (from - 1 + count) % count],
      ['Home', 0],
      ['End', count - 1],
    ]).get(event.key);
    if (to === undefined) return;
    event.preventDefault();
    this.select(this.tabs()[to]!);
    this.tabButtons()[to]!.nativeElement.focus();
  }
}
