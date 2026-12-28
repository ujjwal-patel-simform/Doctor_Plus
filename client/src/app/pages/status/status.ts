import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ApiService, Health } from '../../core/api.service';
import { ErrorNotice } from '../../core/error-notice.service';

interface Report {
  api: 'Checking' | 'Working' | 'Not reachable';
  storage: 'Checking' | 'Working' | 'Not working' | 'Unknown';
}

@Component({
  selector: 'app-status',
  templateUrl: './status.html',
  styleUrl: './status.scss',
})
export class Status {
  private readonly api = inject(ApiService);
  private readonly notice = inject(ErrorNotice);
  protected readonly report = signal<Report>({ api: 'Checking', storage: 'Checking' });

  constructor() {
    this.check();
  }

  protected check(): void {
    this.notice.clear();
    this.report.set({ api: 'Checking', storage: 'Checking' });
    this.api.health().subscribe({
      next: (health) => this.report.set(reportFrom(health)),
      error: (error: HttpErrorResponse) => {
        // A 503 still carries a health report: the API is up, its storage is not.
        const body = error.error as Partial<Health> | null;
        this.report.set(
          body?.storage ? reportFrom(body) : { api: 'Not reachable', storage: 'Unknown' },
        );
      },
    });
  }
}

function reportFrom(health: Partial<Health>): Report {
  return { api: 'Working', storage: health.storage === 'ok' ? 'Working' : 'Not working' };
}
