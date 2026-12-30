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
import { ApiService, Medicine, MedicineCategory, NewMedicine } from '../../core/api.service';
import { codeOf, detailsOf, messageFor } from '../../core/error.interceptor';

/** What is wrong with each field, and with the form as a whole. */
type Errors = Partial<Record<keyof NewMedicine | 'whole', string>>;

function errorsIn(error: HttpErrorResponse): Errors {
  if (codeOf(error) === 'medicine_exists') return { name: messageFor(error) };
  const errors: Errors = {};
  for (const detail of detailsOf(error)) {
    // The first message for a field is the one to act on.
    errors[detail.field.replace('body.', '') as keyof NewMedicine] ??= detail.message;
  }
  return Object.keys(errors).length ? errors : { whole: messageFor(error) };
}

/** The popup that adds a Medicine. */
@Component({
  selector: 'app-medicine-form',
  templateUrl: './medicine-form.html',
  styleUrl: './medicine-form.scss',
})
export class MedicineForm {
  /** This and the two below are those already used, to suggest. */
  readonly categories = input.required<string[]>();
  readonly forms = input.required<string[]>();
  readonly drugClasses = input.required<string[]>();

  readonly added = output<{ medicine: Medicine; category: MedicineCategory }>();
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
    this.api.addMedicine(fields as unknown as NewMedicine).subscribe({
      next: (added) => {
        this.added.emit(added);
        this.closed.emit();
      },
      error: (error: HttpErrorResponse) => this.refuse(errorsIn(error)),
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
