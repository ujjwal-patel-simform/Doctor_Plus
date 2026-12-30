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
  MedicineEdit,
  NewMedicine,
  SavedMedicine,
} from '../../core/api.service';
import { codeOf, messageFor, errorsByField } from '../../core/error.interceptor';

/** What is wrong with each field, and with the form as a whole. */
type Errors = Partial<Record<keyof NewMedicine | 'whole', string>>;

function errorsIn(error: HttpErrorResponse): Errors {
  if (codeOf(error) === 'medicine_exists') return { name: messageFor(error) };
  if (codeOf(error) === 'category_deleted') return { category: messageFor(error) };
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

/** The popup that adds a Medicine, or edits one. */
@Component({
  selector: 'app-medicine-form',
  templateUrl: './medicine-form.html',
  styleUrl: './medicine-form.scss',
})
export class MedicineForm {
  /** What to edit, or null to add one. */
  readonly target = input.required<EditTarget | null>();
  /** This and the two below are those already used, to suggest. */
  readonly categories = input.required<string[]>();
  readonly forms = input.required<string[]>();
  readonly drugClasses = input.required<string[]>();

  readonly added = output<SavedMedicine>();
  readonly saved = output<SavedMedicine>();
  /** What the list shows is out of date. */
  readonly stale = output<void>();
  readonly closed = output<void>();

  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly saving = signal(false);
  protected readonly errors = signal<Errors>({});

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
        const stale = ['not_found', 'medicine_exists', 'category_deleted'];
        if (stale.includes(codeOf(error) as string)) this.stale.emit();
        this.refuse(errorsIn(error));
      },
    });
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
