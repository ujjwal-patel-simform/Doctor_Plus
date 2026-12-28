import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SILENT } from './error.interceptor';

export interface Session {
  username: string;
}

export interface Health {
  status: 'ok' | 'degraded';
  storage: 'ok' | 'error';
  time: string;
}

/** Every call to the API goes through here. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  health(): Observable<Health> {
    return this.http.get<Health>('/api/health');
  }

  /** Answers 401 when signed out, which is not an error to show. */
  session(): Observable<Session> {
    return this.http.get<Session>('/api/session', {
      context: new HttpContext().set(SILENT, true),
    });
  }

  signIn(username: string, password: string): Observable<Session> {
    return this.http.post<Session>('/api/session', { username, password });
  }
}
