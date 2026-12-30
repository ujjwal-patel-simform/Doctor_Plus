import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  Action,
  ApiService,
  Medicine,
  MedicineCategory,
  MedicineList,
  SavedMedicine,
} from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { Confirm, Confirmable, Confirmation } from '../../shared/confirm/confirm';
import { CategoryForm } from './category-form';
import { EditTarget, MedicineForm } from './medicine-form';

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

/** A Medicine told apart from every other: its name, Strength and Form. */
const fullName = ({ name, strength, form }: Medicine) =>
  [name, strength, form].filter(Boolean).join(' ');

/** The Medicine about to be deleted or restored. */
interface Question extends Confirmation<SavedMedicine> {
  action: Confirmable;
  medicine: Medicine;
}

@Component({
  selector: 'app-medicines',
  imports: [CategoryForm, Confirm, MedicineForm],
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
  /** The deleted Medicines, each with the name of its category. */
  protected readonly deleted = computed(() => {
    const { categories, medicines } = this.list() ?? { categories: [], medicines: [] };
    return medicines
      .filter((medicine) => medicine.deleted)
      .sort(byNameThenStrength)
      .map((medicine) => ({
        medicine,
        name: fullName(medicine),
        category: categories.find((category) => category.id === medicine.categoryId)?.name ?? '',
      }));
  });
  /** Whether the Deleted items are shown. */
  protected readonly showDeleted = signal(false);
  protected readonly search = signal('');
  private readonly sought = computed(() => this.search().trim().toLowerCase());
  /**
   * The tree as the search leaves it: a matching category with all its
   * Medicines, any other with those that match, or not at all without one.
   * `total` counts its Medicines, whether shown or not.
   */
  protected readonly shown = computed(() => {
    const sought = this.sought();
    const matches = (...values: string[]) =>
      values.some((value) => value.toLowerCase().includes(sought));
    return this.tree().flatMap((category) => {
      const total = category.medicines.length;
      if (matches(category.name)) return [{ ...category, total }];
      const medicines = category.medicines.filter(({ name, strength, form, drugClass }) =>
        matches(name, strength, form, drugClass),
      );
      return medicines.length ? [{ ...category, medicines, total }] : [];
    });
  });
  /** What the medicine popup suggests. */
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
  /** The ids of those closed during this search, which otherwise has all open. */
  private readonly shut = signal<ReadonlySet<string>>(new Set());
  protected readonly mayAdd = computed(() => this.may('add'));
  protected readonly mayEdit = computed(() => this.may('edit'));
  protected readonly mayDelete = computed(() => this.may('delete'));
  /** What is being confirmed. Null while that popup is closed. */
  protected readonly question = signal<Question | null>(null);
  protected readonly fullName = fullName;
  /**
   * What the medicine popup is for: a new Medicine, or the one being edited.
   * Null while it is closed.
   */
  protected readonly medicineTarget = signal<EditTarget | 'new' | null>(null);
  /** What the category popup is for. Null while it is closed. */
  protected readonly categoryTarget = signal<MedicineCategory | 'new' | null>(null);
  /** What was just done. */
  protected readonly done = signal<string | null>(null);

  private may(action: Action): boolean {
    return !!this.session.session()?.rights['medicine-master'].includes(action);
  }

  constructor() {
    this.load();
  }

  protected load(): void {
    // A failure to load is shown by the pop-up notice.
    this.api.medicines().subscribe({ next: (list) => this.list.set(list), error: () => undefined });
  }

  protected searchFor(value: string): void {
    this.search.set(value);
    this.shut.set(new Set());
  }

  protected isOpen(id: string): boolean {
    return this.sought() ? !this.shut().has(id) : this.opened().has(id);
  }

  /** While searching, what was open before is left as it was. */
  protected toggle(id: string): void {
    (this.sought() ? this.shut : this.opened).update((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** Adds a Medicine, or edits the one given. */
  protected openMedicineForm(target: EditTarget | 'new'): void {
    this.done.set(null);
    this.medicineTarget.set(target);
  }

  protected medicineSaved(saved: SavedMedicine, what: 'added' | 'saved'): void {
    this.keepMedicine(saved);
    this.done.set(`${saved.medicine.name} was ${what}.`);
  }

  protected ask(action: Confirmable, medicine: Medicine, category: string): void {
    this.done.set(null);
    const { id } = medicine;
    const name = fullName(medicine);
    this.question.set(
      action === 'delete'
        ? {
            action,
            medicine,
            heading: 'Delete medicine',
            text: `Delete ${name}? Its record is kept, and it can be restored.`,
            request: () => this.api.deleteMedicine(id),
          }
        : {
            action,
            medicine,
            heading: 'Restore medicine',
            text: `Restore ${name}? It returns to ${category} with the details and status it had.`,
            request: () => this.api.restoreMedicine(id),
          },
    );
  }

  protected confirmed(saved: SavedMedicine): void {
    this.keepMedicine(saved);
    const { medicine } = saved;
    // So that a restored Medicine can be seen, and take the focus.
    if (!medicine.deleted) this.openCategory(medicine.categoryId);
    this.done.set(`${fullName(medicine)} was ${medicine.deleted ? 'deleted' : 'restored'}.`);
  }

  private openCategory(id: string): void {
    this.opened.update((opened) => new Set(opened).add(id));
    this.shut.update((shut) => new Set([...shut].filter((other) => other !== id)));
  }

  protected closeQuestion(): void {
    const question = this.question();
    if (!question) return;
    this.question.set(null);
    const { id, categoryId } = question.medicine;
    const restoreButton = `[data-restore="${id}"]`;
    const deleteButton = `.panel:not([hidden]) [data-delete="${id}"]`;
    // The button pressed, or else what has taken its place.
    this.focus(
      ...(question.action === 'delete' ? [deleteButton] : [restoreButton, deleteButton]),
      `[data-toggle="${categoryId}"]`,
      '#medicine-search',
      '[data-show-deleted]',
    );
  }

  /** Puts the Medicine and its category in the list, in place of what was there for them. */
  private keepMedicine({ medicine, category }: SavedMedicine): void {
    this.keep(category);
    this.list.update((list) => ({
      categories: list?.categories ?? [],
      medicines: [...(list?.medicines ?? []).filter((m) => m.id !== medicine.id), medicine],
    }));
  }

  /** Adds a category, or renames the one given. */
  protected openCategoryForm(target: MedicineCategory | 'new'): void {
    this.done.set(null);
    this.categoryTarget.set(target);
  }

  protected categorySaved(category: MedicineCategory, what: 'added' | 'saved'): void {
    this.keep(category);
    this.done.set(`${category.name} was ${what}.`);
  }

  /** Puts the category in the list, in place of what was there for it. */
  private keep(category: MedicineCategory): void {
    this.list.update((list) => ({
      categories: [...(list?.categories ?? []).filter((c) => c.id !== category.id), category],
      medicines: list?.medicines ?? [],
    }));
  }

  /** Closes the popup, and gives the focus back to the button that opened it. */
  protected close(): void {
    const target = this.medicineTarget();
    this.medicineTarget.set(null);
    if (!target || target === 'new') return this.focus('[data-add]');
    const { id, categoryId } = target.medicine;
    const now = this.list()?.medicines.find((medicine) => medicine.id === id);
    // The button may be in a closed category, or gone. Then its category takes the
    // focus, or the search box if the search no longer shows that either.
    this.focus(
      `.panel:not([hidden]) [data-edit="${id}"]`,
      `[data-toggle="${now?.categoryId}"]`,
      `[data-toggle="${categoryId}"]`,
      '#medicine-search',
      '[data-add]',
    );
  }

  protected closeCategory(): void {
    const target = this.categoryTarget();
    this.categoryTarget.set(null);
    if (!target || target === 'new') this.focus('[data-add-category]');
    // A renamed category may be gone, and its button with it. So may one that no
    // longer matches the search, and then the search box takes the focus.
    else
      this.focus(
        `[data-rename="${target.id}"]`,
        ...(this.sought() ? ['#medicine-search'] : []),
        '[data-add-category]',
      );
  }

  /** Once the page is redrawn, focuses the first of these that is on it. */
  private focus(...selectors: string[]): void {
    const host = this.host.nativeElement as HTMLElement;
    afterNextRender(
      () => {
        const found = selectors.map((selector) => host.querySelector<HTMLElement>(selector));
        found.find((element) => element)?.focus();
      },
      { injector: this.injector },
    );
  }
}
