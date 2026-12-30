import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Observable } from 'rxjs';
import { codeOf, messageFor } from '../../core/error.interceptor';

export type Confirmable = 'delete' | 'restore';

/** What a popup asks, and what confirming it does. */
export interface Confirmation<Changed> {
  /** Heads the popup, and is what its button says. */
  heading: string;
  /** Names the item, and says what will happen. */
  text: string;
  request: () => Observable<Changed>;
}

/** The popup that asks before an item is deleted or restored, and then does it. */
@Component({
  selector: 'app-confirm',
  templateUrl: './confirm.html',
  styleUrl: './confirm.scss',
})
export class Confirm<Changed> {
  readonly confirmation = input.required<Confirmation<Changed>>();

  /** What the request answered. */
  readonly confirmed = output<Changed>();
  /** The item has changed since the list was read. */
  readonly stale = output<void>();
  readonly closed = output<void>();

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
    this.confirmation()
      .request()
      .subscribe({
        next: (changed) => {
          this.confirmed.emit(changed);
          this.closed.emit();
        },
        error: (error: HttpErrorResponse) => {
          const stale = ['not_found', 'not_deleted', 'category_has_medicines'];
          if (stale.includes(codeOf(error) as string)) this.stale.emit();
          this.saving.set(false);
          this.error.set(messageFor(error));
        },
      });
  }
}
