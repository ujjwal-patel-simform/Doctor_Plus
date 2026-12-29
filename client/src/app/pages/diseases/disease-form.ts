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
import { ApiService, Disease, NewDisease } from '../../core/api.service';
import { codeOf, detailsOf, messageFor } from '../../core/error.interceptor';

/** What is wrong with each field, and with the form as a whole. */
type Errors = Partial<Record<keyof NewDisease | 'form', string>>;

function errorsIn(error: HttpErrorResponse): Errors {
  if (codeOf(error) === 'disease_exists') return { name: messageFor(error) };
  const errors: Errors = {};
  for (const detail of detailsOf(error)) {
    // The first message for a field is the one to act on.
    errors[detail.field.replace('body.', '') as keyof NewDisease] ??= detail.message;
  }
  return Object.keys(errors).length ? errors : { form: messageFor(error) };
}

/** The popup that adds a Disease, or edits one. */
@Component({
  selector: 'app-disease-form',
  templateUrl: './disease-form.html',
  styleUrl: './disease-form.scss',
})
export class DiseaseForm {
  /** The Disease to edit, or null to add one. */
  readonly disease = input.required<Disease | null>();
  /** The categories already used, to suggest. */
  readonly categories = input.required<string[]>();

  readonly added = output<Disease>();
  readonly saved = output<Disease>();
  /** The Disease being edited is no longer there. */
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
    const target = this.disease();
    const request = target
      ? this.api.editDisease(target.id, fields as NewDisease)
      : this.api.addDisease(fields as NewDisease);
    request.subscribe({
      next: (disease) => {
        (target ? this.saved : this.added).emit(disease);
        this.closed.emit();
      },
      error: (error: HttpErrorResponse) => {
        if (codeOf(error) === 'not_found') this.stale.emit();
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
