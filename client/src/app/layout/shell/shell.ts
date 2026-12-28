import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { ApiService } from '../../core/api.service';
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
  protected readonly nav: NavItem[] = [
    { path: '/', label: 'System status', icon: 'M4 20V11M10 20V4M16 20v-7M21 20H3' },
  ];

  /** A failure is shown by the pop-up notice, and the User stays signed in. */
  protected signOut(): void {
    this.api.signOut().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => undefined,
    });
  }
}
