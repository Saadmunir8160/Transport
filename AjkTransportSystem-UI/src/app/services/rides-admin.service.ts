import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

/**
 * Ride-hailing administration (the Android app's rides): talks to the API's
 * mobile module at /m/api/admin. SuperAdmin / Admin tokens only.
 */
@Injectable({ providedIn: 'root' })
export class RidesAdminService {
  private base = `${environment.apiUrl.replace(/\/api\/?$/, '')}/m/api/admin`;

  constructor(private http: HttpClient) {}

  private headers(): HttpHeaders {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    return new HttpHeaders({ Authorization: `Bearer ${user.token || localStorage.getItem('token')}` });
  }

  overview(): Observable<any> { return this.http.get(`${this.base}/overview`, { headers: this.headers() }); }

  drivers(status?: string): Observable<any[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.http.get<any[]>(`${this.base}/drivers${q}`, { headers: this.headers() });
  }
  verifyDriver(id: string, decision: 'approve' | 'reject' | 'suspend', reason?: string): Observable<any> {
    return this.http.post(`${this.base}/drivers/${id}/verification`, { decision, reason }, { headers: this.headers() });
  }
  /** a driver's document photo (private; sent with the admin token) */
  documentFile(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/documents/${id}/file`, { headers: this.headers(), responseType: 'blob' });
  }

  rides(status?: string): Observable<any[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.http.get<any[]>(`${this.base}/rides${q}`, { headers: this.headers() });
  }
  ride(id: string): Observable<any> { return this.http.get(`${this.base}/rides/${id}`, { headers: this.headers() }); }

  fares(): Observable<any[]> { return this.http.get<any[]>(`${this.base}/fares`, { headers: this.headers() }); }
  saveFare(category: string, body: any): Observable<any> { return this.http.put(`${this.base}/fares/${category}`, body, { headers: this.headers() }); }

  bidding(): Observable<any> { return this.http.get(`${this.base}/settings/bidding`, { headers: this.headers() }); }
  saveBidding(body: any): Observable<any> { return this.http.put(`${this.base}/settings/bidding`, body, { headers: this.headers() }); }
  paymentMethods(): Observable<any[]> { return this.http.get<any[]>(`${this.base}/settings/payments`, { headers: this.headers() }); }

  cities(): Observable<any[]> { return this.http.get<any[]>(`${this.base}/cities`, { headers: this.headers() }); }
  saveCity(id: string, body: any): Observable<any> { return this.http.put(`${this.base}/cities/${id}`, body, { headers: this.headers() }); }

  payments(status?: string, method?: string): Observable<any> {
    const p = new URLSearchParams();
    if (status) p.set('status', status);
    if (method) p.set('method', method);
    return this.http.get(`${this.base}/payments${p.toString() ? '?' + p : ''}`, { headers: this.headers() });
  }

  complaints(status?: string): Observable<any[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.http.get<any[]>(`${this.base}/complaints${q}`, { headers: this.headers() });
  }
  updateComplaint(id: number, status: string, adminNote?: string): Observable<any> {
    return this.http.patch(`${this.base}/complaints/${id}`, { status, adminNote }, { headers: this.headers() });
  }
}
