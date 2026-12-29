import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { Action, BuiltIn } from '../../core/api.service';
import { errorInterceptor } from '../../core/error.interceptor';
import { sessionWith } from '../../testing/session';

const role = (id: string, name: string, deleted = false, builtIn: BuiltIn | null = null) => ({
  ...{ id, name, deleted },
  ...{ builtIn, rights: {} },
});
const ASHA = { id: 'admin', name: 'Asha Admin' };
const DR_MEERA = { id: 'meera', name: 'Dr Meera Shah' };
/** Midday, so that it is the same date wherever the tests run. */
const changed = (day: string, by = ASHA) => ({ at: `2026-12-${day}T12:00:00.000Z`, by });

/** The built-in Doctor Role is here under another name. */
const ROLES = [
  role('r1', 'Admin'),
  role('r2', 'Physician', false, 'doctor'),
  role('r3', 'Front desk'),
  role('r4', 'Porter', true),
];

const user = (name: string, username: string, roleId: string, status = 'active', phone = '') => ({
  ...{ id: username, name, username, roleId, status, phone },
  email: `${username}@example.com`,
});
const USERS = [
  user('Asha Admin', 'admin', 'r1'),
  user('Nisha Rao', 'nisha', 'r3', 'disabled', '555-0140'),
];

