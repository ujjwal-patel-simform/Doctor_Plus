import type { RequestHandler } from 'express';
import type { NewUserInput } from '../routes/user.routes.js';
import type { UserService } from '../services/user.service.js';

const REFUSALS = {
  username_taken: 'That username is already used.',
  email_taken: 'That email is already used.',
  role_unavailable: 'That Role is not available. Choose another.',
};

export const userController = (service: UserService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json({ users: await service.list() });
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewUserInput;
    const user = await service.add(body);
    if (typeof user === 'string') {
      res.status(409).json({ error: { code: user, message: REFUSALS[user] } });
      return;
    }
    res.status(201).json(user);
  };

  return { list, add };
};

export type UserController = ReturnType<typeof userController>;
