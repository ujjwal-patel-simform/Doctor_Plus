import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { Action } from '../../core/api.service';
import { errorInterceptor } from '../../core/error.interceptor';
import { sessionWith } from '../../testing/session';

const ROLES = [
  { id: 'r1', builtIn: 'admin', name: 'Admin', deleted: false, rights: {} },
  {
    id: 'r2',
    builtIn: 'doctor',
    name: 'Doctor',
    deleted: false,
    rights: { patients: ['view', 'add', 'edit', 'delete'] },
  },
  {
    id: 'r3',
    builtIn: 'manager',
    name: 'Front desk',
    deleted: false,
    rights: { receipts: ['view', 'edit'] },
  },
  { id: 'r4', builtIn: null, name: 'Nurse', deleted: true, rights: {} },
];

describe('Roles page', () => {
  /** Opens the url, answering every session request with these rights. */
  async function open(url: string, roleRights: Action[]) {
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
          request.flush(sessionWith({ roles: roleRights }));
        }
        for (const request of server.match({ method: 'GET', url: '/api/roles' })) {
          request.flush({ roles: ROLES });
        }
        for (const request of server.match('/api/health')) {
          request.flush({ status: 'ok', storage: 'ok' });
        }
        fixture.detectChanges();
        assertion();
      });

    const tabs = () => all<HTMLButtonElement>('[role="tab"]');
    const boxes = () => all<HTMLInputElement>('input[type="checkbox"]');
    const rows = () =>
      all('tbody tr').map((row) => [
        row.querySelector('th')!.textContent!.trim(),
        [...row.querySelectorAll('input')]
          .filter((box) => box.checked)
          .map((box) => box.getAttribute('aria-label')!.split(' ')[0]),
      ]);
    const links = () => all('app-sidebar a').map((link) => link.textContent!.trim());

    const box = (label: string) =>
      element.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
    const ticked = (module: string) => rows().find(([name]) => name === module)![1];
    const matching = (method: string) => server.match((request) => request.method === method);
    const saves = () => matching('PUT');
    /** The save the page is waiting on. There must be exactly one. */
    const save = async () => {
      let found: ReturnType<typeof saves> = [];
      await vi.waitFor(() => expect((found = saves())).toHaveLength(1));
      return found[0]!;
    };
    /** Opens the Role's tab once the tabs are there. */
    const openTab = async (name: string) => {
      const tab = () => tabs().find((t) => t.textContent!.trim() === name);
      await shows(() => expect(tab()).toBeDefined());
      tab()!.click();
      await shows(() => expect(boxes()).toHaveLength(40));
    };

    return {
      ...{ router, element, all, shows, tabs, boxes, rows, links },
      ...{ box, ticked, matching, saves, save, openTab },
    };
  }

  const ADMIN: Action[] = ['view', 'add', 'edit', 'delete'];

  it('is linked from the sidebar for Admin', async () => {
    const app = await open('/', ADMIN);

    await app.shows(() => expect(app.links()).toEqual(['System status', 'Roles']));
  });

  it('is not linked for others, and its address takes them to System status', async () => {
    const app = await open('/roles', []);

    await app.shows(() =>
      expect(app.element.querySelector('h1')?.textContent).toBe('System status'),
    );
    expect(app.router.url).toBe('/');
    expect(app.links()).toEqual(['System status']);
  });

  it('has a tab for each Role that is not deleted, opening on Admin', async () => {
    const app = await open('/roles', ADMIN);

    await app.shows(() =>
      expect(app.tabs().map((tab) => tab.textContent!.trim())).toEqual([
        'Admin',
        'Doctor',
        'Front desk',
      ]),
    );
    expect(document.title).toBe('Roles - Doctor+');
    expect(app.tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
      'false',
    ]);
  });

  it("describes Admin's fixed rights, with no tick boxes", async () => {
    const app = await open('/roles', ADMIN);

    await app.shows(() =>
      expect(app.element.querySelector('[role="tabpanel"]')?.textContent?.trim()).toBe(
        'Admin manages users, Roles and clinic setup, and can view, but not change, the dashboard and all records. These rights are fixed.',
      ),
    );
    expect(app.boxes()).toHaveLength(0);
  });

  it("shows every Module with its four boxes on a Role's tab", async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));

    app.tabs()[1]!.click();

    await app.shows(() =>
      expect(app.rows()).toEqual([
        ['Dashboard', []],
        ['Today’s queue', []],
        ['Patients', ['View', 'Add', 'Edit', 'Delete']],
        ['Prescriptions', []],
        ['Receipts', []],
        ['Patient reports', []],
        ['All records', []],
        ['Medicine master', []],
        ['Disease master', []],
        ['Report master', []],
      ]),
    );
    expect(app.boxes()).toHaveLength(40);
    expect(app.boxes()[0]!.getAttribute('aria-label')).toBe('View Dashboard');
    expect(app.all('thead th').map((cell) => cell.textContent!.trim())).toEqual([
      'Module',
      'View',
      'Add',
      'Edit',
      'Delete',
    ]);
  });

  it('labels the tabs and moves between them with the keyboard', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));
    const press = (key: string) =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    document.body.append(app.element);
    app.tabs()[0]!.focus();

    for (const [key, index] of [
      ['ArrowRight', 1],
      ['End', 2],
      ['ArrowRight', 0],
      ['ArrowLeft', 2],
      ['Home', 0],
      // The list runs downwards on a wide screen.
      ['ArrowDown', 1],
      ['ArrowUp', 0],
    ] as const) {
      press(key);
      await app.shows(() => expect(app.tabs()[index]!.getAttribute('aria-selected')).toBe('true'));
      expect(document.activeElement).toBe(app.tabs()[index]);
      // Only the selected tab is in the Tab key's order.
      expect(app.tabs().map((tab) => tab.tabIndex)).toEqual(
        [0, 1, 2].map((i) => (i === index ? 0 : -1)),
      );
      const panel = app.element.querySelector<HTMLElement>('[role="tabpanel"]')!;
      // Admin's panel has nothing to focus, so the panel itself takes focus.
      expect(panel.getAttribute('tabindex')).toBe(index === 0 ? '0' : null);
      expect(panel.getAttribute('aria-labelledby')).toBe(app.tabs()[index]!.id);
      expect(app.tabs()[index]!.getAttribute('aria-controls')).toBe(panel.id);
    }
    app.element.remove();
  });

  const answer = (receipts: Action[]) => ({ ...ROLES[2], rights: { receipts } });

  it('saves a tick at once, with the whole row', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');

    app.box('Delete Receipts').click();

    const save = await app.save();
    expect(save.request.url).toBe('/api/roles/r3/rights/receipts');
    expect(save.request.body).toEqual({ actions: ['view', 'edit', 'delete'] });
    save.flush(answer(['view', 'edit', 'delete']));
    await app.shows(() => expect(app.ticked('Receipts')).toEqual(['View', 'Edit', 'Delete']));
  });

  it.each(['Add', 'Edit', 'Delete'])('ticks View with %s', async (action) => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');

    app.box(`${action} Patients`).click();

    await app.shows(() => expect(app.ticked('Patients')).toEqual(['View', action]));
    expect((await app.save()).request.body).toEqual({ actions: ['view', action.toLowerCase()] });
  });

  it('clears the row when View is unticked', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');

    app.box('View Receipts').click();

    await app.shows(() => expect(app.ticked('Receipts')).toEqual([]));
    expect((await app.save()).request.body).toEqual({ actions: [] });
  });

  it('puts the boxes back as they were when saving fails', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    app.box('View Receipts').click();
    await app.shows(() => expect(app.ticked('Receipts')).toEqual([]));

    (await app.save()).flush(
      { error: { code: 'server_error', message: 'Something went wrong.' } },
      { status: 500, statusText: 'Server Error' },
    );

    await app.shows(() => expect(app.ticked('Receipts')).toEqual(['View', 'Edit']));
    expect(app.element.querySelector('[role="alert"]')?.textContent).toContain(
      'Something went wrong.',
    );
  });

  it("sends a row's quick ticks one after another, so the last one wins", async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');

    app.box('Add Receipts').click();
    await app.shows(() => expect(app.ticked('Receipts')).toEqual(['View', 'Add', 'Edit']));
    app.box('Delete Receipts').click();

    const first = await app.save();
    expect(app.saves()).toHaveLength(0);
    first.flush(answer(['view', 'add', 'edit']));

    const second = await app.save();
    expect(second.request.body).toEqual({ actions: ['view', 'add', 'edit', 'delete'] });
    expect(app.ticked('Receipts')).toEqual(['View', 'Add', 'Edit', 'Delete']);
    second.flush(answer(['view', 'add', 'edit', 'delete']));
    await app.shows(() =>
      expect(app.ticked('Receipts')).toEqual(['View', 'Add', 'Edit', 'Delete']),
    );
    expect(app.saves()).toHaveLength(0);
  });

  it('drops the waiting tick when the save before it fails', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    app.box('Add Receipts').click();
    await app.shows(() => expect(app.ticked('Receipts')).toContain('Add'));
    app.box('Delete Receipts').click();
    await app.shows(() => expect(app.ticked('Receipts')).toContain('Delete'));

    (await app.save()).error(new ProgressEvent('error'));

    await app.shows(() => expect(app.ticked('Receipts')).toEqual(['View', 'Edit']));
    expect(app.saves()).toHaveLength(0);
  });

  it("keeps a row's saved ticks when another row's older answer arrives later", async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    app.box('Add Receipts').click();
    const receipts = await app.save();
    app.box('View Patients').click();
    const patients = await app.save();
    const role = (rights: object) => ({ ...ROLES[2], rights });

    // The server saved Receipts first, but its answer is the last to arrive.
    patients.flush(role({ receipts: ['view', 'add', 'edit'], patients: ['view'] }));
    await app.shows(() => expect(app.ticked('Patients')).toEqual(['View']));
    receipts.flush(role({ receipts: ['view', 'add', 'edit'] }));

    await app.shows(() => expect(app.ticked('Receipts')).toEqual(['View', 'Add', 'Edit']));
    expect(app.ticked('Patients')).toEqual(['View']);
  });

  it('shows prescription writing as unavailable except on the Doctor tab', async () => {
    const app = await open('/roles', ADMIN);
    const unavailable = () =>
      app
        .boxes()
        .filter((box) => box.disabled)
        .map((box) => box.getAttribute('aria-label'));

    await app.openTab('Front desk');
    expect(unavailable()).toEqual([
      'Add Prescriptions',
      'Edit Prescriptions',
      'Delete Prescriptions',
    ]);
    const note = app.element.querySelector(
      `#${app.box('Add Prescriptions').getAttribute('aria-describedby')}`,
    );
    expect(note?.textContent?.trim()).toBe('Only a Doctor can write prescriptions.');

    await app.openTab('Doctor');
    await app.shows(() => expect(unavailable()).toEqual([]));
  });

  const NURSE = { id: 'r5', builtIn: null, name: 'Ward nurse', deleted: false, rights: {} };

  type Page = Awaited<ReturnType<typeof open>>;
  const field = (app: Page, id: string) => app.element.querySelector<HTMLInputElement>(`#${id}`)!;

  /** Types the name into the field and presses its form's button. */
  function submit(app: Page, id: string, name: string) {
    const input = field(app, id);
    input.value = name;
    input.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  }

  /** The one change of this kind the page has sent. */
  async function sent(app: Page, method: 'POST' | 'PATCH' | 'DELETE') {
    let found: ReturnType<Page['matching']> = [];
    await vi.waitFor(() => expect((found = app.matching(method))).toHaveLength(1));
    return found[0]!;
  }

  const refuse = (request: Awaited<ReturnType<typeof sent>>, code: string, message: string) =>
    request.flush({ error: { code, message } }, { status: 409, statusText: 'Conflict' });

  /** The alert the field points to. */
  const errorOf = (app: Page, id: string) => {
    const describedBy = field(app, id).getAttribute('aria-describedby');
    const message = describedBy ? app.element.querySelector(`#${describedBy}`) : null;
    expect(message?.getAttribute('role') ?? 'alert').toBe('alert');
    return message?.textContent?.trim() ?? null;
  };

  const tabNames = (app: Page) => app.tabs().map((tab) => tab.textContent!.trim());
  const selectedTab = (app: Page) =>
    app
      .tabs()
      .find((tab) => tab.getAttribute('aria-selected') === 'true')
      ?.textContent?.trim();

  it('adds a Role and opens its tab, with nothing ticked', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));
    expect(field(app, 'new-role').labels![0]!.textContent!.trim()).toBe('New Role name');

    submit(app, 'new-role', ' Ward nurse ');

    const request = await sent(app, 'POST');
    expect(request.request.url).toBe('/api/roles');
    expect(request.request.body).toEqual({ name: ' Ward nurse ' });
    request.flush(NURSE, { status: 201, statusText: 'Created' });
    await app.shows(() => expect(selectedTab(app)).toBe('Ward nurse'));
    expect(tabNames(app)).toEqual(['Admin', 'Doctor', 'Front desk', 'Ward nurse']);
    expect(app.boxes()).toHaveLength(40);
    expect(app.boxes().filter((box) => box.checked)).toHaveLength(0);
    expect(field(app, 'new-role').value).toBe('');
  });

  it('shows why a Role was not added beside the field, and only there', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));

    submit(app, 'new-role', 'doctor');
    refuse(await sent(app, 'POST'), 'name_taken', 'That name is already used by a Role.');

    await app.shows(() =>
      expect(errorOf(app, 'new-role')).toBe('That name is already used by a Role.'),
    );
    expect(field(app, 'new-role').getAttribute('aria-invalid')).toBe('true');
    expect(field(app, 'new-role').value).toBe('doctor');
    expect(app.all('[role="alert"]')).toHaveLength(1);

    submit(app, 'new-role', '');
    (await sent(app, 'POST')).flush(
      {
        error: {
          code: 'invalid_request',
          message: 'Some details are not valid.',
          details: [{ field: 'body.name', message: 'Enter a Role name.' }],
        },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    await app.shows(() => expect(errorOf(app, 'new-role')).toBe('Enter a Role name.'));
  });

  it('sends one Role when Add is pressed twice', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));

    submit(app, 'new-role', 'Ward nurse');
    submit(app, 'new-role', 'Ward nurse');

    await sent(app, 'POST');
    expect(app.matching('POST')).toHaveLength(0);
  });

  it('renames a Role, keeping its ticks', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    expect(field(app, 'role-name').value).toBe('Front desk');
    expect(field(app, 'role-name').labels![0]!.textContent!.trim()).toBe('Role name');

    submit(app, 'role-name', 'Reception ');

    const request = await sent(app, 'PATCH');
    expect(request.request.url).toBe('/api/roles/r3');
    expect(request.request.body).toEqual({ name: 'Reception ' });
    request.flush({ ...ROLES[2], name: 'Reception' });
    await app.shows(() => expect(selectedTab(app)).toBe('Reception'));
    expect(tabNames(app)).toEqual(['Admin', 'Doctor', 'Reception']);
    expect(field(app, 'role-name').value).toBe('Reception');
    expect(app.ticked('Receipts')).toEqual(['View', 'Edit']);
  });

  it('shows why a Role was not renamed beside its field, until another tab opens', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');

    submit(app, 'role-name', 'Doctor');
    refuse(await sent(app, 'PATCH'), 'name_taken', 'That name is already used by a Role.');

    await app.shows(() =>
      expect(errorOf(app, 'role-name')).toBe('That name is already used by a Role.'),
    );
    expect(app.all('[role="alert"]')).toHaveLength(1);

    await app.openTab('Doctor');
    await app.shows(() => expect(field(app, 'role-name').value).toBe('Doctor'));
    expect(errorOf(app, 'role-name')).toBeNull();
  });

  it('says beside the field that the server cannot be reached', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');

    submit(app, 'role-name', 'Reception');
    (await sent(app, 'PATCH')).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(errorOf(app, 'role-name')).toBe('Cannot reach the server. Check your connection.'),
    );
    expect(tabNames(app)).toEqual(['Admin', 'Doctor', 'Front desk']);
  });

  it('offers no rename on the Admin tab', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));

    expect(field(app, 'role-name')).toBeNull();
  });

  const button = (app: Page, name: string) =>
    app
      .all<HTMLButtonElement>('button')
      .find((b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === name);
  const restorable = (app: Page) =>
    app.all('.deleted li span').map((name) => name.textContent!.trim());

  /** Answers the confirmation the page asks for. */
  const answering = (yes: boolean) => vi.spyOn(window, 'confirm').mockReturnValue(yes);
  afterEach(() => vi.restoreAllMocks());

  it('deletes a Role once confirmed, moving it from the tabs to the deleted list', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    expect(restorable(app)).toEqual(['Nurse']);
    const confirm = answering(true);

    button(app, 'Delete Role')!.click();

    expect(confirm).toHaveBeenCalledWith(
      'Delete the Role “Front desk”? Its name and ticks are kept, and you can restore it.',
    );
    const request = await sent(app, 'DELETE');
    expect(request.request.url).toBe('/api/roles/r3');
    request.flush({ ...ROLES[2], deleted: true });
    await app.shows(() => expect(tabNames(app)).toEqual(['Admin', 'Doctor']));
    expect(selectedTab(app)).toBe('Admin');
    expect(restorable(app)).toEqual(['Front desk', 'Nurse']);
  });

  it('deletes nothing when the confirmation is refused', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    answering(false);

    button(app, 'Delete Role')!.click();

    expect(app.matching('DELETE')).toHaveLength(0);
    expect(tabNames(app)).toEqual(['Admin', 'Doctor', 'Front desk']);
  });

  it('says why a Role that a User holds was not deleted, and keeps its tab', async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    answering(true);

    button(app, 'Delete Role')!.click();
    const message = 'A User still holds that Role, so it cannot be deleted.';
    refuse(await sent(app, 'DELETE'), 'role_held', message);

    await app.shows(() =>
      expect(app.element.querySelector('[role="alert"]')?.textContent).toContain(message),
    );
    expect(selectedTab(app)).toBe('Front desk');
    expect(restorable(app)).toEqual(['Nurse']);
  });

  it("waits for a Role's ticks to be saved before it can be deleted", async () => {
    const app = await open('/roles', ADMIN);
    await app.openTab('Front desk');
    const unavailable = () => button(app, 'Delete Role')!.disabled;

    app.box('Add Receipts').click();
    await app.shows(() => expect(unavailable()).toBe(true));
    app.box('Delete Receipts').click();
    (await app.save()).flush(answer(['view', 'add', 'edit']));
    // The second tick is still on its way.
    const second = await app.save();
    expect(unavailable()).toBe(true);

    second.flush(answer(['view', 'add', 'edit', 'delete']));
    await app.shows(() => expect(unavailable()).toBe(false));
  });

  it('offers no delete on the Admin tab', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));

    expect(button(app, 'Delete Role')).toBeUndefined();
  });

  it('restores a Role, opening its tab with the ticks it had', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));

    button(app, 'Restore Nurse')!.click();

    const request = await sent(app, 'POST');
    expect(request.request.url).toBe('/api/roles/r4/restore');
    request.flush({ ...ROLES[3], deleted: false, rights: { patients: ['view'] } });
    await app.shows(() => expect(selectedTab(app)).toBe('Nurse'));
    expect(app.ticked('Patients')).toEqual(['View']);
    expect(restorable(app)).toEqual([]);
    expect(app.element.querySelector('.deleted')).toBeNull();
  });

  it('sends one restore when Restore is pressed twice', async () => {
    const app = await open('/roles', ADMIN);
    await app.shows(() => expect(app.tabs()).toHaveLength(3));

    button(app, 'Restore Nurse')!.click();
    button(app, 'Restore Nurse')!.click();

    await sent(app, 'POST');
    expect(app.matching('POST')).toHaveLength(0);
  });

  it('keeps the focus on a tab after its button has gone', async () => {
    const app = await open('/roles', ADMIN);
    document.body.append(app.element);
    await app.openTab('Front desk');
    answering(true);
    const focused = (index: number) =>
      app.shows(() => expect(document.activeElement).toBe(app.tabs()[index]));

    // A real click focuses the button; jsdom's does not.
    button(app, 'Delete Role')!.focus();
    button(app, 'Delete Role')!.click();
    (await sent(app, 'DELETE')).flush({ ...ROLES[2], deleted: true });
    await focused(0);

    button(app, 'Restore Front desk')!.focus();
    button(app, 'Restore Front desk')!.click();
    (await sent(app, 'POST')).flush(ROLES[2]);
    await focused(2);
    app.element.remove();
  });
});
