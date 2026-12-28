import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ErrorNotice } from './core/error-notice.service';
import { ThemeService } from './core/theme.service';
import { NavItem, Sidebar } from './layout/sidebar/sidebar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Sidebar],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly theme = inject(ThemeService);
  protected readonly notice = inject(ErrorNotice);
  protected readonly nav: NavItem[] = [
    { path: '/', label: 'System status', icon: 'M4 20V11M10 20V4M16 20v-7M21 20H3' },
  ];
}
