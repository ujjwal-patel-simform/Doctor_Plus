import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { Action } from '../../core/api.service';
import { errorInterceptor } from '../../core/error.interceptor';
import { sessionWith } from '../../testing/session';

const role = (id: string, name: string, deleted = false) => ({
  ...{ id, name, deleted },
  ...{ builtIn: null, rights: {} },
});
const ROLES = [role('r1', 'Admin'), role('r3', 'Front desk'), role('r4', 'Porter', true)];

const user = (name: string, username: string, roleId: string, status = 'active', phone = '') => ({
  ...{ id: username, name, username, roleId, status, phone },
  email: `${username}@example.com`,
});
const USERS = [
  user('Asha Admin', 'admin', 'r1'),
  user('Nisha Rao', 'nisha', 'r3', 'disabled', '555-0140'),
];

describe('Users page', () => {
  /** Opens the url, answering every session request with these rights. */
  async function open(url: string, userRights: Action[] = ['view', 'add', 'edit', 'delete']) {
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
          request.flush(sessionWith({ users: userRights }));
        }
        for (const request of server.match({ method: 'GET', url: '/api/users' })) {
          request.flush({ users: USERS });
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

    const rows = () =>
      all('tbody tr').map((row) => [...row.children].map((cell) => cell.textContent!.trim()));
    const links = () => all('app-sidebar a').map((link) => link.textContent!.trim());
    const button = (name: string) =>
      all<HTMLButtonElement>('button').find((b) => b.textContent!.trim() === name);
    const field = (label: string) =>
      all<HTMLInputElement | HTMLSelectElement>('form input, form select').find((control) =>
        control.labels![0]!.textContent!.trim().startsWith(label),
      )!;
    const fill = (values: Record<string, string>) => {
      for (const [label, value] of Object.entries(values)) field(label).value = value;
    };
    /** Opens the form once the page is there. */
    const openForm = async () => {
      await shows(() => expect(rows()).toHaveLength(2));
      button('Add user')!.click();
      await shows(() => expect(element.querySelector('form')).not.toBeNull());
    };
    const save = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const posts = () => server.match((request) => request.method === 'POST');
    /** The one new User the page has sent. */
    const sent = async () => {
      let found: ReturnType<typeof posts> = [];
      await vi.waitFor(() => expect((found = posts())).toHaveLength(1));
      return found[0]!;
    };
    /** The alert the field points to. */
    const errorOf = (label: string) => {
      const describedBy = field(label).getAttribute('aria-describedby');
      const message = describedBy ? element.querySelector(`#${describedBy}`) : null;
      expect(message?.getAttribute('role') ?? 'alert').toBe('alert');
      return message?.textContent?.trim() ?? null;
    };

    return {
      ...{ router, element, all, shows, rows, links, button, field, fill },
      ...{ openForm, save, posts, sent, errorOf },
    };
  }

  const NEW = {
    Name: 'Ravi Shah',
    Username: 'ravi',
    Email: 'ravi@example.com',
    Phone: '555-0150',
    Role: 'r3',
    Status: 'disabled',
  };

  const refused = (
    request: { flush: (body: object, options: object) => void },
    code: string,
    message: string,
  ) => request.flush({ error: { code, message } }, { status: 409, statusText: 'Conflict' });

  it('is linked from the sidebar for Admin', async () => {
    const app = await open('/');

    await app.shows(() => expect(app.links()).toEqual(['System status', 'Users']));
  });

  it('is not linked for others, and its address takes them to System status', async () => {
    const app = await open('/users', []);

    await app.shows(() =>
      expect(app.element.querySelector('h1')?.textContent).toBe('System status'),
    );
    expect(app.router.url).toBe('/');
    expect(app.links()).toEqual(['System status']);
  });

  it('lists each User with their details, Role and status', async () => {
    const app = await open('/users');

    await app.shows(() =>
      expect(app.rows()).toEqual([
        ['Asha Admin', 'admin', 'admin@example.com', '', 'Admin', 'Active'],
        ['Nisha Rao', 'nisha', 'nisha@example.com', '555-0140', 'Front desk', 'Disabled'],
      ]),
    );
    expect(document.title).toBe('Users - Doctor+');
    expect(app.all('thead th').map((cell) => cell.textContent!.trim())).toEqual(
      'Name Username Email Phone Role Status'.split(' '),
    );
  });

  it('labels every field, and offers only Roles that are not deleted', async () => {
    const app = await open('/users');

    await app.openForm();

    expect(app.all('form label').map((label) => label.textContent!.trim())).toEqual([
      'Name',
      'Username',
      'Email',
      'Phone (optional)',
      'Role',
      'Status',
    ]);
    const options = (label: string) =>
      [...(app.field(label) as HTMLSelectElement).options].map((o) => o.textContent!.trim());
    expect(options('Role')).toEqual(['Choose a Role', 'Admin', 'Front desk']);
    expect(options('Status')).toEqual(['Active', 'Disabled']);
    expect(app.field('Status').value).toBe('active');
  });

  it('adds a User to the list, says so and closes the form', async () => {
    const app = await open('/users');
    await app.openForm();
    app.fill(NEW);

    app.save();

    const request = await app.sent();
    const body = {
      name: 'Ravi Shah',
      username: 'ravi',
      email: 'ravi@example.com',
      phone: '555-0150',
      roleId: 'r3',
      status: 'disabled',
    };
    expect(request.request.url).toBe('/api/users');
    expect(request.request.body).toEqual(body);
    request.flush({ id: 'u9', ...body }, { status: 201, statusText: 'Created' });
    await app.shows(() => expect(app.rows()).toHaveLength(3));
    expect(app.rows()[2]![0]).toBe('Ravi Shah');
    expect(app.element.querySelector('form')).toBeNull();
    expect(app.element.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Ravi Shah was added.',
    );
  });

  it('shows each wrong field’s message beside it, and focuses the first', async () => {
    const app = await open('/users');
    document.body.append(app.element);
    await app.openForm();
    app.save();

    (await app.sent()).flush(
      {
        error: {
          code: 'invalid_request',
          message: 'Some details are not valid.',
          details: [
            { field: 'body.username', message: 'Enter a username.' },
            { field: 'body.username', message: 'A second message.' },
            { field: 'body.roleId', message: 'Choose a Role.' },
          ],
        },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    await app.shows(() => expect(app.errorOf('Username')).toBe('Enter a username.'));
    expect(app.errorOf('Role')).toBe('Choose a Role.');
    expect(app.errorOf('Name')).toBeNull();
    expect(app.field('Username').getAttribute('aria-invalid')).toBe('true');
    expect(app.field('Name').getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(app.field('Username'));
    expect(app.element.querySelector('.toast')).toBeNull();
    app.element.remove();
  });

  it.each([
    ['username_taken', 'Username', 'That username is already used.'],
    ['email_taken', 'Email', 'That email is already used.'],
    ['role_unavailable', 'Role', 'That Role is not available. Choose another.'],
  ])('shows %s beside its field, keeping what was typed', async (code, label, message) => {
    const app = await open('/users');
    await app.openForm();
    app.fill(NEW);
    app.save();

    refused(await app.sent(), code, message);

    await app.shows(() => expect(app.errorOf(label)).toBe(message));
    expect(app.all('[role="alert"]')).toHaveLength(1);
    expect(app.field('Name').value).toBe('Ravi Shah');
  });

  it('says in the form that the server cannot be reached', async () => {
    const app = await open('/users');
    await app.openForm();
    app.save();

    (await app.sent()).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(app.element.querySelector('form [role="alert"]')?.textContent?.trim()).toBe(
        'Cannot reach the server. Check your connection.',
      ),
    );
    expect(app.rows()).toHaveLength(2);
  });

  it('sends one User when Save is pressed twice', async () => {
    const app = await open('/users');
    await app.openForm();

    app.save();
    app.save();

    await app.sent();
    expect(app.posts()).toHaveLength(0);
  });

  it('forgets what was typed when cancelled, and returns the focus', async () => {
    const app = await open('/users');
    document.body.append(app.element);
    await app.openForm();
    expect(document.activeElement).toBe(app.field('Name'));
    app.fill(NEW);

    app.button('Cancel')!.click();

    await app.shows(() => expect(app.element.querySelector('form')).toBeNull());
    expect(document.activeElement).toBe(app.button('Add user'));
    await app.openForm();
    expect(app.field('Name').value).toBe('');
    app.element.remove();
  });
});
