import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface Session {
  username: string;
}

export interface Health {
  status: 'ok' | 'degraded';
  storage: 'ok' | 'error';
  time: string;
}

export const SESSION_URL = '/api/session';

/** Every call to the API goes through here. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  health(): Observable<Health> {
    return this.http.get<Health>('/api/health');
  }

  /** Answers 401 when signed out. */
  session(): Observable<Session> {
    return this.http.get<Session>(SESSION_URL);
  }

  signOut(): Observable<void> {
    return this.http.delete<void>(SESSION_URL);
  }

  signIn(username: string, password: string): Observable<Session> {
    return this.http.post<Session>(SESSION_URL, { username, password });
  }
}
