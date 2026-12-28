import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ErrorNotice } from '../../core/error-notice.service';
import { errorInterceptor } from '../../core/error.interceptor';
import { Status } from './status';

describe('Status page', () => {
  async function open() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(Status);
    const request = TestBed.inject(HttpTestingController).expectOne('/api/health');
    const values = async () => {
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      return [...element.querySelectorAll('dd')].map((dd) => dd.textContent?.trim());
    };
    return { request, values, notice: TestBed.inject(ErrorNotice) };
  }

  it('shows that the API and storage work', async () => {
    const { request, values, notice } = await open();

    request.flush({ status: 'ok', storage: 'ok', time: '2026-01-01T00:00:00Z' });

    expect(await values()).toEqual(['Working', 'Working']);
    expect(notice.message()).toBeNull();
  });

  it('shows broken storage when the API answers 503', async () => {
    const { request, values } = await open();

    request.flush(
      { status: 'degraded', storage: 'error', time: '2026-01-01T00:00:00Z' },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(await values()).toEqual(['Working', 'Not working']);
  });

  it('says so when the server cannot be reached', async () => {
    const { request, values, notice } = await open();

    request.error(new ProgressEvent('error'));

    expect(await values()).toEqual(['Not reachable', 'Unknown']);
    expect(notice.message()).toBe('Cannot reach the server. Check your connection.');
  });
});
