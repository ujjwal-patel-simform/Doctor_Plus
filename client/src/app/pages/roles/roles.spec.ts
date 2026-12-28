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

    return { router, element, all, shows, tabs, boxes, rows, links };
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

  it("shows every Module with its four boxes on a Role's tab, read-only", async () => {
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
    expect(app.boxes().every((box) => box.disabled)).toBe(true);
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
      // The read-only boxes take no focus, so the panel does.
      expect(panel.tabIndex).toBe(0);
      expect(panel.getAttribute('aria-labelledby')).toBe(app.tabs()[index]!.id);
      expect(app.tabs()[index]!.getAttribute('aria-controls')).toBe(panel.id);
    }
    app.element.remove();
  });
});
