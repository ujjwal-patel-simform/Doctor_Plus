import express, { Router, type ErrorRequestHandler } from 'express';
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

const status = z.enum(['active', 'disabled'], { error: 'Choose active or disabled.' });

const newUser = z.strictObject({
  name: required('Enter a name.', 100),
  username: required('Enter a username.', 50).regex(/^\S*$/, 'A username cannot contain spaces.'),
  email: required('Enter an email address.', 254).regex(
    z.regexes.email,
    'Enter a valid email address.',
  ),
  phone: optional(30),
  roleId: required(NO_ROLE, 100),
  status: status.default('active'),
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
const userStatus = z.strictObject({ status });
const restoreBody = z.strictObject({
  roleId: z.string().max(100).optional(),
  registrationNo: optional(50),
});
const userParams = z.strictObject({ userId: z.string().max(100) });

/** Anything but bytes, or nothing, is taken as an empty file. */
const logoBytes = z.instanceof(Buffer).catch(Buffer.alloc(0));

/** A logo is sent as the file itself. The service checks what it holds. */
const logoBody = express.raw({ type: () => true, limit: 2 * 1024 * 1024 });

const logoTooLarge: ErrorRequestHandler = (error, _req, res, next) => {
  if ((error as { type?: unknown }).type !== 'entity.too.large') return next(error);
  res
    .status(413)
    .json({ error: { code: 'logo_too_large', message: 'Choose a logo of 2 MB or less.' } });
};

export interface UserInput {
  params: z.infer<typeof userParams>;
}

export interface LogoInput extends UserInput {
  body: z.infer<typeof logoBytes>;
}

export interface NewUserInput {
  body: z.infer<typeof newUser>;
}

export interface EditUserInput {
  params: z.infer<typeof userParams>;
  body: z.infer<typeof userDetails>;
}

export interface StatusInput {
  params: z.infer<typeof userParams>;
  body: z.infer<typeof userStatus>;
}

export interface RestoreInput {
  params: z.infer<typeof userParams>;
  body: z.infer<typeof restoreBody>;
}

export function userRoutes(controller: UserController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.get('/roles', controller.roles);
  router.post('/', requireRight('add', 'users'), validate({ body: newUser }), controller.add);
  router.put(
    '/:userId',
    requireRight('edit', 'users'),
    validate({ params: userParams, body: userDetails }),
    controller.edit,
  );
  router.delete(
    '/:userId',
    requireRight('delete', 'users'),
    validate({ params: userParams }),
    controller.remove,
  );
  router.post(
    '/:userId/restore',
    requireRight('edit', 'users'),
    validate({ params: userParams, body: restoreBody }),
    controller.restore,
  );
  router.put(
    '/:userId/status',
    requireRight('edit', 'users'),
    validate({ params: userParams, body: userStatus }),
    controller.setStatus,
  );
  router.get('/:userId/logo', validate({ params: userParams }), controller.logo);
  router.put(
    '/:userId/logo',
    requireRight('edit', 'users'),
    logoBody,
    logoTooLarge,
    validate({ params: userParams, body: logoBytes }),
    controller.setLogo,
  );
  router.delete(
    '/:userId/logo',
    requireRight('edit', 'users'),
    validate({ params: userParams }),
    controller.removeLogo,
  );
  return router;
}
