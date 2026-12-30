import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Action, ApiService, Disease } from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { Confirm, Confirmable, Confirmation } from '../../shared/confirm/confirm';
import { DiseaseForm } from './disease-form';

/** The Disease about to be deleted or restored. */
interface Question extends Confirmation<Disease> {
  action: Confirmable;
  disease: Disease;
  /** Asked from the add popup, which has closed. */
  fromAdd?: boolean;
}

@Component({
  selector: 'app-diseases',
  imports: [Confirm, DiseaseForm],
  templateUrl: './diseases.html',
  styleUrl: './diseases.scss',
})
export class Diseases {
  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly session = inject(CurrentSession);
  private readonly host = inject(ElementRef);

  /** Null until the list has been read, so that it is not called empty before then. */
  protected readonly diseases = signal<Disease[] | null>(null);
  protected readonly search = signal('');
  /** Every Disease, by name. */
  private readonly byName = computed(() =>
    [...(this.diseases() ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  );
  /** Those that are not deleted. */
  private readonly kept = computed(() => this.byName().filter((disease) => !disease.deleted));
  protected readonly anyKept = computed(() => this.kept().length > 0);
  protected readonly deleted = computed(() => this.byName().filter((disease) => disease.deleted));
  /** Those that are not deleted and match the search. */
  protected readonly listed = computed(() => {
    const search = this.search().trim().toLowerCase();
    return this.kept().filter((disease) =>
      [disease.name, disease.category].some((value) => value.toLowerCase().includes(search)),
    );
  });
  /** Every category used, each once. */
  protected readonly categories = computed(() =>
    [...new Set((this.diseases() ?? []).map((disease) => disease.category))].sort((a, b) =>
      a.localeCompare(b),
    ),
  );
  protected readonly mayAdd = computed(() => this.may('add'));
  protected readonly mayEdit = computed(() => this.may('edit'));
  protected readonly mayDelete = computed(() => this.may('delete'));
  /** What is being confirmed. Null while that popup is closed. */
  protected readonly question = signal<Question | null>(null);
  /** What the popup is for: a new Disease, or the one being edited. Null while it is closed. */
  protected readonly target = signal<Disease | 'new' | null>(null);
  /** What was just done. */
  protected readonly done = signal<string | null>(null);

  private may(action: Action): boolean {
    return !!this.session.session()?.rights['disease-master'].includes(action);
  }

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

  protected ask(action: Confirmable, disease: Disease): void {
    this.done.set(null);
    this.question.set(this.questionAbout(action, disease));
  }

  /** Closes the add popup, and asks about restoring the Disease with that name. */
  protected restoreInstead(disease: Disease): void {
    this.target.set(null);
    this.question.set({ ...this.questionAbout('restore', disease), fromAdd: true });
  }

  private questionAbout(action: Confirmable, disease: Disease): Question {
    const { id, name } = disease;
    if (action === 'delete') {
      return {
        action,
        disease,
        heading: 'Delete disease',
        text: `Delete ${name}? Its record is kept, and it can be restored.`,
        request: () => this.api.deleteDisease(id),
      };
    }
    return {
      action,
      disease,
      heading: 'Restore disease',
      text: `Restore ${name}? It returns to the list with the category and status it had.`,
      request: () => this.api.restoreDisease(id),
    };
  }

  protected confirmed(changed: Disease): void {
    // Restored, so the focus belongs with its row, wherever it was asked from.
    const question = this.question();
    if (question) question.fromAdd = false;
    this.replace(changed);
    this.done.set(`${changed.name} was ${changed.deleted ? 'deleted' : 'restored'}.`);
  }

  private show(target: Disease | 'new'): void {
    this.done.set(null);
    this.target.set(target);
  }

  protected added(disease: Disease): void {
    this.diseases.update((diseases) => [...(diseases ?? []), disease]);
    this.done.set(`${disease.name} was added.`);
  }

  /** Puts the Disease in the list, which may have been read before it was added. */
  private replace(changed: Disease): void {
    this.diseases.update((diseases) => [
      ...(diseases ?? []).filter((disease) => disease.id !== changed.id),
      changed,
    ]);
  }

  protected saved(saved: Disease): void {
    this.replace(saved);
    this.done.set(`${saved.name} was saved.`);
  }

  protected close(): void {
    const target = this.target();
    this.target.set(null);
    if (!target || target === 'new') return this.focusFirst('[data-add]');
    // An edited Disease may have left the list, and its button with it.
    this.focusFirst(`[data-edit="${target.id}"]`, '#disease-search', '[data-add]');
  }

  protected closeQuestion(): void {
    const question = this.question();
    if (!question) return;
    this.question.set(null);
    const { id } = question.disease;
    // Cancelled, so back to where the add popup was opened from.
    if (question.fromAdd) return this.focusFirst('[data-add]');
    const restore = `[data-restore="${id}"]`;
    const others = ['#disease-search', '[data-add]'];
    // The button pressed, or else what has taken its place.
    this.focusFirst(
      ...(question.action === 'delete'
        ? [`[data-delete="${id}"]`, ...others, restore]
        : [restore, `[data-delete="${id}"]`, ...others]),
    );
  }

  /** Once the page is redrawn, focuses the first of these that is on it. */
  private focusFirst(...selectors: string[]): void {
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
