import { Routes } from '@angular/router';
import { mayView, signedIn, signedOut } from './core/session.guards';
import { Shell } from './layout/shell/shell';
import { Login } from './pages/login/login';
import { Roles } from './pages/roles/roles';
import { Status } from './pages/status/status';
import { Users } from './pages/users/users';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'Sign in - Doctor+', canActivate: [signedOut] },
  // Pages that need a session go here, inside the sidebar.
  {
    path: '',
    component: Shell,
    canActivateChild: [signedIn],
    children: [
      { path: '', component: Status, title: 'System status - Doctor+' },
      { path: 'users', component: Users, title: 'Users - Doctor+', canActivate: [mayView('users')] },
      { path: 'roles', component: Roles, title: 'Roles - Doctor+', canActivate: [mayView('roles')] },
    ],
  },
  { path: '**', redirectTo: '' },
];