describe('Users page', () => {
  // jsdom has the dialog element, but cannot open it as a popup.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });

  /** Opens the url, answering every session request with these rights. */
  async function open(
    url: string,
    userRights: Action[] = ['view', 'add', 'edit', 'delete'],
    users: object[] = USERS,
    options: { builtIn?: BuiltIn; roles?: object[] } = {},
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
          // Signed in as Asha Admin, whose id in USERS is `admin`.
          const own = options.builtIn && { id: 'r', builtIn: options.builtIn, name: 'Any name' };
          request.flush({ ...sessionWith({ users: userRights }), id: 'admin', role: own ?? null });
        }
        for (const request of server.match({ method: 'GET', url: '/api/users' })) {
          // A fresh list each time, as a server would send.
          request.flush({ users: [...users] });
        }
        for (const request of server.match({ method: 'GET', url: '/api/users/roles' })) {
          request.flush({ roles: [...(options.roles ?? ROLES)] });
        }
        for (const request of server.match('/api/health')) {
          request.flush({ status: 'ok', storage: 'ok' });
        }
        fixture.detectChanges();
        assertion();
      });

    /** Each User's details, without the column of buttons. */
    const rows = () =>
      all('tbody tr').map((row) =>
        [...row.children].slice(0, 6).map((cell) => cell.textContent!.trim()),
      );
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
      await shows(() => expect(rows().length).toBeGreaterThan(0));
      button('Add user')!.click();
      await shows(() => expect(element.querySelector('form')).not.toBeNull());
    };
    const save = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const posts = () => server.match((request) => request.method === 'POST');
    const puts = () => server.match((request) => request.method === 'PUT');
    const deletes = () => server.match((request) => request.method === 'DELETE');
    /** The one request of this kind that the page has sent. */
    const only = async (requests: typeof posts) => {
      let found: ReturnType<typeof posts> = [];
      await vi.waitFor(() => expect((found = requests())).toHaveLength(1));
      return found[0]!;
    };
    const sent = () => only(posts);
    const edited = () => only(puts);
    const editButton = (name: string) =>
      element.querySelector<HTMLButtonElement>(`button[aria-label="Edit ${name}"]`)!;
    /** Opens a User's form once the page is there. */
    const openEdit = async (name: string) => {
      await shows(() => expect(editButton(name)).not.toBeNull());
      editButton(name).click();
      await shows(() => expect(element.querySelector('form')).not.toBeNull());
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
      ...{ edited, editButton, openEdit, puts, deletes, only },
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

  const DOCTOR_LABELS = [
    'Registration no.',
    'Speciality (optional)',
    'Qualification (optional)',
    'Fee (optional)',
    'Logo (optional)',
  ];
  /** The labels of the fields that are not hidden. */
  const labels = (app: { all: (selector: string) => Element[] }) =>
    app
      .all('form label')
      .filter((label) => !label.closest('[hidden]'))
      .map((label) => label.textContent!.trim());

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
      [
        ...['Name', 'Username', 'Email', 'Phone', 'Role', 'Status'],
        ...['Added by', 'Last updated', 'Actions'],
      ],
    );
  });

  /** What each row shows under "Added by" and "Last updated". */
  const history = (app: { all: (selector: string) => Element[] }) =>
    app
      .all('tbody tr')
      .map((row) =>
        ['Added by', 'Last updated'].map((column) =>
          row.querySelector(`td[data-label="${column}"]`)!.textContent!.trim(),
        ),
      );
  const NISHA_HISTORY = { addedBy: DR_MEERA, lastUpdated: changed('09', DR_MEERA) };

  it('shows who added each User, and when and by whom they were last updated', async () => {
    const app = await open('/users', undefined, [
      { ...USERS[0], addedBy: null, lastUpdated: null },
      { ...USERS[1], ...NISHA_HISTORY, lastUpdated: changed('29', DR_MEERA) },
    ]);

    await app.shows(() =>
      expect(history(app)).toEqual([
        ['—', '—'],
        ['Dr Meera Shah', '29 Dec 2026, Dr Meera Shah'],
      ]),
    );
  });

  it('shows them for deleted Users too', async () => {
    const gone = { ...user('Gita Sen', 'gita', 'r3'), ...NISHA_HISTORY, deleted: true };
    const app = await open('/users', undefined, [...USERS, gone]);

    await app.shows(() =>
      expect(app.element.querySelector('.deleted .history')?.textContent?.trim()).toBe(
        'Added by Dr Meera Shah · Last updated 9 Dec 2026, Dr Meera Shah',
      ),
    );
  });

  it('shows a new name wherever that person is named', async () => {
    const app = await open('/users', undefined, [
      USERS[0]!,
      { ...USERS[1], addedBy: ASHA, lastUpdated: changed('09') },
    ]);
    await app.openEdit('Asha Admin');
    app.fill({ Name: 'Asha Rao' });

    app.save();

    const renamed = { id: 'admin', name: 'Asha Rao' };
    (await app.edited()).flush({
      ...USERS[0],
      name: 'Asha Rao',
      addedBy: null,
      lastUpdated: changed('29', renamed),
    });
    await app.shows(() =>
      expect(history(app)).toEqual([
        ['—', '29 Dec 2026, Asha Rao'],
        ['Asha Rao', '9 Dec 2026, Asha Rao'],
      ]),
    );
  });

  it('labels every field, and offers only Roles that are not deleted', async () => {
    const app = await open('/users');

    await app.openForm();

    expect(labels(app)).toEqual([
      'Name',
      'Username',
      'Email',
      'Phone (optional)',
      'Role',
      'Status',
    ]);
    const options = (label: string) =>
      [...(app.field(label) as HTMLSelectElement).options].map((o) => o.textContent!.trim());
    expect(options('Role')).toEqual(['Choose a Role', 'Admin', 'Physician', 'Front desk']);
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

  const dialog = (app: { element: HTMLElement }) => app.element.querySelector('dialog');
  const escape = (app: { element: HTMLElement }) =>
    dialog(app)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  it('opens the form as a popup over the list', async () => {
    const app = await open('/users');
    await app.openForm();

    expect(dialog(app)!.open).toBe(true);
    expect(app.rows()).toHaveLength(2);
  });

  it.each([
    ['Escape', escape],
    ['the close button', (app: { element: HTMLElement }) =>
      app.element.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click()],
  ])('closes the popup with %s', async (_, act) => {
    const app = await open('/users');
    await app.openForm();

    act(app);

    await app.shows(() => expect(dialog(app)).toBeNull());
  });

  it('stays open while a save is running', async () => {
    const app = await open('/users');
    await app.openForm();
    app.save();
    await app.sent();

    escape(app);
    await app.shows(() => expect(app.button('Cancel')!.disabled).toBe(true));
    expect(dialog(app)).not.toBeNull();
  });

  it('says in the popup why the User offered was not restored', async () => {
    const gone = { ...user('Gita Sen', 'gita', 'r3'), deleted: true };
    const app = await open('/users', undefined, [...USERS, gone]);
    await app.openForm();
    app.fill({ Username: 'gita' });
    app.save();
    refused(await app.sent(), 'username_deleted', 'A deleted User has that username.');
    await app.shows(() => expect(app.button('Restore Gita Sen instead')).toBeDefined());
    app.button('Restore Gita Sen instead')!.click();

    (await app.sent()).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(dialog(app)!.textContent).toContain('Cannot reach the server. Check your connection.'),
    );
  });

  const heading = (app: { element: HTMLElement }) =>
    app.element.querySelector('dialog h2')?.textContent?.trim();
  const NISHA = {
    name: 'Nisha Rao',
    username: 'nisha',
    email: 'nisha@example.com',
    phone: '555-0140',
    roleId: 'r3',
  };

  it('opens a User’s details to edit, without the status', async () => {
    const app = await open('/users');
    document.body.append(app.element);

    await app.openEdit('Nisha Rao');

    expect(heading(app)).toBe('Edit Nisha Rao');
    expect(
      ['Name', 'Username', 'Email', 'Phone', 'Role'].map((label) => app.field(label).value),
    ).toEqual(Object.values(NISHA));
    expect(app.field('Status')).toBeUndefined();
    expect(app.field('Role').disabled).toBe(false);
    expect(document.activeElement).toBe(app.field('Name'));
    app.element.remove();
  });

  it('saves the changes, shows them in the list and returns the focus', async () => {
    const app = await open('/users');
    document.body.append(app.element);
    await app.openEdit('Nisha Rao');
    app.fill({ Name: 'Nisha Shah', Username: 'nshah', Role: 'r1' });

    app.save();

    const request = await app.edited();
    const body = { ...NISHA, name: 'Nisha Shah', username: 'nshah', roleId: 'r1' };
    expect(request.request.url).toBe('/api/users/nisha');
    expect(request.request.body).toEqual(body);
    request.flush({ id: 'nisha', status: 'disabled', ...body });
    await app.shows(() => expect(app.element.querySelector('form')).toBeNull());
    expect(app.rows()).toHaveLength(2);
    expect(app.rows()[1]).toEqual([
      ...['Nisha Shah', 'nshah', 'nisha@example.com', '555-0140'],
      ...['Admin', 'Disabled'],
    ]);
    expect(app.element.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Nisha Shah was saved.',
    );
    expect(document.activeElement).toBe(app.editButton('Nisha Shah'));
    app.element.remove();
  });

  it('shows a refused change beside its field', async () => {
    const app = await open('/users');
    await app.openEdit('Nisha Rao');
    app.save();

    refused(await app.edited(), 'email_taken', 'That email is already used.');

    await app.shows(() => expect(app.errorOf('Email')).toBe('That email is already used.'));
    expect(heading(app)).toBe('Edit Nisha Rao');
  });

  it('does not let Admin change their own Role, but saves their other details', async () => {
    const app = await open('/users');
    await app.openEdit('Asha Admin');

    const role = app.field('Role');
    expect(role.disabled).toBe(true);
    const hint = app.element.querySelector(`#${role.getAttribute('aria-describedby')}`);
    expect(hint?.textContent?.trim()).toBe('You cannot change your own Role.');

    app.fill({ Name: 'Asha Rao', Username: 'asha' });
    app.save();

    const request = await app.edited();
    const body = {
      name: 'Asha Rao',
      username: 'asha',
      email: 'admin@example.com',
      phone: '',
      roleId: 'r1',
    };
    expect(request.request.body).toEqual(body);
    request.flush({ id: 'admin', status: 'active', ...body });
    await app.shows(() => expect(app.element.querySelector('form')).toBeNull());

    // Still their own, under a new username.
    app.editButton('Asha Rao').click();
    await app.shows(() => expect(app.field('Role')?.disabled).toBe(true));
  });

  /** Picks a Role as a user would, so that the page hears of it. */
  const choose = (app: { field: (label: string) => Element }, roleId: string) => {
    const select = app.field('Role') as HTMLSelectElement;
    select.value = roleId;
    select.dispatchEvent(new Event('change'));
  };
  const DETAILS = {
    registrationNo: 'MH-2041',
    speciality: 'Paediatrics',
    qualification: 'MBBS',
    fee: '600',
  };
  const fillDetails = (app: { fill: (values: Record<string, string>) => void }) =>
    app.fill(
      Object.fromEntries(Object.values(DETAILS).map((value, i) => [DOCTOR_LABELS[i]!, value])),
    );

  it('asks for Doctor details only while the built-in Doctor Role is chosen', async () => {
    const app = await open('/users');
    await app.openForm();
    expect(labels(app)).not.toContain('Registration no.');

    choose(app, 'r2');

    await app.shows(() => expect(labels(app).slice(6)).toEqual(DOCTOR_LABELS));

    choose(app, 'r3');

    await app.shows(() => expect(labels(app)).not.toContain('Registration no.'));
  });

  it('adds a Doctor with their details', async () => {
    const app = await open('/users');
    await app.openForm();
    app.fill(NEW);
    choose(app, 'r2');
    await app.shows(() => expect(labels(app)).toContain('Registration no.'));
    fillDetails(app);

    app.save();

    expect((await app.sent()).request.body).toMatchObject({ roleId: 'r2', ...DETAILS });
  });

  it('keeps what was typed, but does not send it, when the Role is another', async () => {
    const app = await open('/users');
    await app.openForm();
    choose(app, 'r2');
    await app.shows(() => expect(labels(app)).toContain('Registration no.'));
    fillDetails(app);
    choose(app, 'r3');
    await app.shows(() => expect(labels(app)).not.toContain('Registration no.'));

    app.save();

    expect(Object.keys((await app.sent()).request.body as object)).not.toContain('registrationNo');
    expect(app.field('Registration no.').value).toBe('MH-2041');
  });

  it('opens a Doctor’s details, and brings them back after another Role', async () => {
    const meera = {
      ...user('Meera Shah', 'meera', 'r2'),
      ...{ ...DETAILS, fee: 0 },
    };
    const app = await open('/users', undefined, [...USERS, meera]);
    await app.openEdit('Meera Shah');
    const values = () => DOCTOR_LABELS.slice(0, -1).map((label) => app.field(label).value);
    const stored = Object.values({ ...DETAILS, fee: '0' });
    expect(labels(app)).toContain('Registration no.');
    expect(values()).toEqual(stored);

    choose(app, 'r3');
    choose(app, 'r2');

    await app.shows(() => expect(labels(app)).toContain('Registration no.'));
    expect(values()).toEqual(stored);
  });

  it('shows that a registration no. is needed beside its field', async () => {
    const app = await open('/users');
    await app.openForm();
    choose(app, 'r2');
    app.save();

    refused(await app.sent(), 'registration_required', 'Enter a registration no.');

    await app.shows(() =>
      expect(app.errorOf('Registration no.')).toBe('Enter a registration no.'),
    );
    expect(app.all('[role="alert"]')).toHaveLength(1);
  });

  const MEERA = {
    ...user('Meera Shah', 'meera', 'r2'),
    ...{ ...DETAILS, fee: 600, logoVersion: 'v1' },
  };
  const png = new File(['png'], 'logo.png', { type: 'image/png' });
  /** Picks a file as a user would. jsdom does not let a test set `files`. */
  const pickLogo = (app: { field: (label: string) => Element }, file: File) =>
    Object.defineProperty(app.field('Logo'), 'files', { value: [file], configurable: true });
  const logo = (app: { element: HTMLElement }) => app.element.querySelector('form img');

  async function openMeera(logoVersion = 'v1') {
    const app = await open('/users', undefined, [...USERS, { ...MEERA, logoVersion }]);
    await app.openEdit('Meera Shah');
    return app;
  }

  it('shows a Doctor’s logo', async () => {
    const app = await openMeera();

    expect(logo(app)?.getAttribute('src')).toBe('/api/users/meera/logo?v=v1');
    expect(logo(app)?.getAttribute('alt')).toBe('Current logo of Meera Shah');
    expect(app.field('Logo').getAttribute('accept')).toBe('.jpg,.jpeg,.png');
  });

  it('shows no logo, and nothing to remove, for a Doctor without one', async () => {
    const app = await openMeera('');

    expect(logo(app)).toBeNull();
    expect(app.field('Remove the logo')).toBeUndefined();
  });

  it('uploads the chosen logo after saving the details', async () => {
    const app = await openMeera();
    pickLogo(app, png);

    app.save();
    const details = await app.edited();
    expect(Object.keys(details.request.body as object)).not.toContain('logo');
    details.flush(MEERA);
    const upload = await app.edited();

    expect(upload.request.url).toBe('/api/users/meera/logo');
    expect(upload.request.body).toBe(png);
    expect(upload.request.headers.get('Content-Type')).toBe('application/octet-stream');
    upload.flush({ ...MEERA, logoVersion: 'v2' });
    await app.shows(() => expect(app.element.querySelector('form')).toBeNull());
    app.editButton('Meera Shah').click();
    await app.shows(() => expect(logo(app)?.getAttribute('src')).toContain('v=v2'));
  });

  it('removes the logo on saving, when that is ticked', async () => {
    const app = await openMeera();
    (app.field('Remove the logo') as HTMLInputElement).checked = true;

    app.save();
    const details = await app.edited();
    expect(Object.keys(details.request.body as object)).not.toContain('removeLogo');
    details.flush(MEERA);
    let removals: ReturnType<typeof app.posts> = [];
    await vi.waitFor(() => expect((removals = app.deletes())).toHaveLength(1));

    expect(removals[0]!.request.url).toBe('/api/users/meera/logo');
    removals[0]!.flush({ ...MEERA, logoVersion: '' });
    await app.shows(() => expect(app.element.querySelector('form')).toBeNull());
  });

  it('adds a Doctor with a logo, and keeps the form open if the logo is refused', async () => {
    const app = await open('/users');
    document.body.append(app.element);
    await app.openForm();
    app.fill(NEW);
    choose(app, 'r2');
    await app.shows(() => expect(labels(app)).toContain('Registration no.'));
    fillDetails(app);
    pickLogo(app, png);
    app.save();
    const added = { ...MEERA, id: 'u9', name: 'Ravi Shah', logoVersion: '' };
    (await app.sent()).flush(added, { status: 201, statusText: 'Created' });
    const upload = await app.edited();
    expect(upload.request.url).toBe('/api/users/u9/logo');

    refused(upload, 'logo_too_large', 'Choose a logo of 2 MB or less.');

    await app.shows(() => {
      expect(app.errorOf('Logo')).toBe('Choose a logo of 2 MB or less.');
      expect(document.activeElement).toBe(app.field('Logo'));
    });
    expect(app.rows()).toHaveLength(3);
    expect(app.element.querySelector('#user-form')?.textContent).toBe('Edit Ravi Shah');
    expect(app.element.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Ravi Shah was added.',
    );

    // Saving again edits the User just added, rather than adding another.
    app.save();
    expect((await app.edited()).request.url).toBe('/api/users/u9');
    app.element.remove();
  });

  it('shows the saved details when an edit’s logo is refused', async () => {
    const app = await openMeera();
    pickLogo(app, png);
    app.save();
    (await app.edited()).flush({ ...MEERA, name: 'Meera S' });

    refused(await app.edited(), 'logo_type', 'Choose a JPG or PNG image.');

    await app.shows(() => expect(app.errorOf('Logo')).toBe('Choose a JPG or PNG image.'));
    expect(app.element.querySelector('#user-form')?.textContent).toBe('Edit Meera S');
  });

  it('does not upload a logo for another Role', async () => {
    const app = await openMeera();
    pickLogo(app, png);
    choose(app, 'r3');
    await app.shows(() => expect(labels(app)).not.toContain('Registration no.'));

    app.save();
    (await app.edited()).flush({ ...MEERA, roleId: 'r3' });

    await app.shows(() => expect(app.element.querySelector('form')).toBeNull());
    expect(app.puts()).toHaveLength(0);
  });

  const statusButton = (app: { element: HTMLElement }, label: string) =>
    app.element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const toast = (app: { element: HTMLElement }) =>
    app.element.querySelector('.toast')?.textContent?.trim();

  it('offers to disable or enable each User but the one signed in', async () => {
    const app = await open('/users');

    await app.shows(() => expect(statusButton(app, 'Enable Nisha Rao')).not.toBeNull());
    expect(statusButton(app, 'Disable Asha Admin')).toBeNull();
    expect(statusButton(app, 'Enable Asha Admin')).toBeNull();
  });

  it.each([
    ['Ravi', 'active', 'Disable', 'disabled', 'Disabled', 'Enable', 'Ravi was disabled.'],
    ['Ravi', 'disabled', 'Enable', 'active', 'Active', 'Disable', 'Ravi was enabled.'],
  ])(
    'lets Admin change %s, who is %s, with %s',
    async (name, before, action, after, shown, next, message) => {
      const app = await open('/users', undefined, [...USERS, user(name, 'ravi', 'r3', before)]);
      document.body.append(app.element);
      await app.shows(() => expect(statusButton(app, `${action} ${name}`)).not.toBeNull());
      const pressed = statusButton(app, `${action} ${name}`)!;
      pressed.focus();

      pressed.click();
      pressed.click();

      const request = await app.edited();
      expect(request.request.url).toBe('/api/users/ravi/status');
      expect(request.request.body).toEqual({ status: after });
      request.flush({ ...user(name, 'ravi', 'r3', after), lastUpdated: changed('29') });
      await app.shows(() => expect(app.rows()[2]![5]).toBe(shown));
      expect(history(app)[2]).toEqual(['—', '29 Dec 2026, Asha Admin']);
      expect(statusButton(app, `${next} ${name}`)).toBe(pressed);
      expect(document.activeElement).toBe(pressed);
      expect(app.element.querySelector('[role="status"]')?.textContent?.trim()).toBe(message);
      app.element.remove();
    },
  );

  it('says why a User was not disabled, and lets Admin try again', async () => {
    const app = await open('/users', undefined, [...USERS, user('Ravi', 'ravi', 'r3')]);
    await app.shows(() => expect(statusButton(app, 'Disable Ravi')).not.toBeNull());
    statusButton(app, 'Disable Ravi')!.click();

    (await app.edited()).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(toast(app)).toContain('Cannot reach the server. Check your connection.'),
    );
    expect(app.rows()[2]![5]).toBe('Active');
    statusButton(app, 'Disable Ravi')!.click();
    await app.edited();
  });

  const GONE = { ...user('Gita Sen', 'gita', 'r3'), deleted: true };
  const deletedList = (app: { element: HTMLElement }) =>
    [...app.element.querySelectorAll('.deleted li > span:first-child')].map((span) => span.textContent!.trim());
  const done = (app: { element: HTMLElement }) =>
    app.element.querySelector('[role="status"]')?.textContent?.trim();
  const confirming = (answer: boolean) => vi.spyOn(window, 'confirm').mockReturnValue(answer);
  const forbidden = { status: 403, statusText: 'Forbidden' };

  afterEach(() => vi.restoreAllMocks());

  it('lists deleted Users apart from the others, and only if there are any', async () => {
    const app = await open('/users', undefined, [...USERS, GONE]);

    await app.shows(() => expect(deletedList(app)).toEqual(['Gita Sen']));
    expect(app.rows().map((row) => row[0])).toEqual(['Asha Admin', 'Nisha Rao']);
    expect(app.element.querySelector('.deleted h2')?.textContent).toBe('Deleted Users');
  });

  it('has no list of deleted Users when there are none', async () => {
    const app = await open('/users');

    await app.shows(() => expect(app.rows()).toHaveLength(2));
    expect(app.element.querySelector('.deleted')).toBeNull();
  });

  it('offers to delete each User but the one signed in', async () => {
    const app = await open('/users');

    await app.shows(() => expect(statusButton(app, 'Delete Nisha Rao')).not.toBeNull());
    expect(statusButton(app, 'Delete Asha Admin')).toBeNull();
  });

  it('deletes a User only once Admin confirms', async () => {
    const confirm = confirming(false);
    const app = await open('/users');
    await app.shows(() => expect(statusButton(app, 'Delete Nisha Rao')).not.toBeNull());

    statusButton(app, 'Delete Nisha Rao')!.click();

    expect(confirm).toHaveBeenCalledWith(
      'Delete Nisha Rao? Their record is kept, and you can restore them.',
    );
    expect(app.deletes()).toHaveLength(0);
  });

  it('moves a deleted User to the deleted list', async () => {
    confirming(true);
    const app = await open('/users');
    document.body.append(app.element);
    await app.shows(() => expect(statusButton(app, 'Delete Nisha Rao')).not.toBeNull());
    const pressed = statusButton(app, 'Delete Nisha Rao')!;
    pressed.focus();

    pressed.click();
    pressed.click();

    const request = await app.only(app.deletes);
    expect(request.request.url).toBe('/api/users/nisha');
    request.flush({ ...USERS[1], deleted: true });
    await app.shows(() => expect(deletedList(app)).toEqual(['Nisha Rao']));
    expect(app.rows()).toHaveLength(1);
    expect(app.element.querySelector('form')).toBeNull();
    expect(done(app)).toBe('Nisha Rao was deleted.');
    expect(document.activeElement).toBe(app.button('Add user'));
    app.element.remove();
  });

  it('says why a User was not deleted, and lets Admin try again', async () => {
    confirming(true);
    const app = await open('/users');
    await app.shows(() => expect(statusButton(app, 'Delete Nisha Rao')).not.toBeNull());
    statusButton(app, 'Delete Nisha Rao')!.click();

    (await app.only(app.deletes)).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(toast(app)).toContain('Cannot reach the server. Check your connection.'),
    );
    expect(app.rows()).toHaveLength(2);
    statusButton(app, 'Delete Nisha Rao')!.click();
    await app.only(app.deletes);
  });

  /** Opens the page with a deleted User, and presses their Restore button. */
  async function restoreGita(gita: object = GONE) {
    const app = await open('/users', undefined, [...USERS, gita]);
    document.body.append(app.element);
    await app.shows(() => expect(statusButton(app, 'Restore Gita Sen')).not.toBeNull());
    statusButton(app, 'Restore Gita Sen')!.click();
    const request = await app.sent();
    return { app, request };
  }
  const needRole = (request: Parameters<typeof refused>[0]) =>
    refused(request, 'role_needed', 'Their Role has been deleted. Choose a new one.');

  it('restores a User to the list', async () => {
    const { app, request } = await restoreGita();
    expect(request.request.url).toBe('/api/users/gita/restore');
    expect(request.request.body).toEqual({});

    request.flush({ ...GONE, deleted: false });

    await app.shows(() => expect(app.rows()).toHaveLength(3));
    expect(app.element.querySelector('.deleted')).toBeNull();
    expect(done(app)).toBe('Gita Sen was restored.');
    expect(document.activeElement).toBe(app.editButton('Gita Sen'));
    app.element.remove();
  });

  it('says why a User was not restored', async () => {
    const { app, request } = await restoreGita();

    request.flush({ error: { code: 'forbidden', message: 'Not allowed.' } }, forbidden);

    await app.shows(() => expect(toast(app)).toContain('Not allowed.'));
    expect(deletedList(app)).toEqual(['Gita Sen']);
    app.element.remove();
  });

  it('asks for a new Role when the old one is deleted', async () => {
    const { app, request } = await restoreGita({ ...GONE, roleId: 'r4' });

    needRole(request);

    await app.shows(() => expect(document.activeElement).toBe(app.field('Role')));
    expect(toast(app)).toBeUndefined();
    expect(app.element.textContent).toContain('Their Role has been deleted. Choose a new one.');
    const options = [...(app.field('Role') as HTMLSelectElement).options];
    expect(options.map((o) => o.textContent!.trim())).toEqual([
      ...['Choose a Role', 'Admin', 'Physician', 'Front desk'],
    ]);
    expect(app.field('Registration no.')).toBeUndefined();

    app.fill({ Role: 'r3' });
    app.save();

    const second = await app.sent();
    expect(second.request.body).toEqual({ roleId: 'r3' });
    second.flush({ ...GONE, deleted: false });
    await app.shows(() => expect(app.rows()).toHaveLength(3));
    expect(app.element.querySelector('form')).toBeNull();
    expect(app.rows()[2]![4]).toBe('Front desk');
    app.element.remove();
  });

  it('asks for a registration no. to restore someone without one as a Doctor', async () => {
    const { app, request } = await restoreGita({ ...GONE, roleId: 'r4' });
    needRole(request);
    await app.shows(() => expect(app.field('Role')).toBeDefined());

    choose(app, 'r2');
    await app.shows(() => expect(app.field('Registration no.')).toBeDefined());
    app.save();
    refused(await app.sent(), 'registration_required', 'Enter a registration no.');

    await app.shows(() =>
      expect(app.errorOf('Registration no.')).toBe('Enter a registration no.'),
    );
    app.fill({ 'Registration no.': 'MH-9' });
    app.save();
    expect((await app.sent()).request.body).toEqual({ roleId: 'r2', registrationNo: 'MH-9' });
    app.element.remove();
  });

  it('can cancel choosing a new Role', async () => {
    const { app, request } = await restoreGita({ ...GONE, roleId: 'r4' });
    needRole(request);
    await app.shows(() => expect(app.button('Cancel')).toBeDefined());

    app.button('Cancel')!.click();

    await app.shows(() => expect(app.element.querySelector('form')).toBeNull());
    expect(document.activeElement).toBe(statusButton(app, 'Restore Gita Sen'));
    app.element.remove();
  });

  it.each([
    ['username_deleted', 'Username', ' GITA ', 'A deleted User has that username.'],
    ['email_deleted', 'Email', 'Gita@Example.com', 'A deleted User has that email.'],
  ])('offers to restore the User when adding is refused as %s', async (code, label, value, why) => {
    const app = await open('/users', undefined, [...USERS, GONE]);
    await app.openForm();
    app.fill({ [label]: value });
    app.save();

    refused(await app.sent(), code, why);

    await app.shows(() => expect(app.errorOf(label)).toBe(why));
    app.button('Restore Gita Sen instead')!.click();
    const request = await app.sent();
    expect(request.request.url).toBe('/api/users/gita/restore');
    request.flush({ ...GONE, deleted: false });
    await app.shows(() => expect(app.rows()).toHaveLength(3));
    expect(app.element.querySelector('form')).toBeNull();
  });

  it('reads the Users again to offer one deleted since the page was opened', async () => {
    const users = [...USERS];
    const app = await open('/users', undefined, users);
    await app.openForm();
    app.fill({ Username: 'gita' });
    app.save();
    users.push(GONE);

    refused(await app.sent(), 'username_deleted', 'A deleted User has that username.');

    await app.shows(() => expect(app.button('Restore Gita Sen instead')).toBeDefined());
  });

  it('does not offer Restore when an edit is refused', async () => {
    const app = await open('/users', undefined, [...USERS, GONE]);
    await app.openEdit('Nisha Rao');
    app.fill({ Username: 'gita' });
    app.save();

    refused(await app.edited(), 'username_deleted', 'A deleted User has that username.');

    await app.shows(() =>
      expect(app.errorOf('Username')).toBe('A deleted User has that username.'),
    );
    expect(app.button('Restore Gita Sen instead')).toBeUndefined();
  });

  it('keeps the new Role form as it is when Restore is pressed again', async () => {
    const { app, request } = await restoreGita({ ...GONE, roleId: 'r4' });
    needRole(request);
    await app.shows(() => expect(app.field('Role')).toBeDefined());
    choose(app, 'r2');
    await app.shows(() => expect(app.field('Registration no.')).toBeDefined());

    statusButton(app, 'Restore Gita Sen')!.click();

    await app.shows(() => expect(document.activeElement).toBe(app.field('Role')));
    expect(app.field('Registration no.')).toBeDefined();
    expect(app.posts()).toHaveLength(0);
    app.element.remove();
  });

  it('reads the Roles again when the new one has been deleted meanwhile', async () => {
    const { app, request } = await restoreGita({ ...GONE, roleId: 'r4' });
    needRole(request);
    await app.shows(() => expect(app.field('Role')).toBeDefined());
    choose(app, 'r3');
    app.save();

    refused(await app.sent(), 'role_unavailable', 'That Role is not available. Choose another.');
    const server = TestBed.inject(HttpTestingController);
    let reads: ReturnType<typeof server.match> = [];
    await vi.waitFor(() => expect((reads = server.match('/api/users/roles'))).toHaveLength(1));
    reads[0]!.flush({ roles: ROLES.filter((r) => r.id !== 'r3') });

    await app.shows(() =>
      expect((app.field('Role') as HTMLSelectElement).options).toHaveLength(3),
    );
    expect(app.field('Role').value).toBe('');
    expect(app.errorOf('Role')).toBe('That Role is not available. Choose another.');
    app.element.remove();
  });

  it('withdraws the offer to restore once the refused value is changed', async () => {
    const app = await open('/users', undefined, [...USERS, GONE]);
    await app.openForm();
    app.fill({ Username: 'gita' });
    app.save();
    refused(await app.sent(), 'username_deleted', 'A deleted User has that username.');
    await app.shows(() => expect(app.button('Restore Gita Sen instead')).toBeDefined());

    app.fill({ Username: 'gita2' });
    app.field('Username').dispatchEvent(new Event('input', { bubbles: true }));

    await app.shows(() => expect(app.button('Restore Gita Sen instead')).toBeUndefined());
  });

  describe('for a Doctor', () => {
    const ALL: Action[] = ['view', 'add', 'edit', 'delete'];
    const MANAGER = role('r5', 'Front office', false, 'manager');
    const WITH_MANAGER = [...ROLES, MANAGER];
    const NISHA = user('Nisha Rao', 'nisha', 'r5');
    const openAsDoctor = (users: object[] = [NISHA], roles: object[] = WITH_MANAGER) =>
      open('/users', ALL, users, { builtIn: 'doctor', roles });
    const add = (app: Awaited<ReturnType<typeof open>>) => app.button('Add user');

    it('is linked from the sidebar, and opens', async () => {
      const app = await openAsDoctor();

      await app.shows(() => {
        expect(app.links()).toEqual(['System status', 'Users']);
        expect(app.rows().map((row) => row[4])).toEqual(['Front office']);
      });
    });

    it('offers only Manager, with the other Roles shown as unavailable', async () => {
      const app = await openAsDoctor();
      await app.openForm();

      const options = [...(app.field('Role') as HTMLSelectElement).options].slice(1);
      expect(options.map((option) => [option.textContent!.trim(), option.disabled])).toEqual([
        ['Admin', true],
        ['Physician', true],
        ['Front desk', true],
        ['Front office', false],
      ]);
    });

    it('offers every Role to an Admin', async () => {
      const app = await open('/users', ALL, [NISHA], { builtIn: 'admin', roles: WITH_MANAGER });
      await app.openForm();

      const options = [...(app.field('Role') as HTMLSelectElement).options];
      expect(options.filter((option) => option.disabled)).toEqual([]);
    });

    it('adds a Manager', async () => {
      const app = await openAsDoctor();
      await app.openForm();
      app.fill({ ...NEW, Role: 'r5' });

      app.save();

      const request = await app.sent();
      expect(request.request.body).toMatchObject({ username: 'ravi', roleId: 'r5' });
      request.flush({ ...user('Ravi Shah', 'ravi', 'r5'), addedBy: DR_MEERA });
      await app.shows(() => expect(app.rows()).toHaveLength(2));
    });

    it('cannot add while the Manager Role is deleted, and is told to ask the Admin', async () => {
      const app = await openAsDoctor([NISHA], [...ROLES, { ...MANAGER, deleted: true }]);

      await app.shows(() =>
        expect(app.element.textContent).toContain(
          'The Manager Role has been deleted. Ask the Admin.',
        ),
      );
      expect(add(app)).toBeUndefined();
    });

    it('is told the Manager Role was deleted while adding', async () => {
      const app = await openAsDoctor();
      await app.openForm();
      app.fill({ ...NEW, Role: 'r5' });
      app.save();

      const message = 'The Manager Role has been deleted. Ask the Admin.';
      refused(await app.sent(), 'manager_deleted', message);

      await app.shows(() =>
        expect(app.element.querySelector('form [role="alert"]')?.textContent?.trim()).toBe(message),
      );
    });

    it.each([
      ['Username', 'username_deleted_ask_admin', 'A deleted User has that username. Ask the Admin.'],
      ['Email', 'email_deleted_ask_admin', 'A deleted User has that email. Ask the Admin.'],
    ])('is told to ask the Admin about a deleted %s', async (label, code, message) => {
      const app = await openAsDoctor();
      await app.openForm();
      app.fill({ ...NEW, Role: 'r5' });
      app.save();

      refused(await app.sent(), code, message);

      await app.shows(() => expect(app.errorOf(label)).toBe(message));
      expect(app.all('form button').map((b) => b.textContent!.trim())).toEqual([
        'Save user',
        'Cancel',
      ]);
    });

    /** Whoever is signed in here, who has the session's id. */
    const ME = { id: 'admin', name: 'Dr Meera Shah' };
    /** A Manager this Doctor added, beside one that someone else did. */
    const OWN = { ...user('Gita Sen', 'gita', 'r5'), addedBy: ME };
    const OTHERS = { ...NISHA, addedBy: { id: 'ravi', name: 'Dr Ravi Shah' } };
    const actions = (app: Awaited<ReturnType<typeof open>>) =>
      app
        .all('tbody td:last-child')
        .map((cell) =>
          [...cell.querySelectorAll('button, span')].map((c) => c.textContent!.trim()),
        );

    it('offers Edit, Disable and Delete only on Managers they added', async () => {
      const app = await openAsDoctor([OWN, OTHERS]);

      await app.shows(() =>
        expect(actions(app)).toEqual([['Edit', 'Disable', 'Delete'], ['Read only']]),
      );
    });

    it('offers Restore only on deleted Managers they added, and says so', async () => {
      const app = await openAsDoctor([
        { ...OWN, deleted: true },
        { ...OTHERS, deleted: true },
      ]);

      await app.shows(() => {
        expect(deletedList(app)).toEqual(['Gita Sen', 'Nisha Rao']);
        expect(
          app.all('.deleted li > :last-child').map((last) => last.textContent!.trim()),
        ).toEqual(['Restore', 'Read only']);
      });
    });

    it('deletes and restores a Manager they added', async () => {
      confirming(true);
      const app = await openAsDoctor([OWN]);
      await app.shows(() => expect(app.button('Delete')).toBeDefined());
      app.button('Delete')!.click();

      (await app.only(app.deletes)).flush({ ...OWN, deleted: true });

      await app.shows(() => expect(app.button('Restore')).toBeDefined());
      app.button('Restore')!.click();
      const request = await app.sent();
      expect(request.request.url).toBe('/api/users/gita/restore');
      request.flush(OWN);
      await app.shows(() => expect(app.rows()).toHaveLength(1));
    });

    it.each([
      ['username_deleted', 'A deleted User has that username.'],
      ['email_deleted', 'A deleted User has that email.'],
    ])('is offered Restore when adding is refused as %s', async (code, message) => {
      const app = await openAsDoctor([{ ...OWN, deleted: true }]);
      await app.shows(() => expect(add(app)).toBeDefined());
      add(app)!.click();
      await app.shows(() => expect(app.element.querySelector('form')).not.toBeNull());
      app.fill({ ...NEW, Username: 'gita', Email: 'gita@example.com', Role: 'r5' });
      app.save();

      refused(await app.sent(), code, message);

      await app.shows(() => expect(app.button('Restore Gita Sen instead')).toBeDefined());
    });

    it('is told to ask the Admin when the Manager Role was deleted before restoring', async () => {
      const roles = [...WITH_MANAGER];
      const app = await openAsDoctor([{ ...OWN, deleted: true }], roles);
      await app.shows(() => expect(app.button('Restore')).toBeDefined());
      roles[roles.length - 1] = { ...MANAGER, deleted: true };
      app.button('Restore')!.click();

      const message = 'The Manager Role has been deleted. Ask the Admin.';
      refused(await app.sent(), 'manager_deleted', message);

      await app.shows(() => {
        expect(toast(app)).toContain(message);
        expect(add(app)).toBeUndefined();
      });
      expect(app.element.querySelector('.deleted select')).toBeNull();
    });

    it('edits a Manager they added, who can only stay a Manager', async () => {
      const app = await openAsDoctor([OWN]);
      await app.openEdit('Gita Sen');

      const options = [...(app.field('Role') as HTMLSelectElement).options].slice(1);
      expect(options.filter((option) => !option.disabled).map((option) => option.value)).toEqual([
        'r5',
      ]);
      app.fill({ Name: 'Gita Rao' });
      app.save();

      const request = await app.edited();
      expect(request.request.body).toMatchObject({ name: 'Gita Rao', roleId: 'r5' });
      request.flush({ ...OWN, name: 'Gita Rao' });
      await app.shows(() => expect(app.rows()[0]![0]).toBe('Gita Rao'));
    });

    it('is told beside the Role that it cannot be changed', async () => {
      const app = await openAsDoctor([OWN]);
      await app.openEdit('Gita Sen');
      app.save();

      const message = 'You cannot change a Manager’s Role.';
      refused(await app.edited(), 'role_fixed', message);

      await app.shows(() => expect(app.errorOf('Role')).toBe(message));
    });

    it('disables and enables a Manager they added', async () => {
      const app = await openAsDoctor([OWN]);
      await app.shows(() => expect(app.button('Disable')).toBeDefined());
      app.button('Disable')!.click();

      const request = await app.edited();
      expect(request.request.body).toEqual({ status: 'disabled' });
      request.flush({ ...OWN, status: 'disabled' });
      await app.shows(() => expect(app.button('Enable')).toBeDefined());
    });
  });
});
