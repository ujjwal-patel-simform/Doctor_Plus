import { Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { CurrentSession } from '../../core/current-session.service';
import { ThemeService } from '../../core/theme.service';
import { NavItem, Sidebar } from '../sidebar/sidebar';

/** The sidebar and the page beside it. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Sidebar],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly theme = inject(ThemeService);
  private readonly current = inject(CurrentSession);
  protected readonly nav = computed(() => {
    const items: NavItem[] = [
      { path: '/', label: 'System status', icon: 'M4 20V11M10 20V4M16 20v-7M21 20H3' },
    ];
    if (this.current.session()?.rights.users.includes('view')) {
      items.push({
        path: '/users',
        label: 'Users',
        icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3a4 4 0 0 1 0 8M18 15c2.500.7 4 2.800 4 6',
      });
    }
    if (this.current.session()?.rights.roles.includes('view')) {
      items.push({
        path: '/roles',
        label: 'Roles',
        icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
      });
    }
    if (this.current.session()?.rights['medicine-master'].includes('view')) {
      items.push({
        path: '/medicine-master',
        label: 'Medicine master',
        icon: 'M8.5 3.5a3.5 3.5 0 0 0-5 5l12 12a3.5 3.5 0 0 0 5-5zM9.5 14.5l5-5',
      });
    }
    if (this.current.session()?.rights['disease-master'].includes('view')) {
      items.push({
        path: '/disease-master',
        label: 'Disease master',
        icon: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
      });
    }
    return items;
  });

  /** A failure is shown by the pop-up notice, and the User stays signed in. */
  protected signOut(): void {
    this.api.signOut().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => undefined,
    });
  }
}
