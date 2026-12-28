import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ErrorNotice } from './core/error-notice.service';
import { ThemeService } from './core/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly notice = inject(ErrorNotice);

  constructor() {
    // Applies the saved theme on every page, including those without the sidebar.
    inject(ThemeService);
  }
}
