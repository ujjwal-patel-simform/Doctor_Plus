import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

export type Theme = 'system' | 'light' | 'dark';

const KEY = 'doctor-plus-theme';
const ORDER: Theme[] = ['system', 'light', 'dark'];

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<Theme>(this.saved());
  readonly theme = this.current.asReadonly();

  constructor() {
    this.apply(this.current());
  }

  next(): void {
    const theme = ORDER[(ORDER.indexOf(this.current()) + 1) % ORDER.length] ?? 'system';
    this.current.set(theme);
    this.apply(theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // Storage is blocked: the choice lasts until reload.
    }
  }

  private saved(): Theme {
    try {
      const value = localStorage.getItem(KEY);
      return ORDER.find((theme) => theme === value) ?? 'system';
    } catch {
      return 'system';
    }
  }

  private apply(theme: Theme): void {
    const root = this.document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }
}
