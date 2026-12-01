import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RidesAdminService } from '../../services/rides-admin.service';

type Tab = 'drivers' | 'rides' | 'fares' | 'cities' | 'payments' | 'complaints';

/**
 * Ride-hailing administration for the AJK Transport Android app (SuperAdmin):
 * driver applications and approval, rides with offers and payment history,
 * fares and bidding limits, service cities, cash payments and complaints.
 * Everything shown comes from the API; nothing is sample data.
 */
@Component({
  selector: 'app-rides-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './rides-admin.html',
  styleUrls: ['./rides-admin.css'],
})
export class RidesAdminComponent implements OnInit, OnDestroy {
  tab: Tab = 'drivers';
  tabs: { id: Tab; label: string }[] = [
    { id: 'drivers', label: 'Driver applications' },
    { id: 'rides', label: 'Rides' },
    { id: 'fares', label: 'Fares & bidding' },
    { id: 'cities', label: 'Service cities' },
    { id: 'payments', label: 'Payments' },
    { id: 'complaints', label: 'Complaints' },
  ];

  overview: any = null;
  loading = false;
  error = '';
  notice = '';

  // drivers
  driverFilter = 'pending';
  drivers: any[] = [];
  selectedDriver: any = null;
  docUrls: Record<string, string> = {};
  decisionReason = '';

  // rides
  rideFilter = 'active';
  rides: any[] = [];
  selectedRide: any = null;

  // fares & bidding
  fares: any[] = [];
  bidding: any = null;
  paymentMethods: any[] = [];

  // cities
  cities: any[] = [];

  // payments
  paymentFilter = '';
  payments: any = { items: [], totals: [] };

  // complaints
  complaints: any[] = [];
  complaintNotes: Record<number, string> = {};

  readonly categories: Record<string, string> = { bike: 'Bike', rickshaw: 'Rickshaw', car: 'Car', car_ac: 'Car (AC)' };

  constructor(private api: RidesAdminService) {}

  ngOnInit(): void {
    this.api.overview().subscribe({ next: (o) => (this.overview = o), error: (e) => this.fail(e) });
    this.open('drivers');
  }

  ngOnDestroy(): void {
    Object.values(this.docUrls).forEach((u) => URL.revokeObjectURL(u));
  }

  private fail(e: any) {
    this.loading = false;
    this.error = e?.error?.error?.message || e?.error?.message || (e?.status === 0 ? 'The API is not reachable.' : `Request failed (${e?.status ?? '?'})`);
  }

  private done(message: string) {
    this.notice = message;
    setTimeout(() => (this.notice = ''), 3500);
  }

  open(tab: Tab) {
    this.tab = tab;
    this.error = '';
    if (tab === 'drivers') this.loadDrivers();
    if (tab === 'rides') this.loadRides();
    if (tab === 'fares') this.loadFares();
    if (tab === 'cities') this.loadCities();
    if (tab === 'payments') this.loadPayments();
    if (tab === 'complaints') this.loadComplaints();
  }

  // ------------------------------------------------------------ drivers

  loadDrivers() {
    this.loading = true;
    this.api.drivers(this.driverFilter || undefined).subscribe({
      next: (list) => {
        this.drivers = list;
        this.loading = false;
      },
      error: (e) => this.fail(e),
    });
  }

  selectDriver(d: any) {
    this.selectedDriver = d;
    this.decisionReason = '';
    for (const doc of d.documents ?? []) {
      if (this.docUrls[doc.id]) continue;
      this.api.documentFile(doc.id).subscribe({ next: (blob) => (this.docUrls[doc.id] = URL.createObjectURL(blob)), error: () => {} });
    }
  }

  decide(decision: 'approve' | 'reject' | 'suspend') {
    if (!this.selectedDriver) return;
    if (decision !== 'approve' && this.decisionReason.trim().length < 3) {
      this.error = 'Write a reason for the driver (it is sent to them).';
      return;
    }
    this.api.verifyDriver(this.selectedDriver.id, decision, this.decisionReason.trim() || undefined).subscribe({
      next: (d) => {
        this.selectedDriver = d;
        this.done(`Driver ${d.verificationStatus}.`);
        this.loadDrivers();
      },
      error: (e) => this.fail(e),
    });
  }

