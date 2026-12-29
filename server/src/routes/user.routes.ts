import { Router } from 'express';
import { z } from 'zod';
import type { UserController } from '../controllers/user.controller.js';
import { requireRight } from '../middleware/require-right.js';
import { validate } from '../middleware/validate.js';

const atMost = (length: number) => [length, `Use ${length} characters or fewer.`] as const;
const required = (message: string, length: number) =>
  z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(...atMost(length));

const optional = (length: number) =>
  z
    .string()
    .trim()
    .max(...atMost(length))
    .default('');

const NO_ROLE = 'Choose a Role.';
const BAD_FEE = 'Enter a fee of zero or more, such as 500 or 499.50.';

/**
 * Sent as a number or as text, and checked as text either way, so that a stored
 * fee can always be sent back. Null and blank mean no fee.
 */
const fee = z
  .union([z.number().transform(String), z.null().transform(() => ''), z.string().trim()], {
    error: BAD_FEE,
  })
  .pipe(z.string().regex(/^(\d{1,7}(\.\d{1,2})?)?$/, BAD_FEE))
  .transform((text) => (text ? Number(text) : null))
  .default(null);

const newUser = z.strictObject({
  name: required('Enter a name.', 100),
  username: required('Enter a username.', 50).regex(/^\S*$/, 'A username cannot contain spaces.'),
  email: required('Enter an email address.', 254).regex(
    z.regexes.email,
    'Enter a valid email address.',
  ),
  phone: optional(30),
  roleId: required(NO_ROLE, 100),
  status: z.enum(['active', 'disabled'], { error: 'Choose active or disabled.' }).default('active'),
  // A Doctor's. Whether the registration no. is needed depends on the Role.
  registrationNo: optional(50),
  speciality: optional(100),
  qualification: optional(100),
  fee,
  clinicName: optional(100),
  clinicAddress: optional(300),
});

/** The status is not edited here, so it is left out. */
const userDetails = newUser.omit({ status: true });
const userParams = z.strictObject({ userId: z.string().max(100) });

export interface NewUserInput {
  body: z.infer<typeof newUser>;
}

export interface EditUserInput {
  params: z.infer<typeof userParams>;
  body: z.infer<typeof userDetails>;
}

export function userRoutes(controller: UserController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.post('/', requireRight('add', 'users'), validate({ body: newUser }), controller.add);
  router.put(
    '/:userId',
    requireRight('edit', 'users'),
    validate({ params: userParams, body: userDetails }),
    controller.edit,
  );
  return router;
}
