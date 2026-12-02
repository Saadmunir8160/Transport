import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, Router, UrlTree } from '@angular/router';

/**
 * Route guard: a page with `data: { roles: [...] }` opens only for a signed-in
 * user (a stored, unexpired token) whose role is in that list; anyone else goes
 * to the matching sign-in page. The API checks the token again on every call -
 * this only keeps the dashboards from opening without a session.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthGuardService {
  constructor(private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot): boolean | UrlTree {
    const roles: string[] = route.data?.['roles'] ?? [];
    const user = this.currentUser();
    if (user && (roles.length === 0 || roles.includes(user.role))) return true;
    const login = roles.includes('SuperAdmin') ? '/superadmin-login' : roles.some((r) => r === 'Admin' || r === 'TransportAdmin') ? '/admin-login' : '/login';
    return this.router.parseUrl(login);
  }

  /** true while a valid session is stored */
  checkSession(): boolean {
    return this.currentUser() !== null;
  }

  private currentUser(): { role: string } | null {
    try {
      const user = JSON.parse(localStorage.getItem('user') || 'null');
      const token: string | undefined = user?.token || localStorage.getItem('token') || undefined;
      if (!user || !token || !user.role) return null;
      // the JWT's own expiry (seconds since 1970)
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) return null;
      return user;
    } catch {
      return null;
    }
  }
}
