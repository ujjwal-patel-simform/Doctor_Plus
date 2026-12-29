import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ApiService, Disease } from '../../core/api.service';
import { codeOf, messageFor } from '../../core/error.interceptor';

export type Confirmable = 'delete' | 'restore';

/** The popup that asks before a Disease is deleted or restored, and then does it. */
@Component({
  selector: 'app-disease-confirm',
  templateUrl: './disease-confirm.html',
  styleUrl: './disease-confirm.scss',
})
export class DiseaseConfirm {
  readonly disease = input.required<Disease>();
  readonly action = input.required<Confirmable>();

  /** The Disease as it now is. */
  readonly confirmed = output<Disease>();
  /** The Disease has changed since the list was read. */
  readonly stale = output<void>();
  readonly closed = output<void>();

  private readonly api = inject(ApiService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly cancel = viewChild.required<ElementRef<HTMLButtonElement>>('cancel');

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      // So that pressing Enter too soon changes nothing.
      this.cancel().nativeElement.focus();
    });
  }

  /** Closes the popup, unless the change is still being made. */
  protected close(): void {
    if (!this.saving()) this.closed.emit();
  }

  protected confirm(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    const { id } = this.disease();
    const request =
      this.action() === 'delete' ? this.api.deleteDisease(id) : this.api.restoreDisease(id);
    request.subscribe({
      next: (disease) => {
        this.confirmed.emit(disease);
        this.closed.emit();
      },
      error: (error: HttpErrorResponse) => {
        if (['not_found', 'not_deleted'].includes(codeOf(error) as string)) this.stale.emit();
        this.saving.set(false);
        this.error.set(messageFor(error));
      },
    });
  }
}
