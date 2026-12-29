import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ApiService, Disease } from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { DiseaseForm } from './disease-form';

@Component({
  selector: 'app-diseases',
  imports: [DiseaseForm],
  templateUrl: './diseases.html',
  styleUrl: './diseases.scss',
})
export class Diseases {
  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly session = inject(CurrentSession);
  private readonly host = inject(ElementRef);
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
  private readonly searchField = viewChild<ElementRef<HTMLInputElement>>('searchField');

  /** Null until the list has been read, so that it is not called empty before then. */
  protected readonly diseases = signal<Disease[] | null>(null);
  protected readonly search = signal('');
  /** The Diseases, but for deleted ones, that match the search, by name. */
  protected readonly listed = computed(() => {
    const search = this.search().trim().toLowerCase();
    return (this.diseases() ?? [])
      .filter((disease) => !disease.deleted)
      .filter((disease) =>
        [disease.name, disease.category].some((value) => value.toLowerCase().includes(search)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  /** Every category used, each once. */
  protected readonly categories = computed(() =>
    [...new Set((this.diseases() ?? []).map((disease) => disease.category))].sort((a, b) =>
      a.localeCompare(b),
    ),
  );
  protected readonly mayAdd = computed(
    () => !!this.session.session()?.rights['disease-master'].includes('add'),
  );
  protected readonly mayEdit = computed(
    () => !!this.session.session()?.rights['disease-master'].includes('edit'),
  );
  /** What the popup is for: a new Disease, or the one being edited. Null while it is closed. */
  protected readonly target = signal<Disease | 'new' | null>(null);
  /** What was just done. */
  protected readonly done = signal<string | null>(null);

  constructor() {
    this.load();
  }

  // A failure to load is shown by the pop-up notice.
  protected load(): void {
    this.api
      .diseases()
      .subscribe({ next: ({ diseases }) => this.diseases.set(diseases), error: () => undefined });
  }

  protected add(): void {
    this.show('new');
  }

  protected edit(disease: Disease): void {
    this.show(disease);
  }

  private show(target: Disease | 'new'): void {
    this.done.set(null);
    this.target.set(target);
  }

  protected added(disease: Disease): void {
    this.diseases.update((diseases) => [...(diseases ?? []), disease]);
    this.done.set(`${disease.name} was added.`);
  }

  protected saved(saved: Disease): void {
    this.diseases.update((diseases) =>
      (diseases ?? []).map((disease) => (disease.id === saved.id ? saved : disease)),
    );
    this.done.set(`${saved.name} was saved.`);
  }

  protected close(): void {
    const target = this.target();
    this.target.set(null);
    afterNextRender(() => this.focusAfter(target), { injector: this.injector });
  }

  /**
   * Gives the focus back to the button that opened the popup. An edited Disease
   * may have left the list, and its button with it.
   */
  private focusAfter(target: Disease | 'new' | null): void {
    const host = this.host.nativeElement as HTMLElement;
    const button =
      target && target !== 'new'
        ? host.querySelector<HTMLElement>(`[data-edit="${target.id}"]`)
        : this.opener()?.nativeElement;
    (button ?? this.searchField()?.nativeElement ?? this.opener()?.nativeElement)?.focus();
  }
}
