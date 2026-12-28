import { Component, ElementRef, computed, inject, signal, viewChildren } from '@angular/core';
import { ACTIONS, Action, ApiService, MODULES, Module, Role } from '../../core/api.service';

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

  protected readonly tabs = computed(() => this.roles().filter((role) => !role.deleted));
  protected readonly selected = computed(
    () => this.tabs().find((role) => role.id === this.chosen()) ?? this.tabs()[0],
  );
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
  }

  /** Arrow keys, Home and End move between tabs, and open the one they reach. */
  protected move(event: KeyboardEvent, from: number): void {
    const count = this.tabs().length;
    const to = new Map([
      ['ArrowRight', (from + 1) % count],
      ['ArrowLeft', (from - 1 + count) % count],
      ['Home', 0],
      ['End', count - 1],
    ]).get(event.key);
    if (to === undefined) return;
    event.preventDefault();
    this.select(this.tabs()[to]!);
    this.tabButtons()[to]!.nativeElement.focus();
  }
}
