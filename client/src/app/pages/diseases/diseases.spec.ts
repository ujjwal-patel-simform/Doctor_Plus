import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { Action } from '../../core/api.service';
import { errorInterceptor } from '../../core/error.interceptor';
import { sessionWith } from '../../testing/session';

const disease = (name: string, category: string, status = 'active') => ({
  ...{ id: name, name, category, status },
  deleted: false,
});
const DISEASES = [
  disease('Migraine', 'Neurology', 'inactive'),
  disease('asthma', 'Respiratory'),
  disease('Bronchitis', 'Respiratory'),
];

describe('Disease master page', () => {
  // jsdom has the dialog element, but cannot open it as a popup.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });

  /** Opens the url, answering every session request with these rights. */
  async function open(
    url = '/disease-master',
    rights: Action[] = ['view', 'add'],
    diseases: object[] | null = DISEASES,
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const server = TestBed.inject(HttpTestingController);
    void router.navigateByUrl(url);

    const element = fixture.nativeElement as HTMLElement;
    const all = <T extends Element>(selector: string) => [...element.querySelectorAll<T>(selector)];
    /** Answers requests until the page shows what is expected. */
    const shows = (assertion: () => void) =>
      vi.waitFor(() => {
        for (const request of server.match('/api/session')) {
          request.flush(sessionWith({ 'disease-master': rights }));
        }
        for (const request of server.match({ method: 'GET', url: '/api/diseases' })) {
          if (diseases) request.flush({ diseases: [...diseases] });
        }
        for (const request of server.match('/api/health')) {
          request.flush({ status: 'ok', storage: 'ok' });
        }
        fixture.detectChanges();
        assertion();
      });

    const rows = () =>
      all('tbody tr').map((row) => [...row.children].map((cell) => cell.textContent!.trim()));
    const links = () => all('app-sidebar a').map((link) => link.textContent!.trim());
    const button = (name: string) =>
      all<HTMLButtonElement>('button').find((b) => b.textContent!.trim() === name);
    const field = (label: string) =>
      all<HTMLInputElement | HTMLSelectElement>('input, select').find((control) =>
        control.labels![0]!.textContent!.trim().startsWith(label),
      )!;
    const type = (label: string, value: string) => {
      field(label).value = value;
      field(label).dispatchEvent(new Event('input', { bubbles: true }));
    };
    const openForm = async () => {
      await shows(() => expect(button('Add disease')).toBeDefined());
      button('Add disease')!.click();
      await shows(() => expect(element.querySelector('dialog form')).not.toBeNull());
    };
    const save = () => button('Save disease')!.click();
    const sent = async () => {
      let found: ReturnType<typeof server.match> = [];
      await vi.waitFor(() => {
        found = server.match((request) => request.method === 'POST');
        expect(found).toHaveLength(1);
      });
      return found[0]!;
    };
    /** The alert the field points to. */
    const errorOf = (label: string) => {
      const describedBy = field(label).getAttribute('aria-describedby');
      return describedBy
        ? element.querySelector(`#${describedBy}[role="alert"]`)?.textContent?.trim()
        : null;
    };
    const text = (selector: string) => element.querySelector(selector)?.textContent?.trim();

    return {
      ...{ router, element, all, shows, rows, links, button, field, type },
      ...{ openForm, save, sent, errorOf, text },
    };
  }

  const FILLED = { Name: 'COPD', Category: 'Respiratory' };
  const fill = (app: { type: (label: string, value: string) => void }) => {
    for (const [label, value] of Object.entries(FILLED)) app.type(label, value);
  };

  it('is linked from the sidebar with View', async () => {
    const app = await open('/');

    await app.shows(() => expect(app.links()).toEqual(['System status', 'Disease master']));
  });

  it('is not linked without View, and its address leads to System status', async () => {
    const app = await open('/disease-master', []);

    await app.shows(() => expect(app.text('h1')).toBe('System status'));
    expect(app.router.url).toBe('/');
    expect(app.links()).toEqual(['System status']);
  });

  it('lists each Disease with its category and status, sorted by name', async () => {
    const app = await open();

    await app.shows(() =>
      expect(app.rows()).toEqual([
        ['asthma', 'Respiratory', 'Active'],
        ['Bronchitis', 'Respiratory', 'Active'],
        ['Migraine', 'Neurology', 'Inactive'],
      ]),
    );
    expect(document.title).toBe('Disease master - Doctor+');
    expect(app.all('thead th').map((cell) => cell.textContent!.trim())).toEqual([
      'Name',
      'Category',
      'Status',
    ]);
  });

  it.each([
    ['BRONCH', ['Bronchitis']],
    ['respiratory', ['asthma', 'Bronchitis']],
    ['  neuro ', ['Migraine']],
  ])('searches name and category for %j', async (search, names) => {
    const app = await open();
    await app.shows(() => expect(app.rows()).toHaveLength(3));

    app.type('Search', search);

    await app.shows(() => expect(app.rows().map((row) => row[0])).toEqual(names));
  });

  it('says when nothing matches the search', async () => {
    const app = await open();
    await app.shows(() => expect(app.rows()).toHaveLength(3));

    app.type('Search', 'gout');

    await app.shows(() => {
      expect(app.element.textContent).toContain('No disease matches your search.');
      expect(app.element.querySelector('table')).toBeNull();
    });
  });

  it('says when the list is empty', async () => {
    const app = await open('/disease-master', ['view'], []);

    await app.shows(() => expect(app.element.textContent).toContain('No diseases yet.'));
    expect(app.element.querySelector('table')).toBeNull();
  });

  it('offers Add only with the Add right', async () => {
    const app = await open('/disease-master', ['view']);

    await app.shows(() => expect(app.rows()).toHaveLength(3));
    expect(app.button('Add disease')).toBeUndefined();
  });

  it('does not offer Add until the list has been read', async () => {
    const app = await open('/disease-master', ['view', 'add'], null);
    await app.shows(() => expect(app.text('h1')).toBe('Disease master'));

    expect(app.button('Add disease')).toBeUndefined();
  });

  it('asks for a name, a category and a status, which starts as Active', async () => {
    const app = await open();

    await app.openForm();

    expect(app.field('Name').value).toBe('');
    expect(app.field('Category').value).toBe('');
    expect(app.field('Status').value).toBe('active');
  });

  it('suggests each category already used once', async () => {
    const app = await open();

    await app.openForm();

    const list = app.field('Category').getAttribute('list');
    expect(app.all(`#${list} option`).map((option) => option.getAttribute('value'))).toEqual([
      'Neurology',
      'Respiratory',
    ]);
  });

  it('can be closed without saving, and gives the focus back', async () => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.button('Cancel')!.click();

    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() => expect(document.activeElement).toBe(app.button('Add disease')));
    expect(app.rows()).toHaveLength(3);
  });

  it('adds a Disease, shows it in its place, and says so', async () => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.save();
    const request = await app.sent();

    expect(request.request.body).toEqual({
      name: 'COPD',
      category: 'Respiratory',
      status: 'active',
    });
    request.flush(disease('COPD', 'Respiratory'));
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.rows().map((row) => row[0])).toEqual([
        'asthma',
        'Bronchitis',
        'COPD',
        'Migraine',
      ]);
      expect(app.text('[role="status"].done')).toBe('COPD was added.');
    });
  });

  it.each([
    [
      'a name already used',
      409,
      { code: 'disease_exists', message: 'Disease already exists.' },
      'Name',
    ],
    [
      'an unusable category',
      400,
      { details: [{ field: 'body.category', message: 'Use 100 characters or fewer.' }] },
      'Category',
    ],
  ])('says beside the field about %s, keeping what was typed', async (_, status, error, label) => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.save();
    (await app.sent()).flush({ error }, { status, statusText: 'Refused' });

    const message = 'details' in error ? error.details[0]!.message : error.message;
    await app.shows(() => expect(app.errorOf(label)).toBe(message));
    expect(app.field('Name').value).toBe('COPD');
    expect(app.field('Category').value).toBe('Respiratory');
    await app.shows(() => expect(document.activeElement).toBe(app.field(label)));
  });

  it('says in the popup about any other failure, and can be saved again', async () => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.save();
    (await app.sent()).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(app.text('dialog [role="alert"]')).toBe(
        'Cannot reach the server. Check your connection.',
      ),
    );
    expect(app.field('Name').value).toBe('COPD');
    app.save();
    await app.sent();
  });
});
