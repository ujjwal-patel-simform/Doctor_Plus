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
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');

  /** Null until the list has been read, so that it is not called empty before then. */
  protected readonly diseases = signal<Disease[] | null>(null);
  protected readonly search = signal('');
  /** The Diseases that match the search, by name. */
  protected readonly listed = computed(() => {
    const search = this.search().trim().toLowerCase();
    return (this.diseases() ?? [])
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
  /** Whether the popup is open. */
  protected readonly adding = signal(false);
  /** What was just done. */
  protected readonly done = signal<string | null>(null);

  constructor() {
    // A failure to load is shown by the pop-up notice.
    this.api
      .diseases()
      .subscribe({ next: ({ diseases }) => this.diseases.set(diseases), error: () => undefined });
  }

  protected add(): void {
    this.done.set(null);
    this.adding.set(true);
  }

  protected added(disease: Disease): void {
    this.diseases.update((diseases) => [...(diseases ?? []), disease]);
    this.done.set(`${disease.name} was added.`);
  }

  protected close(): void {
    this.adding.set(false);
    afterNextRender(() => this.opener()?.nativeElement.focus(), { injector: this.injector });
  }
}
