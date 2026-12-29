import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { codeOf } from '../../core/error.interceptor';
import { ErrorNotice } from '../../core/error-notice.service';
import { Logo } from '../../shared/logo/logo';

/** The sign-in refusals shown in the form, by error code. */
const REFUSALS = new Map<unknown, string>([
  ['invalid_credentials', 'Wrong username or password.'],
  ['too_many_attempts', 'Too many attempts. Try again in 15 minutes.'],
  ['login_disabled', 'This login is disabled. Ask the admin.'],
]);

@Component({
  selector: 'app-login',
  imports: [Logo],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly notice = inject(ErrorNotice);
  protected readonly busy = signal(false);
  protected readonly revealed = signal(false);
  protected readonly error = signal<string | null>(null);

  protected signIn(event: Event, username: string, password: string): void {
    event.preventDefault();
    this.notice.clear();
    this.error.set(null);
    this.busy.set(true);
    this.revealed.set(false);
    this.api.signIn(username, password).subscribe({
      next: () => void this.router.navigateByUrl('/'),
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(REFUSALS.get(codeOf(error)) ?? null);
      },
    });
  }
}