  // ------------------------------------------------------------ rides

  loadRides() {
    this.loading = true;
    this.api.rides(this.rideFilter || undefined).subscribe({
      next: (list) => {
        this.rides = list;
        this.loading = false;
      },
      error: (e) => this.fail(e),
    });
  }

  selectRide(r: any) {
    this.api.ride(r.id).subscribe({ next: (d) => (this.selectedRide = d), error: (e) => this.fail(e) });
  }

  // ------------------------------------------------------------ fares & bidding

  loadFares() {
    this.loading = true;
    this.api.fares().subscribe({
      next: (list) => {
        this.fares = list.map((f) => (f.configured ? { ...f } : { category: f.category, configured: false, baseFare: null, perKm: null, perMin: null, minimumFare: null, maximumFare: null, seats: f.category === 'bike' ? 1 : 4, active: true, isDemo: false }));
        this.loading = false;
      },
      error: (e) => this.fail(e),
    });
    this.api.bidding().subscribe({ next: (b) => (this.bidding = { ...b }), error: (e) => this.fail(e) });
    this.api.paymentMethods().subscribe({ next: (m) => (this.paymentMethods = m), error: () => {} });
  }

  saveFare(f: any) {
    const body = {
      baseFare: Number(f.baseFare),
      perKm: Number(f.perKm),
      perMin: Number(f.perMin),
      minimumFare: Number(f.minimumFare),
      maximumFare: f.maximumFare === null || f.maximumFare === '' ? null : Number(f.maximumFare),
      seats: Number(f.seats),
      active: !!f.active,
      isDemo: !!f.isDemo,
    };
    if ([body.baseFare, body.perKm, body.perMin, body.minimumFare].some((n) => Number.isNaN(n))) {
      this.error = `Enter all rates for ${this.categories[f.category]}.`;
      return;
    }
    this.api.saveFare(f.category, body).subscribe({ next: () => { this.done(`${this.categories[f.category]} fare saved.`); this.loadFares(); }, error: (e) => this.fail(e) });
  }

  saveBidding() {
    this.api.saveBidding(this.bidding).subscribe({ next: (b) => { this.bidding = { ...b }; this.done('Bidding limits saved.'); }, error: (e) => this.fail(e) });
  }

  // ------------------------------------------------------------ cities

  loadCities() {
    this.loading = true;
    this.api.cities().subscribe({
      next: (list) => {
        this.cities = list;
        this.loading = false;
      },
      error: (e) => this.fail(e),
    });
  }

  saveCity(c: any) {
    this.api.saveCity(c.id, { enabled: c.enabled, visible: c.visible, radiusKm: Number(c.radiusKm), bookingMode: c.bookingMode }).subscribe({
      next: () => this.done(`${c.nameEn} saved.`),
      error: (e) => this.fail(e),
    });
  }

  // ------------------------------------------------------------ payments & complaints

  loadPayments() {
    this.loading = true;
    this.api.payments(this.paymentFilter || undefined).subscribe({
      next: (p) => {
        this.payments = p;
        this.loading = false;
      },
      error: (e) => this.fail(e),
    });
  }

  loadComplaints() {
    this.loading = true;
    this.api.complaints().subscribe({
      next: (list) => {
        this.complaints = list;
        this.loading = false;
      },
      error: (e) => this.fail(e),
    });
  }

  resolve(c: any, status: string) {
    this.api.updateComplaint(c.id, status, this.complaintNotes[c.id]).subscribe({ next: () => { this.done('Complaint updated.'); this.loadComplaints(); }, error: (e) => this.fail(e) });
  }

  money(n: number | null | undefined) {
    return n === null || n === undefined ? '-' : `Rs ${n.toLocaleString('en-PK')}`;
  }
}
