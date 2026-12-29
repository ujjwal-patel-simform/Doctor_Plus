import type { RequestHandler, Response } from 'express';
import type {
  EditUserInput,
  LogoInput,
  NewUserInput,
  RestoreInput,
  StatusInput,
  UserInput,
} from '../routes/user.routes.js';
import { forbidden } from '../middleware/require-right.js';
import { unauthenticated } from '../middleware/require-session.js';
import type { Revoked, UserService } from '../services/user.service.js';

const REFUSALS = {
  own_role: 'You cannot change your own Role.',
  own_status: 'You cannot disable yourself.',
  own_delete: 'You cannot delete yourself.',
  username_deleted: 'A deleted User has that username.',
  email_deleted: 'A deleted User has that email.',
  role_needed: 'Their Role has been deleted. Choose a new one.',
  username_deleted_ask_admin: 'A deleted User has that username. Ask the Admin.',
  email_deleted_ask_admin: 'A deleted User has that email. Ask the Admin.',
  manager_deleted: 'The Manager Role has been deleted. Ask the Admin.',
  role_not_allowed: 'You can only add a Manager.',
  role_fixed: 'You cannot change a Manager’s Role.',
  username_taken: 'That username is already used.',
  email_taken: 'That email is already used.',
  role_unavailable: 'That Role is not available. Choose another.',
  registration_required: 'Enter a registration no.',
  not_doctor: 'Only a Doctor has a logo.',
  logo_type: 'Choose a JPG or PNG image.',
};

/** Answers with the User, or with why there is none. */
function send(
  res: Response,
  user: object | keyof typeof REFUSALS | Revoked | 'not_found' | undefined,
  status = 200,
) {
  // Whoever asked has lost the right to since their request came in.
  if (user === 'editor_disabled') return unauthenticated(res);
  if (user === 'editor_forbidden') return forbidden(res);
  if (!user || user === 'not_found') {
    res.status(404).json({ error: { code: 'not_found', message: 'That User was not found.' } });
  } else if (typeof user === 'string') {
    res
      .status(user === 'logo_type' ? 400 : 409)
      .json({ error: { code: user, message: REFUSALS[user] } });
  } else {
    res.status(status).json(user);
  }
}

export const userController = (service: UserService) => {
  const list: RequestHandler = async (_req, res) => {
    const viewer = res.locals['user'] as { id: string };
    res.json({ users: await service.list(viewer.id) });
  };

  const roles: RequestHandler = async (_req, res) => {
    res.json({ roles: await service.roleChoices() });
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewUserInput;
    const editor = res.locals['user'] as { id: string };
    send(res, await service.add(body, editor.id), 201);
  };

  const edit: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as EditUserInput;
    const editor = res.locals['user'] as { id: string };
    send(res, await service.edit(params.userId, body, editor.id));
  };

  const setStatus: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as StatusInput;
    const editor = res.locals['user'] as { id: string };
    send(res, await service.setStatus(params.userId, body.status, editor.id));
  };

  const remove: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as UserInput;
    const editor = res.locals['user'] as { id: string };
    send(res, await service.remove(params.userId, editor.id));
  };

  const restore: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as RestoreInput;
    const editor = res.locals['user'] as { id: string };
    send(res, await service.restore(params.userId, body, editor.id));
  };

  const setLogo: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as LogoInput;
    const editor = res.locals['user'] as { id: string };
    send(res, await service.setLogo(params.userId, body, editor.id));
  };

  const removeLogo: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as UserInput;
    const editor = res.locals['user'] as { id: string };
    send(res, await service.removeLogo(params.userId, editor.id));
  };

  const logo: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as UserInput;
    const viewer = res.locals['user'] as { id: string };
    const found = await service.logo(params.userId, viewer.id);
    if (!found) {
      res.status(404).json({ error: { code: 'not_found', message: 'That logo was not found.' } });
      return;
    }
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.type(found.type).send(found.content);
  };

  return { list, roles, add, edit, remove, restore, setStatus, setLogo, removeLogo, logo };
};

export type UserController = ReturnType<typeof userController>;
