import { Injectable, signal } from '@angular/core';
import { Session } from './api.service';

/** The session as the last guard read it. It decides what the sidebar offers. */
@Injectable({ providedIn: 'root' })
export class CurrentSession {
  readonly session = signal<Session | null>(null);
}
