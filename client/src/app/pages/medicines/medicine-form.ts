import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  ApiService,
  Medicine,
  MedicineCategory,
  MedicineEdit,
  NewMedicine,
  SavedMedicine,
} from '../../core/api.service';
import {
  codeOf,
  deletedCategoryOf,
  deletedMedicineOf,
  messageFor,
  errorsByField,
} from '../../core/error.interceptor';
import { Confirm, Confirmation } from '../../shared/confirm/confirm';
import { CATEGORY_TAKEN, MEDICINE_TAKEN, restoreCategoryQuestion } from './refusals';

/** The server refuses any other. */
const FORMS = [
  'Tablet',
  'Syrup',
  'Capsule',
  'Sachet',
  'Inhaler',
  'Injection',
  'Drops',
  'Cream',
];

/** What is wrong with each field, and with the form as a whole. */
type Errors = Partial<Record<keyof NewMedicine | 'whole', string>>;

function errorsIn(error: HttpErrorResponse): Errors {
  if (MEDICINE_TAKEN.has(codeOf(error))) return { name: messageFor(error) };
  if (CATEGORY_TAKEN.has(codeOf(error))) return { category: messageFor(error) };
  return errorsByField(error, 'whole');
}

/** The Medicine to edit, with the name of its category when the popup was opened. */
export interface EditTarget {
  medicine: Medicine;
  category: string;
}

/** What to send for an edit: the category only if it was changed. */
function changesTo(target: EditTarget, filled: NewMedicine): MedicineEdit {
  const { category, ...details } = filled;
  return category === target.category ? details : filled;
}

/** A deleted item offered in place of what was typed. */
interface Offer {
  /** Without it, the category alone is offered. */
  medicine?: Medicine;
  category: MedicineCategory;
}

/** The popup that adds a Medicine, or edits one. */
@Component({
  selector: 'app-medicine-form',
  imports: [Confirm],
  templateUrl: './medicine-form.html',
  styleUrl: './medicine-form.scss',
})
export class MedicineForm {
  /** What to edit, or null to add one. */
  readonly target = input.required<EditTarget | null>();
  /** The category filled in for a new Medicine, if it is added from one. */
  readonly presetCategory = input('');
  /** This and the one below are those already used, to suggest. */
  readonly categories = input.required<string[]>();
  readonly drugClasses = input.required<string[]>();

  readonly added = output<SavedMedicine>();
  readonly saved = output<SavedMedicine>();
  /** Restore was chosen instead of adding the details of this Deleted Medicine. */
  readonly restore = output<{ medicine: Medicine; category: MedicineCategory }>();
  /** A deleted category was restored from here, and the popup stays open. */
  readonly categoryRestored = output<MedicineCategory>();
  /** What the list shows is out of date. */
  readonly stale = output<void>();
  readonly closed = output<void>();

  protected readonly forms = FORMS;

  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly saving = signal(false);
  protected readonly errors = signal<Errors>({});
  protected readonly offered = signal<Offer | null>(null);
  /** The restore of the offered category, while it is being confirmed. */
  protected readonly asking = signal<Confirmation<MedicineCategory> | null>(null);
  /** Said in the popup, as the page behind it is not announced. */
  protected readonly restored = signal<string | null>(null);

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.dialog().nativeElement.querySelector('input')?.focus();
    });
  }

  /** Closes the popup, unless a save is still running. */
  protected close(): void {
    if (!this.saving()) this.closed.emit();
  }

  protected save(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    this.saving.set(true);
    this.errors.set({});
    this.offered.set(null);
    this.restored.set(null);
    const fields = Object.fromEntries(new FormData(event.target as HTMLFormElement));
    const medicine = fields as unknown as NewMedicine;
    const target = this.target();
    const request = target
      ? this.api.editMedicine(target.medicine.id, changesTo(target, medicine))
      : this.api.addMedicine(medicine);
    request.subscribe({
      next: (result) => {
        (target ? this.saved : this.added).emit(result);
        this.closed.emit();
      },
      error: (error: HttpErrorResponse) => {
        // The Medicine may be gone, or one with these details, or the category's
        // deletion, not yet shown.
        const code = codeOf(error);
        if (code === 'not_found' || MEDICINE_TAKEN.has(code) || CATEGORY_TAKEN.has(code)) {
          this.stale.emit();
        }
        const category = deletedCategoryOf(error);
        this.offered.set(deletedMedicineOf(error) ?? (category && { category }));
        this.refuse(errorsIn(error));
      },
    });
  }

  /** An offer is for what was refused, so changing that ends it. */
  protected typed(event: Event): void {
    const offer = this.offered();
    if (!offer) return;
    const refused = offer.medicine ? ['name', 'strength', 'form'] : ['category'];
    if (refused.includes((event.target as HTMLInputElement).name)) this.offered.set(null);
  }

  protected restoreOffered({ medicine, category }: Offer): void {
    if (medicine) this.restore.emit({ medicine, category });
    else this.asking.set(restoreCategoryQuestion(this.api, category));
  }

  /** The category typed can now be used, so nothing is wrong with it. */
  protected wasRestored(category: MedicineCategory): void {
    this.offered.set(null);
    this.errors.set({});
    this.restored.set(`${category.name} was restored.`);
    this.categoryRestored.emit(category);
  }

  /** Back to the popup: to save once restored, or else to the offer. */
  protected stopAsking(): void {
    this.asking.set(null);
    const selector = this.restored() ? '.save' : '[data-restore-instead]';
    afterNextRender(
      () => this.dialog().nativeElement.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }

  /** Shows what is wrong, and moves to the first field that is. */
  private refuse(errors: Errors): void {
    this.saving.set(false);
    this.errors.set(errors);
    afterNextRender(
      () => this.dialog().nativeElement.querySelector<HTMLElement>('[aria-invalid]')?.focus(),
      { injector: this.injector },
    );
  }
}
