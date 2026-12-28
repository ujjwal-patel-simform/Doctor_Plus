import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ErrorNotice } from './error-notice.service';

/** Shows every failed request to the user, then passes the error on to the caller. */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const notice = inject(ErrorNotice);
  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      notice.show(messageFor(error));
      return throwError(() => error);
    }),
  );
};

function messageFor(error: HttpErrorResponse): string {
  if (error.status === 0) return 'Cannot reach the server. Check your connection.';
  const fromApi = (error.error as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof fromApi === 'string' ? fromApi : 'The server had a problem. Try again.';
}
