import { HttpErrorResponse } from '@angular/common/http';
import { NewUser } from '../../core/api.service';
import { codeOf, messageFor, errorsByField } from '../../core/error.interceptor';

type Field = keyof NewUser;

/** The refusals that are about one field, by error code. */
const REFUSED_FIELDS = new Map<unknown, Field>([
  ['username_taken', 'username'],
  ['username_deleted', 'username'],
  ['email_taken', 'email'],
  ['email_deleted', 'email'],
  ['role_unavailable', 'roleId'],
  ['role_needed', 'roleId'],
  ['own_role', 'roleId'],
  ['role_not_allowed', 'roleId'],
  ['role_fixed', 'roleId'],
  ['username_deleted_ask_admin', 'username'],
  ['email_deleted_ask_admin', 'email'],
  ['registration_required', 'registrationNo'],
]);

/** What is wrong with each field, and with the form as a whole. */
export type Errors = Partial<Record<Field | 'logo' | 'form', string>>;

export function errorsIn(error: HttpErrorResponse): Errors {
  const field = REFUSED_FIELDS.get(codeOf(error));
  if (field) return { [field]: messageFor(error) };
  return errorsByField(error, 'form');
}
