import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { Action } from '../../core/api.service';
import { errorInterceptor } from '../../core/error.interceptor';
import { sessionWith } from '../../testing/session';

const category = (name: string) => ({ id: name, name, deleted: false });
const medicine = (
  name: string,
  categoryId: string,
  strength = '',
  form = '',
  drugClass = '',
  status = 'active',
) => ({
  ...{
    id: `${name} ${strength}`,
    name,
    categoryId,
    strength,
    form,
    drugClass,
    status,
  },
  deleted: false,
});
const LIST = {
  categories: [category('Pain Killer'), category('antibiotics')],
  medicines: [
    medicine('Crocin', 'Pain Killer', '500 mg', 'Tablet', 'Analgesic'),
    medicine('Crocin', 'Pain Killer', '50 mg', 'Syrup', 'Analgesic', 'inactive'),
    medicine('brufen', 'Pain Killer', '400 mg', 'Tablet', 'NSAID'),
    medicine('Azee', 'antibiotics'),
  ],
};

describe('Medicine master page', () => {
  // jsdom has the dialog element, but cannot open it as a popup.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });

  /** Opens the url, answering every session request with these rights. */
  async function open(
    url = '/medicine-master',
    rights: Action[] = ['view', 'add'],
    list: object | null = LIST,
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
          request.flush(sessionWith({ 'medicine-master': rights }));
        }
        for (const request of server.match({
          method: 'GET',
          url: '/api/medicines',
        })) {
          if (list) request.flush(list);
        }
        for (const request of server.match('/api/health')) {
          request.flush({ status: 'ok', storage: 'ok' });
        }
        fixture.detectChanges();
        assertion();
      });

    const text = (selector: string) => element.querySelector(selector)?.textContent?.trim();
    const links = () => all('app-sidebar a').map((link) => link.textContent!.trim());
    /** The button that opens and closes each category, with its count. */
    const toggles = () => all<HTMLButtonElement>('button[data-toggle]');
    const categories = () =>
      toggles().map((toggle) => toggle.textContent!.trim().replace(/\s+/g, ' '));
    const toggle = (name: string) => toggles().find((b) => b.textContent!.includes(name))!;
    /** The Medicines that can be seen: name, Strength, what is said under them, and any mark. */
    const rows = () =>
      all('li.medicine')
        .filter((row) => !row.closest('[hidden]'))
        .map((row) =>
          ['.name', '.strength', '.details', '.tag'].map(
            (part) => row.querySelector(part)?.textContent?.trim() ?? '',
          ),
        );
    const button = (name: string) =>
      all<HTMLButtonElement>('button').find((b) => b.textContent!.trim() === name);
    const labelled = (label: string) =>
      element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) ?? undefined;
    /** Answers the reads of the list now waiting, and says how many there were. */
    const reads = (body: object = list!) => {
      const waiting = server.match({ method: 'GET', url: '/api/medicines' });
      for (const request of waiting) request.flush(body);
      return waiting.length;
    };
    const field = (label: string) =>
      all<HTMLInputElement | HTMLSelectElement>('input, select').find((control) =>
        control.labels![0]!.textContent!.trim().startsWith(label),
      )!;
    const type = (label: string, value: string) => {
      field(label).value = value;
      field(label).dispatchEvent(new Event('input', { bubbles: true }));
    };
    const suggestions = (label: string) =>
      all(`#${field(label).getAttribute('list')} option`).map((o) => o.getAttribute('value'));
    const openForm = async () => {
      await shows(() => expect(button('Add medicine')).toBeDefined());
      button('Add medicine')!.click();
      await shows(() => expect(element.querySelector('dialog form')).not.toBeNull());
    };
    const save = () => button('Save medicine')!.click();
    const sent = async () => {
      let found: ReturnType<typeof server.match> = [];
      await vi.waitFor(() => {
        found = server.match((request) => request.method !== 'GET');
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

    return {
      ...{ router, element, all, shows, text, links, categories, toggle, rows },
      ...{
        button,
        labelled,
        reads,
        field,
        type,
        suggestions,
        openForm,
        save,
        sent,
        errorOf,
      },
    };
  }

  type Page = Awaited<ReturnType<typeof open>>;

  /** Waits for the tree, in which the category is open. */
  const seeCategory = async (app: Page, name: string) => {
    await app.shows(() => expect(app.toggle(name)?.getAttribute('aria-expanded')).toBe('true'));
  };
  /** Presses the category, and waits for it to be closed. */
  const closeCategory = async (app: Page, name: string) => {
    await seeCategory(app, name);
    app.toggle(name).click();
    await app.shows(() => expect(app.toggle(name).getAttribute('aria-expanded')).toBe('false'));
  };

  it('is linked from the sidebar with View', async () => {
    const app = await open('/');

    await app.shows(() => expect(app.links()).toEqual(['System status', 'Medicine master']));
  });

  it('is not linked without View, and its address leads to System status', async () => {
    const app = await open('/medicine-master', []);

    await app.shows(() => expect(app.text('h1')).toBe('System status'));
    expect(app.router.url).toBe('/');
    expect(app.links()).toEqual(['System status']);
  });

  it('shows the categories open, sorted by name, with their counts', async () => {
    const gone = { ...medicine('Aspirin', 'antibiotics'), deleted: true };
    const app = await open('/medicine-master', ['view'], {
      ...LIST,
      medicines: [...LIST.medicines, gone],
    });

    await app.shows(() =>
      expect(app.categories()).toEqual(['antibiotics 1 medicine', 'Pain Killer 3 medicines']),
    );
    expect(document.title).toBe('Medicine master - Doctor+');
    expect(app.rows()).toHaveLength(4);
    expect(app.text('.summary')).toBe('4 medicines in 2 categories');
  });

  it('closes and opens a category with a button that names what it controls', async () => {
    const app = await open();

    await closeCategory(app, 'Pain Killer');

    const toggle = app.toggle('Pain Killer');
    // A button, so the keyboard and screen readers can work it.
    expect(toggle.type).toBe('button');
    const controlled = toggle.getAttribute('aria-controls')!;
    expect(app.element.querySelector(`[id="${controlled}"]`)!.textContent).toContain('brufen');
    expect(app.rows().map((row) => row[0])).toEqual(['Azee']);
    toggle.click();
    await app.shows(() => expect(app.rows()).toHaveLength(4));
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('adds to a category from its own button, which gets the focus back', async () => {
    const app = await open();
    await app.shows(() => expect(app.labelled('Add medicine to Pain Killer')).toBeDefined());

    app.labelled('Add medicine to Pain Killer')!.click();
    await app.shows(() => expect(app.element.querySelector('dialog form')).not.toBeNull());

    expect(app.field('Category').value).toBe('Pain Killer');
    app.button('Cancel')!.click();
    await app.shows(() =>
      expect(document.activeElement).toBe(app.labelled('Add medicine to Pain Killer')),
    );
  });

  it('shows the Medicines by name, then Strength in number order', async () => {
    const app = await open();

    await seeCategory(app, 'Pain Killer');

    expect(app.rows().slice(1)).toEqual([
      ['brufen', '400 mg', 'Tablet, NSAID', ''],
      ['Crocin', '50 mg', 'Syrup, Analgesic', 'Inactive'],
      ['Crocin', '500 mg', 'Tablet, Analgesic', ''],
    ]);
  });

  it('puts decimal and grouped Strengths in number order', async () => {
    const strengths = ['1,000 mg', '500 mg/10 ml', '0.5 mg', '', '500 mg/5 ml', '0.25 mg'];
    const app = await open('/medicine-master', ['view'], {
      categories: [category('Fever')],
      medicines: strengths.map((strength) => medicine('Dolo', 'Fever', strength)),
    });

    await seeCategory(app, 'Fever');

    expect(app.rows().map((row) => row[1])).toEqual([
      '',
      '0.25 mg',
      '0.5 mg',
      '500 mg/5 ml',
      '500 mg/10 ml',
      '1,000 mg',
    ]);
  });

  it('says when the list is empty', async () => {
    const app = await open('/medicine-master', ['view'], {
      categories: [],
      medicines: [],
    });

    await app.shows(() => expect(app.element.textContent).toContain('No medicines yet.'));
  });

  it('offers Add only with the Add right', async () => {
    const app = await open('/medicine-master', ['view']);

    await app.shows(() => expect(app.categories()).toHaveLength(2));
    expect(app.button('Add medicine')).toBeUndefined();
  });

  it('does not offer Add until the list has been read', async () => {
    const app = await open('/medicine-master', ['view', 'add'], null);
    await app.shows(() => expect(app.text('h1')).toBe('Medicine master'));

    expect(app.button('Add medicine')).toBeUndefined();
  });

  it('asks for the details, with status Active to start', async () => {
    const app = await open();

    await app.openForm();

    for (const label of ['Name', 'Category', 'Strength', 'Form', 'Drug class']) {
      expect(app.field(label).value).toBe('');
    }
    expect(app.field('Status').value).toBe('active');
  });

  it('suggests the categories and Drug classes already used, each once', async () => {
    const app = await open();

    await app.openForm();

    expect(app.suggestions('Category')).toEqual(['antibiotics', 'Pain Killer']);
    expect(app.suggestions('Drug class')).toEqual(['Analgesic', 'NSAID']);
  });

  it('offers Form as a dropdown of the fixed Forms, which may be left blank', async () => {
    const app = await open();

    await app.openForm();

    const form = app.field('Form') as HTMLSelectElement;
    expect(form.tagName).toBe('SELECT');
    expect([...form.options].map((option) => option.value)).toEqual([
      '',
      ...['Tablet', 'Syrup', 'Capsule', 'Sachet'],
      ...['Inhaler', 'Injection', 'Drops', 'Cream'],
    ]);
  });

  const FILLED = { Name: 'Cetzine', Category: 'Allergy', Strength: '10 mg' };
  const fill = (app: Page) => {
    for (const [label, value] of Object.entries(FILLED)) app.type(label, value);
  };

  it('adds a Medicine with its new category, and says so', async () => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.save();
    const request = await app.sent();

    expect(request.request.url).toBe('/api/medicines');
    expect(request.request.body).toEqual({
      name: 'Cetzine',
      category: 'Allergy',
      strength: '10 mg',
      form: '',
      drugClass: '',
      status: 'active',
    });
    request.flush({
      category: category('Allergy'),
      medicine: medicine('Cetzine', 'Allergy', '10 mg'),
    });
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.categories()[0]).toBe('Allergy 1 medicine');
      expect(app.text('[role="status"].done')).toBe('Cetzine was added.');
    });
    await app.shows(() => expect(document.activeElement).toBe(app.button('Add medicine')));
  });

  it('adds to a category already there without listing it twice', async () => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.save();
    (await app.sent()).flush({
      category: category('antibiotics'),
      medicine: medicine('Cetzine', 'antibiotics', '10 mg'),
    });

    await app.shows(() =>
      expect(app.categories()).toEqual(['antibiotics 2 medicines', 'Pain Killer 3 medicines']),
    );
  });

  it('can be closed without saving, and gives the focus back', async () => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.button('Cancel')!.click();

    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() => expect(document.activeElement).toBe(app.button('Add medicine')));
    expect(app.categories()).toHaveLength(2);
  });

  it.each([
    [
      'a Medicine already there',
      409,
      { code: 'medicine_exists', message: 'Medicine already exists.' },
      'Name',
    ],
    [
      'a missing category',
      400,
      { details: [{ field: 'body.category', message: 'Enter a category.' }] },
      'Category',
    ],
    [
      'an unusable Drug class',
      400,
      {
        details: [{ field: 'body.drugClass', message: 'Use 100 characters or fewer.' }],
      },
      'Drug class',
    ],
  ])('says beside the field about %s, keeping what was typed', async (_, status, error, label) => {
    const app = await open();
    await app.openForm();
    fill(app);

    app.save();
    (await app.sent()).flush({ error }, { status, statusText: 'Refused' });

    const message = 'details' in error ? error.details[0]!.message : error.message;
    await app.shows(() => expect(app.errorOf(label)).toBe(message));
    for (const [typed, value] of Object.entries(FILLED)) expect(app.field(typed).value).toBe(value);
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
    expect(app.field('Name').value).toBe('Cetzine');
    app.save();
    await app.sent();
  });

  /** Presses the button, and waits for the category popup. */
  const openCategoryForm = async (app: Page, name: string) => {
    await app.shows(() => expect(app.button(name) ?? app.labelled(name)).toBeDefined());
    (app.button(name) ?? app.labelled(name))!.click();
    await app.shows(() => expect(app.element.querySelector('dialog form')).not.toBeNull());
  };
  const saveCategory = (app: Page) => app.button('Save category')!.click();

  it.each([
    [['view'], false, false],
    [['view', 'add'], true, false],
    [['view', 'edit'], false, true],
  ] as [Action[], boolean, boolean][])(
    'offers Add category and Rename by right, with %s',
    async (rights, adds, renames) => {
      const app = await open('/medicine-master', rights);

      await app.shows(() => expect(app.categories()).toHaveLength(2));
      expect(!!app.button('Add category')).toBe(adds);
      expect(!!app.labelled('Rename Pain Killer')).toBe(renames);
    },
  );

  it('says when a category has no Medicines', async () => {
    const app = await open('/medicine-master', ['view'], {
      categories: [category('Fever')],
      medicines: [],
    });

    await seeCategory(app, 'Fever');

    expect(app.categories()).toEqual(['Fever 0 medicines']);
    expect(app.element.textContent).toContain('No medicines in this category.');
    expect(app.element.textContent).not.toContain('No medicines yet.');
    expect(app.rows()).toEqual([]);
  });

  it('adds a category, and says so', async () => {
    const app = await open();
    await openCategoryForm(app, 'Add category');
    expect(app.text('dialog h2')).toBe('Add a category');
    app.type('Name', 'Allergy');

    saveCategory(app);
    const request = await app.sent();

    expect(request.request.method).toBe('POST');
    expect(request.request.url).toBe('/api/medicines/categories');
    expect(request.request.body).toEqual({ name: 'Allergy' });
    request.flush(category('Allergy'));
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.categories()[0]).toBe('Allergy 0 medicines');
      expect(app.text('[role="status"].done')).toBe('Allergy was added.');
    });
    await app.shows(() => expect(document.activeElement).toBe(app.button('Add category')));
  });

  it('renames a category, which takes its new place with its Medicines', async () => {
    const app = await open('/medicine-master', ['view', 'edit']);
    await openCategoryForm(app, 'Rename Pain Killer');
    expect(app.text('dialog h2')).toBe('Rename category');
    expect(app.field('Name').value).toBe('Pain Killer');
    app.type('Name', 'Aches');

    saveCategory(app);
    const request = await app.sent();

    expect(request.request.method).toBe('PUT');
    expect(request.request.url).toBe('/api/medicines/categories/Pain%20Killer');
    expect(request.request.body).toEqual({ name: 'Aches' });
    request.flush({ ...category('Pain Killer'), name: 'Aches' });
    await app.shows(() => {
      expect(app.categories()).toEqual(['Aches 3 medicines', 'antibiotics 1 medicine']);
      expect(app.text('[role="status"].done')).toBe('Aches was saved.');
    });
    await app.shows(() => expect(document.activeElement).toBe(app.labelled('Rename Aches')));
  });

  it('can close the category popup without saving, and gives the focus back', async () => {
    const app = await open('/medicine-master', ['view', 'edit']);
    await openCategoryForm(app, 'Rename antibiotics');

    app.button('Cancel')!.click();

    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() => expect(document.activeElement).toBe(app.labelled('Rename antibiotics')));
  });

  it.each([
    [409, { code: 'category_exists', message: 'Category already exists.' }, true],
    [404, { code: 'not_found', message: 'That category was not found.' }, true],
    [400, { details: [{ field: 'body.name', message: 'Enter a name.' }] }, false],
  ])(
    'says in the category popup about a %s refusal, keeping what was typed',
    async (status, error, stale) => {
      const app = await open('/medicine-master', ['view', 'edit']);
      await openCategoryForm(app, 'Rename antibiotics');
      app.type('Name', 'Pain Killer');

      saveCategory(app);
      const request = await app.sent();
      request.flush({ error }, { status, statusText: 'Refused' });

      // A stale list is read again.
      expect(app.reads()).toBe(stale ? 1 : 0);
      const message = 'details' in error ? error.details![0]!.message : error.message;
      await app.shows(() => expect(app.text('dialog [role="alert"]')).toBe(message));
      expect(app.field('Name').value).toBe('Pain Killer');
    },
  );

  it('keeps the focus on the page when the category being renamed is gone', async () => {
    const app = await open('/medicine-master', ['view', 'add', 'edit']);
    await openCategoryForm(app, 'Rename antibiotics');

    saveCategory(app);
    const request = await app.sent();
    const error = {
      code: 'not_found',
      message: 'That category was not found.',
    };
    request.flush({ error }, { status: 404, statusText: 'Not Found' });
    app.reads({ ...LIST, categories: [category('Pain Killer')] });
    await app.shows(() => expect(app.categories()).toHaveLength(1));
    app.button('Cancel')!.click();

    await app.shows(() => expect(document.activeElement).toBe(app.button('Add category')));
  });

  /** Opens the category, and the popup editing the Medicine in it. */
  const openEdit = async (app: Page, name: string, of = 'Crocin 500 mg Tablet') => {
    await seeCategory(app, name);
    app.labelled(`Edit ${of}`)!.click();
    await app.shows(() => expect(app.element.querySelector('dialog form')).not.toBeNull());
  };
  const CROCIN = LIST.medicines[0]!;
  const URL = '/api/medicines/Crocin%20500%20mg';
  const EDITOR: Action[] = ['view', 'edit'];

  it('offers Edit only with the Edit right', async () => {
    const app = await open('/medicine-master', ['view', 'add']);

    await seeCategory(app, 'Pain Killer');

    expect(app.labelled('Edit Crocin 500 mg Tablet')).toBeUndefined();
  });

  it('opens the popup with the present details', async () => {
    const app = await open('/medicine-master', EDITOR);

    await openEdit(app, 'Pain Killer', 'Crocin 50 mg Syrup');

    expect(app.text('dialog h2')).toBe('Edit medicine');
    expect(
      ['Name', 'Category', 'Strength', 'Form', 'Drug class', 'Status'].map(
        (label) => app.field(label).value,
      ),
    ).toEqual(['Crocin', 'Pain Killer', '50 mg', 'Syrup', 'Analgesic', 'inactive']);
    expect(app.suggestions('Category')).toEqual(['antibiotics', 'Pain Killer']);
  });

  it('saves the changes, moving the Medicine, and says so', async () => {
    const app = await open('/medicine-master', EDITOR);
    await closeCategory(app, 'antibiotics');
    await openEdit(app, 'Pain Killer');
    app.type('Category', 'antibiotics');
    app.type('Strength', '650 mg');

    app.save();
    const request = await app.sent();

    expect(request.request.method).toBe('PUT');
    expect(request.request.url).toBe(URL);
    expect(request.request.body).toEqual({
      name: 'Crocin',
      category: 'antibiotics',
      strength: '650 mg',
      form: 'Tablet',
      drugClass: 'Analgesic',
      status: 'active',
    });
    request.flush({
      category: category('antibiotics'),
      medicine: { ...CROCIN, categoryId: 'antibiotics', strength: '650 mg' },
    });
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.categories()).toEqual(['antibiotics 2 medicines', 'Pain Killer 2 medicines']);
      expect(app.text('[role="status"].done')).toBe('Crocin was saved.');
    });
    // The category it went to is closed, so the focus goes to that.
    await app.shows(() => expect(document.activeElement).toBe(app.toggle('antibiotics')));
  });

  it('puts a changed Medicine in its new place, with its button focused', async () => {
    const app = await open('/medicine-master', EDITOR);
    await openEdit(app, 'Pain Killer');
    app.type('Name', 'Anacin');

    app.save();
    const request = await app.sent();
    // Not changed, so not sent: it may have been renamed by now.
    expect(request.request.body).not.toHaveProperty('category');
    request.flush({
      category: category('Pain Killer'),
      medicine: { ...CROCIN, name: 'Anacin' },
    });

    await app.shows(() =>
      expect(app.rows().map((row) => row[0])).toEqual(['Azee', 'Anacin', 'brufen', 'Crocin']),
    );
    await app.shows(() =>
      expect(document.activeElement).toBe(app.labelled('Edit Anacin 500 mg Tablet')),
    );
  });

  it('gives the focus back to Edit when closed without saving', async () => {
    const app = await open('/medicine-master', EDITOR);
    await openEdit(app, 'Pain Killer');

    app.button('Cancel')!.click();

    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() =>
      expect(document.activeElement).toBe(app.labelled('Edit Crocin 500 mg Tablet')),
    );
  });

  it.each([
    [409, { code: 'medicine_exists', message: 'Medicine already exists.' }],
    [404, { code: 'not_found', message: 'That medicine was not found.' }],
  ])('reads a stale list again on a %s refusal, keeping what was typed', async (status, error) => {
    const app = await open('/medicine-master', EDITOR);
    await openEdit(app, 'Pain Killer');
    app.type('Name', 'Dolo');

    app.save();
    (await app.sent()).flush({ error }, { status, statusText: 'Refused' });
    // Someone else has renamed the category meanwhile.
    const renamed = { ...category('Pain Killer'), name: 'Aches' };
    expect(app.reads({ ...LIST, categories: [renamed, category('antibiotics')] })).toBe(1);

    await app.shows(() => {
      expect(app.categories()[0]).toBe('Aches 3 medicines');
      expect(app.text('dialog [role="alert"]')).toBe(error.message);
    });
    expect(app.field('Name').value).toBe('Dolo');
    expect(app.field('Category').value).toBe('Pain Killer');
  });

  it('keeps the focus on the page when the Medicine being edited is gone', async () => {
    const app = await open('/medicine-master', EDITOR);
    await openEdit(app, 'Pain Killer');

    app.save();
    const error = {
      code: 'not_found',
      message: 'That medicine was not found.',
    };
    (await app.sent()).flush({ error }, { status: 404, statusText: 'Not Found' });
    app.reads({ ...LIST, medicines: LIST.medicines.slice(1) });
    await app.shows(() => expect(app.categories()[1]).toBe('Pain Killer 2 medicines'));
    app.button('Cancel')!.click();

    await app.shows(() => expect(document.activeElement).toBe(app.toggle('Pain Killer')));
  });

  /** Waits for the search box, and types in it. */
  const search = async (app: Page, value: string) => {
    await app.shows(() => expect(app.field('Search')).toBeDefined());
    app.type('Search', value);
  };
  const names = (app: Page) => app.rows().map((row) => row[0]);
  const NO_MATCH = 'No medicine matches your search.';

  it.each([
    ['a name', ' BRUF ', ['brufen 400 mg']],
    ['a Strength', '50 MG', ['Crocin 50 mg']],
    ['a Form', 'syr', ['Crocin 50 mg']],
    ['a Drug class', 'nsaid', ['brufen 400 mg']],
  ])('searches by %s, ignoring capitals, with View only', async (_, value, found) => {
    const app = await open('/medicine-master', ['view']);

    await search(app, value);

    // The category is open, and still counts all its Medicines.
    await app.shows(() => expect(app.rows().map((row) => `${row[0]} ${row[1]}`)).toEqual(found));
    expect(app.categories()).toEqual(['Pain Killer 3 medicines']);
  });

  it('shows all the Medicines of a matching category', async () => {
    const app = await open('/medicine-master', ['view']);

    await search(app, 'PAIN');

    await app.shows(() => expect(names(app)).toEqual(['brufen', 'Crocin', 'Crocin']));
    expect(app.categories()).toEqual(['Pain Killer 3 medicines']);
  });

  it('shows the whole tree again, as it was, when the search is cleared', async () => {
    const app = await open();
    await closeCategory(app, 'Pain Killer');
    await search(app, 'crocin');
    await app.shows(() => expect(names(app)).toEqual(['Crocin', 'Crocin']));

    await search(app, '');

    await app.shows(() => expect(app.categories()).toHaveLength(2));
    expect(names(app)).toEqual(['Azee']);
    expect(app.toggle('Pain Killer').getAttribute('aria-expanded')).toBe('false');
  });

  it('can close a category while searching, until the search changes', async () => {
    const app = await open();
    await search(app, 'crocin');
    await app.shows(() => expect(names(app)).toHaveLength(2));

    app.toggle('Pain Killer').click();

    await app.shows(() => expect(names(app)).toEqual([]));
    expect(app.toggle('Pain Killer').getAttribute('aria-expanded')).toBe('false');
    await search(app, 'croc');
    await app.shows(() => expect(names(app)).toHaveLength(2));
  });

  it('says, and announces, that a search matches nothing', async () => {
    const app = await open();
    await app.shows(() => expect(app.field('Search')).toBeDefined());
    // There before it has anything to say, so that the change is announced.
    const status = app.element.querySelector('[role="status"].no-match')!;
    expect(status.textContent!.trim()).toBe('');

    await search(app, 'zzz');

    await app.shows(() => expect(status.textContent!.trim()).toBe(NO_MATCH));
    expect(app.categories()).toEqual([]);
    expect(app.element.textContent).not.toContain('No medicines yet.');
  });

  it('never finds what is deleted', async () => {
    const app = await open('/medicine-master', ['view', 'delete'], {
      categories: [...LIST.categories, { ...category('Zinc'), deleted: true }],
      medicines: [
        ...LIST.medicines,
        { ...medicine('Zincovit', 'antibiotics'), deleted: true },
        { ...medicine('Zinc', 'Zinc'), deleted: true },
      ],
    });

    await search(app, 'zinc');

    await app.shows(() => expect(app.element.textContent).toContain(NO_MATCH));
    expect(app.categories()).toEqual([]);
  });

  it('focuses the search box when the edited Medicine no longer matches', async () => {
    const app = await open('/medicine-master', ['view', 'edit']);
    await search(app, 'brufen');
    await app.shows(() => expect(app.labelled('Edit brufen 400 mg Tablet')).toBeDefined());
    app.labelled('Edit brufen 400 mg Tablet')!.click();
    await app.shows(() => expect(app.element.querySelector('dialog form')).not.toBeNull());
    app.type('Name', 'Ibugesic');

    app.save();
    (await app.sent()).flush({
      category: category('Pain Killer'),
      medicine: { ...LIST.medicines[2]!, name: 'Ibugesic' },
    });

    await app.shows(() => expect(document.activeElement).toBe(app.field('Search')));
  });

  it('focuses the search box when the renamed category no longer matches', async () => {
    const app = await open('/medicine-master', ['view', 'add', 'edit']);
    await search(app, 'antibiotics');
    await openCategoryForm(app, 'Rename antibiotics');
    app.type('Name', 'Infections');

    saveCategory(app);
    (await app.sent()).flush({
      ...category('antibiotics'),
      name: 'Infections',
    });

    await app.shows(() => expect(document.activeElement).toBe(app.field('Search')));
  });

  const DELETER: Action[] = ['view', 'delete'];
  const GONE = {
    ...medicine('Dolo', 'Pain Killer', '650 mg', 'Tablet', 'Analgesic', 'inactive'),
    deleted: true,
  };
  const WITH_GONE = { ...LIST, medicines: [...LIST.medicines, GONE] };
  const deleting = () => open('/medicine-master', DELETER, WITH_GONE);
  const BRUFEN = LIST.medicines[2]!;

  const deletedRows = (app: Page) =>
    app
      .all('[aria-labelledby="deleted-medicines"] li')
      .map((item) => [...item.querySelectorAll('span')].map((part) => part.textContent!.trim()));

  const showDeleted = async (app: Page) => {
    await app.shows(() => expect(app.button('Show deleted')).toBeDefined());
    app.button('Show deleted')!.click();
    await app.shows(() => expect(app.element.querySelector('.deleted')).not.toBeNull());
  };

  /** Presses Delete on brufen, or Restore on Dolo, and waits for the popup. */
  const ask = async (app: Page, action: 'Delete' | 'Restore') => {
    if (action === 'Delete') await seeCategory(app, 'Pain Killer');
    else await showDeleted(app);
    const label =
      action === 'Delete' ? 'Delete brufen 400 mg Tablet' : 'Restore Dolo 650 mg Tablet';
    const opener = () => app.labelled(label)!;
    await app.shows(() => expect(opener()).toBeDefined());
    opener().click();
    await app.shows(() => expect(app.element.querySelector('dialog')).not.toBeNull());
    return opener;
  };

  const confirm = (app: Page, name: 'Delete medicine' | 'Restore medicine') =>
    app.button(name)!.click();

  it('shows deleted Medicines, with their category, only when asked to', async () => {
    const app = await deleting();
    await app.shows(() => expect(app.button('Show deleted')).toBeDefined());
    expect(app.element.querySelector('.deleted')).toBeNull();

    await showDeleted(app);

    expect(app.text('#deleted-medicines')).toBe('Deleted Medicines');
    expect(deletedRows(app)).toEqual([['Dolo 650 mg Tablet', 'Pain Killer']]);
    expect(app.button('Show deleted')!.getAttribute('aria-expanded')).toBe('true');
    app.button('Show deleted')!.click();
    await app.shows(() => expect(app.element.querySelector('.deleted')).toBeNull());
  });

  it('says when nothing is deleted', async () => {
    const app = await open('/medicine-master', ['view']);

    await showDeleted(app);

    expect(app.text('[aria-labelledby="deleted-medicines"] p')).toBe('No deleted medicines.');
  });

  it('offers Delete and Restore only with the Delete right', async () => {
    const app = await open('/medicine-master', ['view', 'add', 'edit'], WITH_GONE);
    await seeCategory(app, 'Pain Killer');

    await showDeleted(app);

    expect(deletedRows(app)).toHaveLength(1);
    expect(app.button('Delete')).toBeUndefined();
    expect(app.button('Restore')).toBeUndefined();
  });

  it.each([
    ['Delete', 'Delete medicine', 'Delete brufen 400 mg Tablet? Its record is kept'],
    ['Restore', 'Restore medicine', 'Restore Dolo 650 mg Tablet? It returns to Pain Killer'],
  ] as const)('asks before %s, and cancelling changes nothing', async (action, heading, text) => {
    const app = await deleting();

    const opener = await ask(app, action);

    expect(app.text('dialog h2')).toBe(heading);
    expect(app.text('dialog p')).toContain(text);
    await app.shows(() => expect(document.activeElement).toBe(app.button('Cancel')));
    app.button('Cancel')!.click();
    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() => expect(document.activeElement).toBe(opener()));
    expect(app.categories()).toContain('Pain Killer 3 medicines');
  });

  it('deletes a Medicine once confirmed, says so, and focuses its category', async () => {
    const app = await deleting();
    await ask(app, 'Delete');

    confirm(app, 'Delete medicine');
    const request = await app.sent();

    expect(request.request.method).toBe('DELETE');
    expect(request.request.url).toBe('/api/medicines/brufen%20400%20mg');
    request.flush({
      category: category('Pain Killer'),
      medicine: { ...BRUFEN, deleted: true },
    });
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.categories()).toContain('Pain Killer 2 medicines');
      expect(names(app)).toEqual(['Azee', 'Crocin', 'Crocin']);
      expect(app.text('[role="status"].done')).toBe('brufen 400 mg Tablet was deleted.');
    });
    await app.shows(() => expect(document.activeElement).toBe(app.toggle('Pain Killer')));
    await showDeleted(app);
    expect(deletedRows(app).map((row) => row[0])).toEqual([
      'brufen 400 mg Tablet',
      'Dolo 650 mg Tablet',
    ]);
  });

  it('restores a Medicine as it was, and focuses its row in the opened category', async () => {
    const app = await deleting();
    await ask(app, 'Restore');

    confirm(app, 'Restore medicine');
    const request = await app.sent();

    expect(request.request.method).toBe('POST');
    expect(request.request.url).toBe('/api/medicines/Dolo%20650%20mg/restore');
    request.flush({
      category: category('Pain Killer'),
      medicine: { ...GONE, deleted: false },
    });
    await app.shows(() => {
      expect(app.rows()).toContainEqual(['Dolo', '650 mg', 'Tablet, Analgesic', 'Inactive']);
      expect(deletedRows(app)).toEqual([]);
      expect(app.text('[role="status"].done')).toBe('Dolo 650 mg Tablet was restored.');
    });
    await app.shows(() =>
      expect(document.activeElement).toBe(app.labelled('Delete Dolo 650 mg Tablet')),
    );
  });

  it.each([
    ['Delete', 'not_found', 'That medicine was not found.', 404],
    ['Restore', 'not_deleted', 'That medicine has already been restored.', 409],
  ] as const)(
    'reads the list again when %s is out of date',
    async (action, code, message, status) => {
      const app = await deleting();
      await ask(app, action);

      confirm(app, `${action} medicine`);
      (await app.sent()).flush({ error: { code, message } }, { status, statusText: 'Refused' });

      await vi.waitFor(() => expect(app.reads({ ...LIST, medicines: [] })).toBe(1));
      await app.shows(() => expect(app.categories()).toContain('Pain Killer 0 medicines'));
      expect(app.text('dialog [role="alert"]')).toBe(message);
    },
  );

  const ZINC = { ...category('Zinc'), deleted: true };
  const WITH_EMPTY = {
    categories: [...LIST.categories, category('Fever'), ZINC],
    medicines: [...LIST.medicines, { ...medicine('Dolo', 'Fever'), deleted: true }],
  };
  const emptied = (rights: Action[] = DELETER) => open('/medicine-master', rights, WITH_EMPTY);

  const press = async (app: Page, label: string) => {
    await app.shows(() => expect(app.labelled(label)).toBeDefined());
    app.labelled(label)!.click();
  };
  const askCategory = async (app: Page, label: string) => {
    if (label.startsWith('Restore')) await showDeleted(app);
    await press(app, label);
    await app.shows(() => expect(app.element.querySelector('dialog')).not.toBeNull());
  };
  const deletedCategories = (app: Page) =>
    app
      .all('[aria-labelledby="deleted-categories"] li span')
      .map((part) => part.textContent!.trim());

  it('lists deleted categories apart, and leaves them out of the tree and suggestions', async () => {
    const app = await emptied(['view', 'add']);

    await showDeleted(app);

    expect(app.text('#deleted-categories')).toBe('Deleted Categories');
    expect(deletedCategories(app)).toEqual(['Zinc']);
    expect(app.categories()).toEqual([
      'antibiotics 1 medicine',
      'Fever 0 medicines',
      'Pain Killer 3 medicines',
    ]);
    await app.openForm();
    expect(app.suggestions('Category')).toEqual(['antibiotics', 'Fever', 'Pain Killer']);
  });

  it('says when no category is deleted', async () => {
    const app = await open('/medicine-master', ['view']);

    await showDeleted(app);

    expect(app.text('[aria-labelledby="deleted-categories"] p')).toBe('No deleted categories.');
  });

  it('offers Delete and Restore on categories only with the Delete right', async () => {
    const app = await emptied(['view', 'add', 'edit']);

    await showDeleted(app);

    expect(app.labelled('Delete Fever category')).toBeUndefined();
    expect(app.labelled('Restore Zinc category')).toBeUndefined();
  });

  it('offers Delete only on a category without Medicines', async () => {
    const app = await emptied();

    await app.shows(() => expect(app.labelled('Delete Fever category')).toBeDefined());

    expect(app.labelled('Delete Pain Killer category')).toBeUndefined();
  });

  it.each([
    ['Delete Fever category', 'Delete category', 'Delete Fever? Its record is kept'],
    [
      'Restore Zinc category',
      'Restore category',
      'Restore Zinc? Its deleted medicines stay deleted.',
    ],
  ])('asks before %s, and cancelling changes nothing', async (label, heading, text) => {
    const app = await emptied();

    await askCategory(app, label);

    expect(app.text('dialog h2')).toBe(heading);
    expect(app.text('dialog p')).toContain(text);
    app.button('Cancel')!.click();
    await app.shows(() => expect(app.element.querySelector('dialog')).toBeNull());
    await app.shows(() => expect(document.activeElement).toBe(app.labelled(label)));
    expect(app.categories()).toHaveLength(3);
  });

  it('deletes a category whose Medicines are all deleted, and says so', async () => {
    const app = await emptied();
    await askCategory(app, 'Delete Fever category');

    app.button('Delete category')!.click();
    const request = await app.sent();

    expect(request.request.method).toBe('DELETE');
    expect(request.request.url).toBe('/api/medicines/categories/Fever');
    request.flush({ ...category('Fever'), deleted: true });
    await app.shows(() => {
      expect(app.element.querySelector('dialog')).toBeNull();
      expect(app.categories()).toHaveLength(2);
      expect(app.text('[role="status"].done')).toBe('Fever was deleted.');
    });
    await app.shows(() => expect(document.activeElement).toBe(app.field('Search')));
    await showDeleted(app);
    expect(deletedCategories(app)).toEqual(['Fever', 'Zinc']);
  });

  it('restores a category, and focuses it', async () => {
    const app = await emptied();
    await askCategory(app, 'Restore Zinc category');

    app.button('Restore category')!.click();
    const request = await app.sent();

    expect(request.request.method).toBe('POST');
    expect(request.request.url).toBe('/api/medicines/categories/Zinc/restore');
    request.flush(category('Zinc'));
    await app.shows(() => {
      expect(app.categories()).toContain('Zinc 0 medicines');
      expect(deletedCategories(app)).toEqual([]);
      expect(app.text('[role="status"].done')).toBe('Zinc was restored.');
    });
    await app.shows(() => expect(document.activeElement).toBe(app.toggle('Zinc')));
  });

  it.each([
    ['Delete Fever category', 'category_has_medicines', 'Move or delete its medicines first.', 409],
    ['Delete Fever category', 'not_found', 'That category was not found.', 404],
    ['Restore Zinc category', 'not_deleted', 'That category has already been restored.', 409],
  ])('reads the list again when %s is refused as %s', async (label, code, message, status) => {
    const app = await emptied();
    await askCategory(app, label);

    app.button(`${label.split(' ')[0]} category`)!.click();
    (await app.sent()).flush({ error: { code, message } }, { status, statusText: 'Refused' });

    await vi.waitFor(() => expect(app.reads(LIST)).toBe(1));
    await app.shows(() => expect(app.categories()).toHaveLength(2));
    expect(app.text('dialog [role="alert"]')).toBe(message);
  });

  it('says a deleted category will be restored with its Medicine, and shows both', async () => {
    const gone = { ...medicine('Zincovit', 'Zinc'), deleted: true };
    const app = await open('/medicine-master', DELETER, {
      categories: [ZINC],
      medicines: [gone],
    });
    await askCategory(app, 'Restore Zincovit');
    expect(app.text('dialog p')).toContain('The Zinc category is deleted, and is restored too.');

    app.button('Restore medicine')!.click();
    (await app.sent()).flush({
      category: category('Zinc'),
      medicine: { ...gone, deleted: false },
    });

    await app.shows(() => {
      expect(app.categories()).toEqual(['Zinc 1 medicine']);
      expect(deletedCategories(app)).toEqual([]);
      expect(names(app)).toEqual(['Zincovit']);
    });
  });

  const ADDER: Action[] = ['view', 'add', 'delete'];
  const OLD = {
    ...medicine('Zincovit', 'Zinc', '5 mg', 'Tablet'),
    deleted: true,
  };
  const WITH_ZINC = {
    categories: [...LIST.categories, ZINC],
    medicines: [...LIST.medicines, OLD],
  };
  const MEDICINE_GONE = {
    code: 'medicine_deleted',
    message: 'This medicine was deleted. Restore it instead.',
    medicine: OLD,
    category: ZINC,
  };
  const CATEGORY_GONE = {
    code: 'category_deleted',
    message: 'This category was deleted. Restore it instead.',
    category: ZINC,
  };
  const TYPED = {
    Name: 'Zincovit',
    Category: 'zinc',
    Strength: '5 mg',
    Form: 'Tablet',
  };
  const restoreInForm = (app: Page) =>
    app.element.querySelector<HTMLButtonElement>('dialog button[data-restore-instead]');
  const dialogs = (app: Page) => app.all('dialog');

  /** Sends what was typed, and refuses it. */
  const refuseWith = async (app: Page, error: object) => {
    app.save();
    (await app.sent()).flush({ error }, { status: 409, statusText: 'Conflict' });
  };

  /** Fills the add-medicine popup, and waits for the offer the refusal brings. */
  const offered = async (error: object, list: object = WITH_ZINC) => {
    const app = await open('/medicine-master', ADDER, list);
    await app.openForm();
    for (const [label, value] of Object.entries(TYPED)) app.type(label, value);
    await refuseWith(app, error);
    app.reads(WITH_ZINC);
    await app.shows(() => expect(restoreInForm(app)).not.toBeNull());
    return app;
  };

  it.each([
    ['is listed', WITH_ZINC],
    ['is not yet listed', LIST],
  ])('restores from the add popup a Medicine that %s', async (_, list) => {
    const app = await offered(MEDICINE_GONE, list);
    expect(app.errorOf('Name')).toBe(MEDICINE_GONE.message);

    restoreInForm(app)!.click();
    await app.shows(() => expect(app.text('dialog h2')).toBe('Restore medicine'));
    // What was typed is discarded with the add popup.
    expect(dialogs(app)).toHaveLength(1);
    expect(app.text('dialog p')).toContain('The Zinc category is deleted, and is restored too.');
    app.button('Restore medicine')!.click();
    const request = await app.sent();

    expect(request.request.url).toBe('/api/medicines/Zincovit%205%20mg/restore');
    request.flush({
      category: category('Zinc'),
      medicine: { ...OLD, deleted: false },
    });
    await app.shows(() => {
      expect(app.categories()).toContain('Zinc 1 medicine');
      expect(app.text('[role="status"].done')).toBe('Zincovit 5 mg Tablet was restored.');
    });
    await app.shows(() =>
      expect(document.activeElement).toBe(app.labelled('Delete Zincovit 5 mg Tablet')),
    );
  });

  it('focuses Add medicine when restoring the Medicine is cancelled', async () => {
    const app = await offered(MEDICINE_GONE);
    restoreInForm(app)!.click();
    await app.shows(() => expect(app.text('dialog h2')).toBe('Restore medicine'));

    app.button('Cancel')!.click();

    await app.shows(() => expect(dialogs(app)).toHaveLength(0));
    await app.shows(() => expect(document.activeElement).toBe(app.button('Add medicine')));
  });

  it('restores a category over the add-medicine popup, which can then be saved', async () => {
    const app = await offered(CATEGORY_GONE);
    expect(app.errorOf('Category')).toBe(CATEGORY_GONE.message);

    restoreInForm(app)!.click();
    await app.shows(() => expect(dialogs(app)).toHaveLength(2));
    app.button('Restore category')!.click();
    const request = await app.sent();

    expect(request.request.url).toBe('/api/medicines/categories/Zinc/restore');
    request.flush(category('Zinc'));
    await app.shows(() => {
      expect(dialogs(app)).toHaveLength(1);
      expect(app.text('dialog [role="status"]')).toBe('Zinc was restored.');
      expect(app.categories()).toContain('Zinc 0 medicines');
    });
    expect(restoreInForm(app)).toBeNull();
    expect(app.errorOf('Category')).toBeNull();
    for (const [label, value] of Object.entries(TYPED)) expect(app.field(label).value).toBe(value);
    await app.shows(() => expect(document.activeElement).toBe(app.button('Save medicine')));
    app.save();
    expect((await app.sent()).request.body).toMatchObject({ category: 'zinc' });
  });

  it('keeps the offer when restoring the category is cancelled', async () => {
    const app = await offered(CATEGORY_GONE);
    restoreInForm(app)!.click();
    await app.shows(() => expect(dialogs(app)).toHaveLength(2));

    dialogs(app)[1]!.querySelector<HTMLButtonElement>('form button[type="button"]')!.click();

    await app.shows(() => expect(dialogs(app)).toHaveLength(1));
    expect(app.field('Name').value).toBe('Zincovit');
    await app.shows(() => expect(document.activeElement).toBe(restoreInForm(app)));
  });

  it.each([
    [MEDICINE_GONE, 'Name', 'Dolo'],
    [MEDICINE_GONE, 'Strength', '10 mg'],
    [MEDICINE_GONE, 'Form', 'Syrup'],
    [CATEGORY_GONE, 'Category', 'Fever'],
  ])('removes the offer of %# when %s is changed', async (error, label, value) => {
    const app = await offered(error);

    app.type(label, value);

    await app.shows(() => expect(restoreInForm(app)).toBeNull());
  });

  it('keeps the offer when a field not refused is changed', async () => {
    const app = await offered(CATEGORY_GONE);

    app.type('Name', 'Zinc plus');
    await app.shows(() => expect(restoreInForm(app)).not.toBeNull());
  });

  it('restores a category from the Add category popup, discarding what was typed', async () => {
    const app = await open('/medicine-master', ADDER, WITH_ZINC);
    await openCategoryForm(app, 'Add category');
    app.type('Name', 'zinc');
    saveCategory(app);
    (await app.sent()).flush({ error: CATEGORY_GONE }, { status: 409, statusText: 'Conflict' });
    app.reads();
    await app.shows(() => expect(restoreInForm(app)).not.toBeNull());
    expect(app.text('dialog [role="alert"]')).toBe(CATEGORY_GONE.message);

    restoreInForm(app)!.click();
    await app.shows(() => expect(app.text('dialog h2')).toBe('Restore category'));
    expect(dialogs(app)).toHaveLength(1);
    app.button('Restore category')!.click();
    (await app.sent()).flush(category('Zinc'));

    await app.shows(() => expect(app.text('[role="status"].done')).toBe('Zinc was restored.'));
    await app.shows(() => expect(document.activeElement).toBe(app.toggle('Zinc')));
  });

  it('removes the offer in the category popup when the name is changed', async () => {
    const app = await open('/medicine-master', ADDER, WITH_ZINC);
    await openCategoryForm(app, 'Add category');
    saveCategory(app);
    (await app.sent()).flush({ error: CATEGORY_GONE }, { status: 409, statusText: 'Conflict' });
    await app.shows(() => expect(restoreInForm(app)).not.toBeNull());

    app.type('Name', 'Zinc plus');

    await app.shows(() => expect(restoreInForm(app)).toBeNull());
  });

  const ASK = 'This was deleted. Ask someone who can restore it.';

  it.each([
    ['medicine_deleted_ask', ASK, 'Name'],
    ['category_deleted_ask', ASK, 'Category'],
    ['deleted_medicine_details', 'A deleted medicine has these details.', 'Name'],
    ['deleted_category_name', 'A deleted category has this name.', 'Category'],
  ])('says %s beside its field, without Restore', async (code, message, label) => {
    const app = await open('/medicine-master', ['view', 'add']);
    await app.openForm();
    fill(app);

    await refuseWith(app, { code, message });

    expect(app.reads()).toBe(1);
    await app.shows(() => expect(app.errorOf(label)).toBe(message));
    expect(restoreInForm(app)).toBeNull();
    expect(app.field('Name').value).toBe('Cetzine');
  });

  it.each([
    ['category_deleted_ask', ASK],
    ['deleted_category_name', 'A deleted category has this name.'],
  ])('says %s in the category popup, without Restore', async (code, message) => {
    const app = await open('/medicine-master', ['view', 'edit']);
    await openCategoryForm(app, 'Rename antibiotics');

    saveCategory(app);
    (await app.sent()).flush({ error: { code, message } }, { status: 409, statusText: 'Conflict' });

    expect(app.reads()).toBe(1);
    await app.shows(() => expect(app.text('dialog [role="alert"]')).toBe(message));
    expect(app.field('Name').getAttribute('aria-invalid')).toBe('true');
    expect(restoreInForm(app)).toBeNull();
  });
});
