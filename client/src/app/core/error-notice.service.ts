import { Injectable, signal } from '@angular/core';

/** The one error message currently shown to the user. */
@Injectable({ providedIn: 'root' })
export class ErrorNotice {
  private readonly current = signal<string | null>(null);
  readonly message = this.current.asReadonly();

  show(message: string): void {
    this.current.set(message);
  }

  clear(): void {
    this.current.set(null);
  }
}
