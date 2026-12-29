import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { errorInterceptor } from './core/error.interceptor';
import { sessionWith } from './testing/session';

describe('signing in', () => {
  async function open(url: string) {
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
    const find = <T extends Element>(selector: string) => element.querySelector<T>(selector);
    /** Waits for the app to make this request. */
    const request = (method: string, path: string) =>
      vi.waitFor(() => server.expectOne({ method, url: path }));
    const shows = (assertion: () => void) =>
      vi.waitFor(() => {
        fixture.detectChanges();
        assertion();
      });

    const signedIn = async () =>
      (await request('GET', '/api/session')).flush(sessionWith());
    const signedOut = async () =>
      (await request('GET', '/api/session')).flush(
        { error: { code: 'unauthenticated', message: 'Sign in to continue.' } },
        { status: 401, statusText: 'Unauthorized' },
      );
    const onLoginPage = () => shows(() => expect(find('form')).not.toBeNull());

    const submitButton = () => find<HTMLButtonElement>('form button[type="submit"]');
    const revealButton = () => find<HTMLButtonElement>('form button[type="button"]');

    const submit = async (username: string, password: string) => {
      find<HTMLInputElement>('input[autocomplete="username"]')!.value = username;
      find<HTMLInputElement>('input[type="password"]')!.value = password;
      submitButton()!.click();
      return request('POST', '/api/session');
    };

    return {
      router,
      element,
      find,
      request,
      shows,
      signedIn,
      signedOut,
      onLoginPage,
      submit,
      submitButton,
      revealButton,
    };
  }

  it.each(['/', '/anything'])('sends a signed-out visitor from %s to the login page', async (url) => {
    const app = await open(url);

    await app.signedOut();
    await app.signedOut(); // The login page asks too.

    await app.onLoginPage();
    expect(app.router.url).toBe('/login');
    expect(document.title).toBe('Sign in - Doctor+');
    expect(app.find('app-sidebar')).toBeNull();
    expect(app.find('app-logo')).not.toBeNull();
    expect(app.element.querySelectorAll('form input')).toHaveLength(2);
    expect(app.find('[role="alert"]')).toBeNull();
  });

  it('shows the POC picture, headline and supporting line beside the form', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();

    expect(app.find('h1')?.textContent).toBe('From patient entry to printed prescription');
    expect(app.element.textContent).toContain(
      'One clinic app for the admin, the front desk manager and every doctor.',
    );
    // Decorative, so screen readers skip it.
    expect(app.find('img[src="login-art.svg"]')?.getAttribute('alt')).toBe('');
  });

  it('shows and hides the password', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();
    const password = app.find<HTMLInputElement>('input[autocomplete="current-password"]')!;
    const toggle = app.revealButton()!;
    expect(password.type).toBe('password');
    expect(toggle.textContent?.trim()).toBe('Show');
    expect(toggle.getAttribute('aria-label')).toBe('Show password');

    toggle.click();
    await app.shows(() => expect(password.type).toBe('text'));
    expect(toggle.textContent?.trim()).toBe('Hide');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');

    toggle.click();
    await app.shows(() => expect(password.type).toBe('password'));
  });

  it('labels both fields and hides the password again on sign-in', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();
    const [username, password] = app.element.querySelectorAll<HTMLInputElement>('form input');
    expect(username!.labels?.[0]?.textContent?.trim()).toBe('Username');
    expect(password!.labels?.[0]?.textContent?.trim()).toBe('Password');
    app.revealButton()!.click();
    await app.shows(() => expect(password!.type).toBe('text'));

    username!.value = 'meera';
    password!.value = 'secret';
    app.submitButton()!.click();
    await app.request('POST', '/api/session');

    await app.shows(() => expect(password!.type).toBe('password'));
  });

  it('sends a signed-in User who opens the login page to System status', async () => {
    const app = await open('/login');

    await app.signedIn();
    await app.signedIn(); // System status asks too.
    (await app.request('GET', '/api/health')).flush({ status: 'ok', storage: 'ok' });

    await app.shows(() => expect(app.find('h1')?.textContent).toBe('System status'));
    expect(app.router.url).toBe('/');
    expect(app.find('app-sidebar')).not.toBeNull();
  });

  it('lands on System status after signing in', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();

    const signIn = await app.submit('meera', 'secret');
    expect(signIn.request.body).toEqual({ username: 'meera', password: 'secret' });
    await app.shows(() => expect(app.submitButton()?.disabled).toBe(true));
    signIn.flush(sessionWith());
    await app.signedIn();
    (await app.request('GET', '/api/health')).flush({ status: 'ok', storage: 'ok' });

    await app.shows(() => expect(app.find('h1')?.textContent).toBe('System status'));
    expect(app.router.url).toBe('/');
  });

  it('shows a wrong username or password in the form, keeping the username', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();

    (await app.submit('meera', 'wrong')).flush(
      { error: { code: 'invalid_credentials', message: 'Wrong username or password.' } },
      { status: 401, statusText: 'Unauthorized' },
    );

    await app.shows(() =>
      expect(app.find('form [role="alert"]')?.textContent?.trim()).toBe(
        'Wrong username or password.',
      ),
    );
    expect(app.find('.toast')).toBeNull();
    expect(app.find<HTMLInputElement>('input[autocomplete="username"]')?.value).toBe('meera');
    expect(app.submitButton()?.disabled).toBe(false);
  });

  it('says in the form that the login is disabled', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();
    const message = 'This login is disabled. Ask the admin.';

    (await app.submit('nisha', 'secret')).flush(
      { error: { code: 'login_disabled', message } },
      { status: 403, statusText: 'Forbidden' },
    );

    await app.shows(() =>
      expect(app.find('form [role="alert"]')?.textContent?.trim()).toBe(message),
    );
    expect(app.find('.toast')).toBeNull();
  });

  it('says in the form that there were too many attempts', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();

    (await app.submit('meera', 'secret')).flush(
      {
        error: {
          code: 'too_many_attempts',
          message: 'Too many attempts. Try again in 15 minutes.',
        },
      },
      { status: 429, statusText: 'Too Many Requests' },
    );

    await app.shows(() =>
      expect(app.find('form [role="alert"]')?.textContent?.trim()).toBe(
        'Too many attempts. Try again in 15 minutes.',
      ),
    );
    expect(app.find('.toast')).toBeNull();
    expect(app.find<HTMLInputElement>('input[autocomplete="username"]')?.value).toBe('meera');
    expect(app.submitButton()?.disabled).toBe(false);
  });

  it('says so when the server cannot be reached to check the session', async () => {
    const app = await open('/');

    (await app.request('GET', '/api/session')).error(new ProgressEvent('error'));
    await app.signedOut(); // The login page asks too.

    await app.onLoginPage();
    await app.shows(() =>
      expect(app.find('.toast')?.textContent).toContain('Cannot reach the server.'),
    );
  });

  it('shows the pop-up notice when the server cannot be reached', async () => {
    const app = await open('/login');
    await app.signedOut();
    await app.onLoginPage();

    (await app.submit('meera', 'secret')).error(new ProgressEvent('error'));

    await app.shows(() =>
      expect(app.find('.toast')?.textContent).toContain('Cannot reach the server.'),
    );
    expect(app.submitButton()?.disabled).toBe(false);
  });

  async function onStatusPage() {
    const app = await open('/');
    await app.signedIn();
    const health = await app.request('GET', '/api/health');
    return { ...app, health };
  }

  it('takes the User to the login page from the Sign out button', async () => {
    const app = await onStatusPage();
    app.health.flush({ status: 'ok', storage: 'ok' });
    await app.shows(() => expect(app.find('app-sidebar .sign-out')).not.toBeNull());

    app.find<HTMLButtonElement>('app-sidebar .sign-out')!.click();
    (await app.request('DELETE', '/api/session')).flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    await app.signedOut(); // The login page asks.

    await app.onLoginPage();
    expect(app.router.url).toBe('/login');
  });

  it('sends the User to the login page when a request finds the session has ended', async () => {
    const app = await onStatusPage();

    app.health.flush(
      { error: { code: 'unauthenticated', message: 'Sign in to continue.' } },
      { status: 401, statusText: 'Unauthorized' },
    );
    await app.signedOut(); // The login page asks.

    await app.onLoginPage();
    expect(app.router.url).toBe('/login');
    expect(app.find('.toast')).toBeNull();
  });
});
