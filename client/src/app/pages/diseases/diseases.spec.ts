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
    let stored = diseases;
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
          if (stored) request.flush({ diseases: [...stored] });
        }
        for (const request of server.match('/api/health')) {
          request.flush({ status: 'ok', storage: 'ok' });
        }
        fixture.detectChanges();
        assertion();
      });

    /** Changes what the server lists from now on. */
    const nowLists = (list: object[]) => (stored = list);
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
    const editButton = (name: string) =>
      element.querySelector<HTMLButtonElement>(`button[aria-label="Edit ${name}"]`);
    const openEdit = async (name: string) => {
      await shows(() => expect(editButton(name)).not.toBeNull());
      editButton(name)!.click();
      await shows(() => expect(element.querySelector('dialog form')).not.toBeNull());
    };
    const save = () => button('Save disease')!.click();
    const sent = async (method = 'POST') => {
      let found: ReturnType<typeof server.match> = [];
      await vi.waitFor(() => {
        found = server.match((request) => request.method === method);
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
      ...{ nowLists, editButton, openForm, openEdit, save, sent, errorOf, text },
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

  const EDITOR: Action[] = ['view', 'edit'];
  const editing = () => open('/disease-master', EDITOR);

  it('offers Edit only with the Edit right', async () => {
    const app = await open('/disease-master', ['view', 'add']);

    await app.shows(() => expect(app.rows()).toHaveLength(3));
    expect(app.editButton('asthma')).toBeNull();
  });

  it('opens the popup filled with the details of the Disease', async () => {
    const app = await editing();

    await app.openEdit('Migraine');

    expect(app.text('dialog h2')).toBe('Edit disease');
    expect(app.field('Name').value).toBe('Migraine');
    expect(app.field('Category').value).toBe('Neurology');
    expect(app.field('Status').value).toBe('inactive');
  });

  it.each([
    ['Migraine', 'active', 'Active'],
    ['asthma', 'inactive', 'Inactive'],
  ])('saves %s as %s, says so, and focuses its row', async (name, status, shown) => {
    const app = await editing();
    await app.openEdit(name);
    app.type('Category', 'Chest');
    app.field('Status').value = status;

    app.save();
    const request = await app.sent('PUT');

    expect(request.request.url).toBe(`/api/diseases/${name}`);
    expect(request.request.body).toEqual({ name, category: 'Chest', status });
    request.flush({ ...disease(name, 'Chest', status), id: name });
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.rows().find((row) => row[0] === name)!.slice(0, 3)).toEqual([name, 'Chest', shown]);
      expect(app.text('[role="status"].done')).toBe(`${name} was saved.`);
    });
    await app.shows(() => expect(document.activeElement).toBe(app.editButton(name)));
  });

  it('gives the focus to the search when the edited Disease no longer matches it', async () => {
    const app = await editing();
    await app.shows(() => expect(app.rows()).toHaveLength(3));
    app.type('Search', 'asth');
    await app.openEdit('asthma');
    app.type('Name', 'Wheeze');

    app.save();
    (await app.sent('PUT')).flush({ ...disease('Wheeze', 'Respiratory'), id: 'asthma' });

    await app.shows(() => expect(document.activeElement).toBe(app.field('Search')));
  });

  it('gives the focus back to Edit when the popup is closed without saving', async () => {
    const app = await editing();
    await app.openEdit('asthma');

    app.button('Cancel')!.click();

    await app.shows(() => expect(document.activeElement).toBe(app.editButton('asthma')));
  });

  it('says beside the name that it is taken, keeping what was typed', async () => {
    const app = await editing();
    await app.openEdit('asthma');
    app.type('Name', 'Migraine');

    app.save();
    const error = { code: 'disease_exists', message: 'Disease already exists.' };
    (await app.sent('PUT')).flush({ error }, { status: 409, statusText: 'Refused' });

    await app.shows(() => expect(app.errorOf('Name')).toBe(error.message));
    expect(app.field('Name').value).toBe('Migraine');
  });

  it('reads the list again when the Disease is no longer there', async () => {
    const app = await editing();
    await app.openEdit('asthma');
    app.type('Name', 'Wheeze');
    app.nowLists([disease('Migraine', 'Neurology')]);

    app.save();
    const error = { code: 'not_found', message: 'That Disease was not found.' };
    (await app.sent('PUT')).flush({ error }, { status: 404, statusText: 'Not Found' });

    await app.shows(() => expect(app.rows().map((row) => row[0])).toEqual(['Migraine']));
    expect(app.text('dialog [role="alert"]')).toBe(error.message);
    expect(app.field('Name').value).toBe('Wheeze');
    app.button('Cancel')!.click();
    await app.shows(() => expect(document.activeElement).toBe(app.field('Search')));
  });

  it('leaves a deleted Disease out of the list', async () => {
    const gone = { ...disease('Gout', 'Rheumatology'), deleted: true };
    const app = await open('/disease-master', EDITOR, [...DISEASES, gone]);

    await app.shows(() => expect(app.rows()).toHaveLength(3));
    expect(app.editButton('Gout')).toBeNull();
  });

  const DELETER: Action[] = ['view', 'delete'];
  const GOUT = { ...disease('Gout', 'Rheumatology', 'inactive'), deleted: true };
  const deleting = () => open('/disease-master', DELETER, [...DISEASES, GOUT]);
  type Page = Awaited<ReturnType<typeof open>>;

  /** Presses Delete or Restore on a Disease, and waits for the popup. */
  const ask = async (app: Page, label: string) => {
    const opener = () =>
      app.element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    await app.shows(() => expect(opener()).not.toBeNull());
    opener()!.click();
    await app.shows(() => expect(app.element.querySelector('dialog')).not.toBeNull());
    return opener;
  };
  const deletedNames = (app: Page) =>
    app.all('.deleted li span:first-child').map((name) => name.textContent!.trim());

  it('lists deleted Diseases separately', async () => {
    const app = await deleting();

    await app.shows(() => expect(deletedNames(app)).toEqual(['Gout']));
    expect(app.text('.deleted h2')).toBe('Deleted Diseases');
    expect(app.rows()).toHaveLength(3);
  });

  it('offers Delete and Restore only with the Delete right', async () => {
    const app = await open('/disease-master', ['view', 'add', 'edit'], [...DISEASES, GOUT]);

    await app.shows(() => expect(deletedNames(app)).toEqual(['Gout']));
    expect(app.button('Delete')).toBeUndefined();
    expect(app.button('Restore')).toBeUndefined();
  });

  it.each([
    ['Delete asthma', 'Delete disease', 'Delete asthma? Its record is kept'],
    ['Restore Gout', 'Restore disease', 'Restore Gout? It returns to the list'],
  ])('asks before %s, and cancelling changes nothing', async (label, heading, question) => {
    const app = await deleting();

    const opener = await ask(app, label);

    expect(app.text('dialog h2')).toBe(heading);
    expect(app.text('dialog p')).toContain(question);
    await app.shows(() => expect(document.activeElement).toBe(app.button('Cancel')));
    app.button('Cancel')!.click();
    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() => expect(document.activeElement).toBe(opener()));
    expect(app.rows()).toHaveLength(3);
    expect(deletedNames(app)).toEqual(['Gout']);
  });

  it('deletes a Disease once confirmed, says so, and focuses the search', async () => {
    const app = await deleting();
    await ask(app, 'Delete asthma');

    app.button('Delete disease')!.click();
    const request = await app.sent('DELETE');

    expect(request.request.url).toBe('/api/diseases/asthma');
    request.flush({ ...disease('asthma', 'Respiratory'), deleted: true });
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.rows().map((row) => row[0])).toEqual(['Bronchitis', 'Migraine']);
      expect(deletedNames(app)).toEqual(['asthma', 'Gout']);
      expect(app.text('[role="status"].done')).toBe('asthma was deleted.');
    });
    await app.shows(() => expect(document.activeElement).toBe(app.field('Search')));
  });

  it('restores a Disease once confirmed, says so, and focuses its row', async () => {
    const app = await deleting();
    await ask(app, 'Restore Gout');

    app.button('Restore disease')!.click();
    const request = await app.sent();

    expect(request.request.url).toBe('/api/diseases/Gout/restore');
    request.flush({ ...GOUT, deleted: false });
    await app.shows(() => {
      expect(app.rows().find((row) => row[0] === 'Gout')!.slice(0, 3)).toEqual([
        'Gout',
        'Rheumatology',
        'Inactive',
      ]);
      expect(app.element.querySelector('.deleted')).toBeNull();
      expect(app.text('[role="status"].done')).toBe('Gout was restored.');
    });
    await app.shows(() =>
      expect(document.activeElement!.getAttribute('aria-label')).toBe('Delete Gout'),
    );
  });

  it('keeps the list and Deleted Diseases when the last Disease is deleted', async () => {
    const app = await open('/disease-master', DELETER, [disease('asthma', 'Respiratory')]);
    await ask(app, 'Delete asthma');

    app.button('Delete disease')!.click();
    (await app.sent('DELETE')).flush({ ...disease('asthma', 'Respiratory'), deleted: true });

    await app.shows(() => expect(deletedNames(app)).toEqual(['asthma']));
    expect(app.element.textContent).toContain('No diseases yet.');
    expect(app.element.textContent).not.toContain('No disease matches your search.');
  });

  it('reads the list again when the Disease was already deleted', async () => {
    const app = await deleting();
    await ask(app, 'Delete asthma');
    app.nowLists([disease('Migraine', 'Neurology')]);

    app.button('Delete disease')!.click();
    const error = { code: 'not_found', message: 'That Disease was not found.' };
    (await app.sent('DELETE')).flush({ error }, { status: 404, statusText: 'Not Found' });

    await app.shows(() => expect(app.rows().map((row) => row[0])).toEqual(['Migraine']));
    expect(app.text('dialog [role="alert"]')).toBe(error.message);
    app.button('Cancel')!.click();
    await app.shows(() => expect(document.activeElement).toBe(app.field('Search')));
  });

  it('reads the list again when the Disease was already restored', async () => {
    const app = await deleting();
    await ask(app, 'Restore Gout');
    app.nowLists([...DISEASES, { ...GOUT, deleted: false }]);

    app.button('Restore disease')!.click();
    const error = { code: 'not_deleted', message: 'That Disease has already been restored.' };
    (await app.sent()).flush({ error }, { status: 409, statusText: 'Conflict' });

    await app.shows(() => expect(app.rows()).toHaveLength(4));
    expect(app.element.querySelector('.deleted')).toBeNull();
    expect(app.text('dialog [role="alert"]')).toBe(error.message);
  });

  it('says in the popup about a failure, and can be confirmed again', async () => {
    const app = await deleting();
    await ask(app, 'Delete asthma');

    app.button('Delete disease')!.click();
    (await app.sent('DELETE')).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(app.text('dialog [role="alert"]')).toBe(
        'Cannot reach the server. Check your connection.',
      ),
    );
    app.button('Delete disease')!.click();
    await app.sent('DELETE');
  });

  const DELETED = {
    code: 'disease_deleted',
    message: 'This disease was deleted. Restore it instead.',
    disease: GOUT,
  };
  const REFUSED = { status: 409, statusText: 'Conflict' };

  /** Adds the name of a Deleted Disease, and is refused. */
  const addGout = async (app: Page) => {
    await app.openForm();
    app.type('Name', ' GOUT ');
    app.type('Category', 'Joints');
    app.save();
    (await app.sent()).flush({ error: DELETED }, REFUSED);
    await app.shows(() => expect(app.errorOf('Name')).toBe(DELETED.message));
  };
  const restoreInForm = (app: Page) =>
    app.element.querySelector<HTMLButtonElement>('dialog button[data-restore-instead]');
  const adder = (list: object[] = [...DISEASES, GOUT]) =>
    open('/disease-master', ['view', 'add', 'delete'], list);

  it('offers Restore beside the name of a Deleted Disease that is added', async () => {
    const app = await adder();

    await addGout(app);

    expect(restoreInForm(app)!.textContent!.trim()).toBe('Restore');
    expect(app.field('Name').value).toBe(' GOUT ');
    await app.shows(() => expect(document.activeElement).toBe(app.field('Name')));
  });

  // The list was read before the Disease was deleted, or even added.
  it.each([
    ['the list shows as deleted', [...DISEASES, GOUT]],
    ['the list shows as kept', [...DISEASES, { ...GOUT, deleted: false }]],
    ['is not in the list', DISEASES],
  ])('restores from the add popup a Disease that %s', async (_, list) => {
    const app = await adder(list);
    await addGout(app);

    restoreInForm(app)!.click();
    await app.shows(() => expect(app.text('dialog h2')).toBe('Restore disease'));
    expect(app.all('dialog')).toHaveLength(1);
    expect(app.text('dialog p')).toContain('Restore Gout?');
    app.button('Restore disease')!.click();
    const request = await app.sent();

    expect(request.request.url).toBe('/api/diseases/Gout/restore');
    request.flush({ ...GOUT, deleted: false });
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.rows().filter((row) => row[0] === 'Gout')).toEqual([
        expect.arrayContaining(['Gout', 'Rheumatology', 'Inactive']),
      ]);
      expect(app.text('[role="status"].done')).toBe('Gout was restored.');
    });
    await app.shows(() =>
      expect(document.activeElement!.getAttribute('aria-label')).toBe('Delete Gout'),
    );
  });

  it('discards what was typed, and focuses Add when the restore is cancelled', async () => {
    const app = await adder();
    await addGout(app);
    restoreInForm(app)!.click();
    await app.shows(() => expect(app.text('dialog h2')).toBe('Restore disease'));

    app.button('Cancel')!.click();

    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() => expect(document.activeElement).toBe(app.button('Add disease')));
    await app.openForm();
    expect(app.field('Name').value).toBe('');
    expect(app.field('Category').value).toBe('');
  });

  it.each([
    ['adding', 'disease_deleted_ask', 'This disease was deleted. Ask someone who can restore it.'],
    ['editing', 'disease_deleted_ask', 'This disease was deleted. Ask someone who can restore it.'],
    [
      'editing',
      'deleted_disease_name',
      'A deleted disease has this name. Restore it or choose another.',
    ],
  ])('says beside the name, %s, %s, with no Restore', async (doing, code, message) => {
    const app = await open('/disease-master', ['view', 'add', 'edit']);
    if (doing === 'adding') await app.openForm();
    else await app.openEdit('asthma');
    app.type('Name', 'Gout');

    app.save();
    const request = await app.sent(doing === 'adding' ? 'POST' : 'PUT');
    request.flush({ error: { code, message } }, REFUSED);

    await app.shows(() => expect(app.errorOf('Name')).toBe(message));
    expect(restoreInForm(app)).toBeNull();
    expect(app.field('Name').value).toBe('Gout');
    await app.shows(() => expect(document.activeElement).toBe(app.field('Name')));
  });

  it('reads the list again, and keeps the focus on Add, when the list was stale', async () => {
    const app = await adder([...DISEASES, { ...GOUT, deleted: false }]);
    await app.shows(() => expect(app.rows()).toHaveLength(4));
    await app.openForm();
    app.type('Name', 'Gout');
    app.nowLists([...DISEASES, GOUT]);

    app.save();
    (await app.sent()).flush({ error: DELETED }, REFUSED);
    await app.shows(() => expect(deletedNames(app)).toEqual(['Gout']));
    restoreInForm(app)!.click();
    await app.shows(() => expect(app.text('dialog h2')).toBe('Restore disease'));
    app.button('Cancel')!.click();

    await app.shows(() => expect(document.activeElement).toBe(app.button('Add disease')));
    expect(app.rows()).toHaveLength(3);
  });

  it('withdraws Restore once the name is changed', async () => {
    const app = await adder();
    await addGout(app);

    app.type('Category', 'Chest');
    await app.shows(() => expect(restoreInForm(app)).not.toBeNull());
    app.type('Name', 'Gouty arthritis');

    await app.shows(() => expect(restoreInForm(app)).toBeNull());
  });
});
