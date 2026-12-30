import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Disease, SESSION_URL, SHOWN_BY_CALLER, Medicine, MedicineCategory } from './api.service';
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

/**
 * What the server found wrong with each field. When it names none, its message
 * is about the form as a whole, and is given as `whole`.
 */
export function errorsByField<Field extends string>(
  error: HttpErrorResponse,
  whole: Field,
): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  for (const detail of detailsOf(error)) {
    // The first message for a field is the one to act on.
    errors[detail.field.replace('body.', '') as Field] ??= detail.message;
  }
  if (Object.keys(errors).length) return errors;
  return { [whole]: messageFor(error) } as Partial<Record<Field, string>>;
}

/** A Deleted Medicine a refusal offers to restore, with its category. */
export function deletedMedicineOf(
  error: HttpErrorResponse,
): { medicine: Medicine; category: MedicineCategory } | null {
  const { code, medicine, category } = apiError(error) ?? {};
  return code === 'medicine_deleted' && medicine && category ? { medicine, category } : null;
}

/** A Deleted Medicine category a refusal offers to restore. */
export function deletedCategoryOf(error: HttpErrorResponse): MedicineCategory | null {
  const { code, category } = apiError(error) ?? {};
  return code === 'category_deleted' ? (category ?? null) : null;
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
    medicine?: Medicine;
    category?: MedicineCategory;
  };
  return (error.error as { error?: ApiError } | null)?.error;
}
