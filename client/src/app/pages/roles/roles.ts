import { Component, ElementRef, computed, inject, signal, viewChildren } from '@angular/core';
import { ACTIONS, ApiService, MODULES, Module, Role } from '../../core/api.service';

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
    inject(ApiService)
      .roles()
      .subscribe({ next: ({ roles }) => this.roles.set(roles), error: () => undefined });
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
