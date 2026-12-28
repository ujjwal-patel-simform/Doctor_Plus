import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { errorInterceptor } from './core/error.interceptor';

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
      (await request('GET', '/api/session')).flush({ username: 'meera' });
    const signedOut = async () =>
      (await request('GET', '/api/session')).flush(
        { error: { code: 'unauthenticated', message: 'Sign in to continue.' } },
        { status: 401, statusText: 'Unauthorized' },
      );
    const onLoginPage = () => shows(() => expect(find('form')).not.toBeNull());

    const submit = async (username: string, password: string) => {
      find<HTMLInputElement>('input[autocomplete="username"]')!.value = username;
      find<HTMLInputElement>('input[type="password"]')!.value = password;
      find<HTMLButtonElement>('form button')!.click();
      return request('POST', '/api/session');
    };

    return { router, element, find, request, shows, signedIn, signedOut, onLoginPage, submit };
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
    expect(app.element.querySelectorAll('label input')).toHaveLength(2);
    expect(app.find('[role="alert"]')).toBeNull();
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
    await app.shows(() => expect(app.find<HTMLButtonElement>('form button')?.disabled).toBe(true));
    signIn.flush({ username: 'meera' });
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
    expect(app.find<HTMLButtonElement>('form button')?.disabled).toBe(false);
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
    expect(app.find<HTMLButtonElement>('form button')?.disabled).toBe(false);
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
    expect(app.find<HTMLButtonElement>('form button')?.disabled).toBe(false);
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
