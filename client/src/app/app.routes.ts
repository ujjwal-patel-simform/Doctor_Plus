import { Routes } from '@angular/router';
import { signedIn, signedOut } from './core/session.guards';
import { Shell } from './layout/shell/shell';
import { Login } from './pages/login/login';
import { Status } from './pages/status/status';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'Sign in - Doctor+', canActivate: [signedOut] },
  // Pages that need a session go here, inside the sidebar.
  {
    path: '',
    component: Shell,
    canActivateChild: [signedIn],
    children: [{ path: '', component: Status, title: 'System status - Doctor+' }],
  },
  { path: '**', redirectTo: '' },
];
