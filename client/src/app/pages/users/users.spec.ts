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
  /** Opens the url, answering every session request with these rights. */
  async function open(
    url: string,
    userRights: Action[] = ['view', 'add', 'edit', 'delete'],
    users: object[] = USERS,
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
          request.flush({ ...sessionWith({ users: userRights }), id: 'admin' });
        }
        for (const request of server.match({ method: 'GET', url: '/api/users' })) {
          request.flush({ users });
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
      ...{ edited, editButton, openEdit, puts, deletes },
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
    'Clinic name (optional)',
    'Clinic address (optional)',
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
      'Name Username Email Phone Role Status Actions'.split(' '),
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

  const heading = (app: { element: HTMLElement }) =>
    app.element.querySelector('form h2')?.textContent?.trim();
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

  it('fills the form afresh when another User is opened', async () => {
    const app = await open('/users');
    await app.openEdit('Nisha Rao');
    app.fill({ Name: 'Typed' });

    app.editButton('Asha Admin').click();

    await app.shows(() => expect(app.field('Name').value).toBe('Asha Admin'));
    expect(app.field('Phone').value).toBe('');
    expect(heading(app)).toBe('Edit Asha Admin');
  });

  it('cannot open the form for a new User while a change is being saved', async () => {
    const app = await open('/users');
    await app.openEdit('Nisha Rao');

    app.save();
    await app.edited();

    await app.shows(() => expect(app.button('Add user')!.disabled).toBe(true));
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
    clinicName: 'Rao Child Clinic',
    clinicAddress: '12 MG Road',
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
      request.flush({ ...user(name, 'ravi', 'r3', after) });
      await app.shows(() => expect(app.rows()[2]![5]).toBe(shown));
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
});
