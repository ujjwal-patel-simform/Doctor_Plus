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
import { ApiService, MedicineCategory } from '../../core/api.service';
import { codeOf, messageFor, errorsByField } from '../../core/error.interceptor';

/** What is wrong with the name, and with the form as a whole. */
type Errors = Partial<Record<'name' | 'whole', string>>;

function errorsIn(error: HttpErrorResponse): Errors {
  if (codeOf(error) === 'category_exists') return { name: messageFor(error) };
  return errorsByField(error, 'whole');
}

/** The popup that adds a Medicine category, or renames one. */
@Component({
  selector: 'app-category-form',
  templateUrl: './category-form.html',
  styleUrl: './category-form.scss',
})
export class CategoryForm {
  /** The category to rename, or null to add one. */
  readonly category = input.required<MedicineCategory | null>();

  readonly added = output<MedicineCategory>();
  readonly renamed = output<MedicineCategory>();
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
    const name = new FormData(event.target as HTMLFormElement).get('name') as string;
    const target = this.category();
    const request = target
      ? this.api.renameMedicineCategory(target.id, name)
      : this.api.addMedicineCategory(name);
    request.subscribe({
      next: (category) => {
        (target ? this.renamed : this.added).emit(category);
        this.closed.emit();
      },
      error: (error: HttpErrorResponse) => {
        // The category may be gone, or one with this name not yet shown.
        const code = codeOf(error);
        if (code === 'not_found' || code === 'category_exists') this.stale.emit();
        this.refuse(errorsIn(error));
      },
    });
  }

  /** Shows what is wrong, and moves to the name if it is that. */
  private refuse(errors: Errors): void {
    this.saving.set(false);
    this.errors.set(errors);
    afterNextRender(
      () => this.dialog().nativeElement.querySelector<HTMLElement>('[aria-invalid]')?.focus(),
      { injector: this.injector },
    );
  }
}
