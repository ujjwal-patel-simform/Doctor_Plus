import { HttpErrorResponse } from '@angular/common/http';
import { NewUser } from '../../core/api.service';
import { codeOf, detailsOf, messageFor } from '../../core/error.interceptor';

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
  const errors: Errors = {};
  for (const detail of detailsOf(error)) {
    // The first message for a field is the one to act on.
    errors[detail.field.replace('body.', '') as Field] ??= detail.message;
  }
  return Object.keys(errors).length ? errors : { form: messageFor(error) };
}
