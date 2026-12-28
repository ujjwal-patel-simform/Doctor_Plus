import { Routes } from '@angular/router';
import { Status } from './pages/status/status';

export const routes: Routes = [
  { path: '', component: Status, title: 'System status - Doctor+' },
  { path: '**', redirectTo: '' },
];
