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
        for (const request of server.match('/api/roles')) request.flush({ roles: ROLES });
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
    const saves = () => server.match((request) => request.method === 'PUT');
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
      ...{ box, ticked, saves, save, openTab },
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
});
