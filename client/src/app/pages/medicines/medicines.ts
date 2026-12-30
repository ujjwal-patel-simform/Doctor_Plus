import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ApiService, Medicine, MedicineCategory, MedicineList } from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { MedicineForm } from './medicine-form';

const byText = (a: string, b: string) => a.localeCompare(b);

/** The number a Strength starts with, such as 1000 for "1,000 mg". Without one, -1. */
function amount(strength: string): number {
  const value = parseFloat(strength.replace(/(\d),(?=\d{3})/g, '$1'));
  return Number.isNaN(value) ? -1 : value;
}

/** By name, then Strength in number order, so that 50 mg comes before 500 mg. */
const byNameThenStrength = (a: Medicine, b: Medicine) =>
  byText(a.name, b.name) ||
  amount(a.strength) - amount(b.strength) ||
  a.strength.localeCompare(b.strength, undefined, { numeric: true });

/** Each value used once, blanks left out. */
const used = (values: string[]) => [...new Set(values.filter(Boolean))].sort(byText);

@Component({
  selector: 'app-medicines',
  imports: [MedicineForm],
  templateUrl: './medicines.html',
  styleUrl: './medicines.scss',
})
export class Medicines {
  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly session = inject(CurrentSession);
  private readonly host = inject(ElementRef);

  /** Null until the list has been read, so that it is not called empty before then. */
  protected readonly list = signal<MedicineList | null>(null);
  /** The categories that are not deleted, each with its Medicines that are not. */
  protected readonly tree = computed(() => {
    const { categories, medicines } = this.list() ?? { categories: [], medicines: [] };
    return categories
      .filter((category) => !category.deleted)
      .sort((a, b) => byText(a.name, b.name))
      .map((category) => ({
        ...category,
        medicines: medicines
          .filter((medicine) => medicine.categoryId === category.id && !medicine.deleted)
          .sort(byNameThenStrength),
      }));
  });
  /** What the add popup suggests. */
  protected readonly suggestions = computed(() => {
    const medicines = this.list()?.medicines ?? [];
    return {
      categories: this.tree().map((category) => category.name),
      forms: used(medicines.map((medicine) => medicine.form)),
      drugClasses: used(medicines.map((medicine) => medicine.drugClass)),
    };
  });
  /** The ids of the categories that are open. All start closed. */
  private readonly opened = signal<ReadonlySet<string>>(new Set());
  protected readonly mayAdd = computed(
    () => !!this.session.session()?.rights['medicine-master'].includes('add'),
  );
  protected readonly adding = signal(false);
  /** What was just done. */
  protected readonly done = signal<string | null>(null);

  constructor() {
    // A failure to load is shown by the pop-up notice.
    this.api.medicines().subscribe({ next: (list) => this.list.set(list), error: () => undefined });
  }

  protected isOpen(id: string): boolean {
    return this.opened().has(id);
  }

  protected toggle(id: string): void {
    this.opened.update((opened) => {
      const next = new Set(opened);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected add(): void {
    this.done.set(null);
    this.adding.set(true);
  }

  protected added({ medicine, category }: { medicine: Medicine; category: MedicineCategory }) {
    this.list.update((list) => ({
      categories: [...(list?.categories ?? []).filter((c) => c.id !== category.id), category],
      medicines: [...(list?.medicines ?? []), medicine],
    }));
    this.done.set(`${medicine.name} was added.`);
  }

  /** Closes the popup, and gives the focus back to the button that opened it. */
  protected close(): void {
    this.adding.set(false);
    const host = this.host.nativeElement as HTMLElement;
    afterNextRender(() => host.querySelector<HTMLElement>('[data-add]')?.focus(), {
      injector: this.injector,
    });
  }
}
