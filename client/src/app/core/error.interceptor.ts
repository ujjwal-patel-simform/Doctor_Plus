import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Disease, SESSION_URL, SHOWN_BY_CALLER } from './api.service';
import { ErrorNotice } from './error-notice.service';

/**
 * Not being signed in, and a refused sign-in, are shown by the login page. A
 * restore that needs a new Role is answered by asking for one.
 */
const QUIET = new Set<unknown>([
  'unauthenticated',
  'invalid_credentials',
  'too_many_attempts',
  'login_disabled',
  'role_needed',
]);

/**
 * Shows failed requests to the user, and sends them to the login page when their
 * session has ended. Then passes the error on to the caller.
 */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const notice = inject(ErrorNotice);
  const router = inject(Router);
  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      // The session routes' own 401s are handled by the guards and the login page.
      if (error.status === 401 && request.url !== SESSION_URL) {
        void router.navigateByUrl('/login');
      }
      if (!QUIET.has(codeOf(error)) && !request.context.get(SHOWN_BY_CALLER)) {
        notice.show(messageFor(error));
      }
      return throwError(() => error);
    }),
  );
};

export function messageFor(error: HttpErrorResponse): string {
  if (error.status === 0) return 'Cannot reach the server. Check your connection.';
  const fromApi = apiError(error)?.message;
  return typeof fromApi === 'string' ? fromApi : 'The server had a problem. Try again.';
}

export function codeOf(error: HttpErrorResponse): unknown {
  return apiError(error)?.code;
}

/** What is wrong with each part of a request that was not valid. */
export function detailsOf(error: HttpErrorResponse): { field: string; message: string }[] {
  return apiError(error)?.details ?? [];
}

/** The record a refusal is about, when the server sends it. */
export function diseaseOf(error: HttpErrorResponse): Disease | null {
  return apiError(error)?.disease ?? null;
}

function apiError(error: HttpErrorResponse) {
  type ApiError = {
    code?: unknown;
    message?: unknown;
    details?: ReturnType<typeof detailsOf>;
    disease?: Disease;
  };
  return (error.error as { error?: ApiError } | null)?.error;
}
