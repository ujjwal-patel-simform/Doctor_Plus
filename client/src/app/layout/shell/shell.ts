import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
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
  protected readonly theme = inject(ThemeService);
  protected readonly nav: NavItem[] = [
    { path: '/', label: 'System status', icon: 'M4 20V11M10 20V4M16 20v-7M21 20H3' },
  ];
}
