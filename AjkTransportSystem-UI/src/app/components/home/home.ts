import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

interface Operator { name: string; division: string; }
interface PopularRoute { from: string; to: string; duration: string; fare: number; }
interface DistrictWeather { district: string; temp: string; condition: string; roadStatus: 'Clear' | 'Advisory'; }

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, FormsModule],
  templateUrl: './home.html',
  styleUrls: ['./home.css']
})
export class HomeComponent implements AfterViewInit, OnDestroy {
  private router = inject(Router);
  private zone = inject(NgZone);

  readonly today = new Date().toISOString().slice(0, 10);
  readonly towns = ['Muzaffarabad', 'Mirpur', 'Kotli', 'Rawalakot', 'Bagh', 'Bhimber', 'Islamabad', 'Rawalpindi'];

  readonly quickRoutes: [string, string][] = [
    ['Muzaffarabad', 'Mirpur'],
    ['Muzaffarabad', 'Kotli'],
    ['Mirpur', 'Rawalakot'],
    ['Bagh', 'Rawalakot'],
    ['Kotli', 'Bhimber'],
    ['Muzaffarabad', 'Rawalpindi']
  ];

  readonly operators: Operator[] = [
    { name: 'Muzaffarabad Transport', division: 'Muzaffarabad Division' },
    { name: 'Mirpur Transport', division: 'Mirpur Division' },
    { name: 'Kotli Transport', division: 'Mirpur Division' },
    { name: 'Rawalakot Transport', division: 'Poonch Division' },
    { name: 'Bagh Transport', division: 'Poonch Division' },
    { name: 'Bhimber Transport', division: 'Mirpur Division' }
  ];

  readonly popularRoutes: PopularRoute[] = [
    { from: 'Muzaffarabad', to: 'Mirpur', duration: '4h 30m', fare: 1450 },
    { from: 'Muzaffarabad', to: 'Rawalpindi', duration: '3h 15m', fare: 1100 },
    { from: 'Mirpur', to: 'Rawalakot', duration: '3h 45m', fare: 1250 },
    { from: 'Kotli', to: 'Bhimber', duration: '2h 10m', fare: 850 }
  ];

  readonly districtWeather: DistrictWeather[] = [
    { district: 'Muzaffarabad', temp: '19°C', condition: 'Clear Skies', roadStatus: 'Clear' },
    { district: 'Mirpur', temp: '24°C', condition: 'Sunny', roadStatus: 'Clear' },
    { district: 'Rawalakot', temp: '14°C', condition: 'Light Breeze', roadStatus: 'Clear' },
    { district: 'Neelum Valley', temp: '11°C', condition: 'Mountain Mist', roadStatus: 'Advisory' }
  ];

  /** Seat map for the 2+2 coach shown in the seats section: 0 free, 1 held, 2 booked. */
  readonly seatRows: number[][] = [
    [2, 2, 0, 2], [2, 0, 0, 2], [0, 0, 1, 1], [2, 2, 0, 0],
    [0, 2, 2, 0], [0, 0, 0, 2], [2, 0, 0, 0], [0, 0, 2, 2]
  ];
  readonly pickedSeat = 14;

  from = 'Muzaffarabad';
  to = 'Mirpur';
  date = this.today;
  seats = 1;

  phoneBar = false;

  @ViewChild('search') searchEl?: ElementRef<HTMLElement>;
  @ViewChild('moment') momentEl?: ElementRef<HTMLElement>;
  private observer?: IntersectionObserver;
  private onScroll = () => this.moveMoment();

  seatNo(row: number, col: number): number {
    return row * 4 + col + 1;
  }

  pick(route: [string, string]): void {
    [this.from, this.to] = route;
  }

  searchBuses(): void {
    this.router.navigate(['/passenger'], {
      queryParams: { from: this.from, to: this.to, date: this.date, seats: this.seats }
    });
  }

  bookPopularRoute(from: string, to: string): void {
    this.from = from;
    this.to = to;
    this.searchBuses();
  }

  goToSearch(event: Event): void {
    event.preventDefault();
    const el = this.searchEl?.nativeElement;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.querySelector<HTMLElement>('select')?.focus({ preventScroll: true });
  }

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    this.zone.runOutsideAngular(() => {
      if (this.searchEl && 'IntersectionObserver' in window) {
        this.observer = new IntersectionObserver(([entry]) => {
          const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
          if (show !== this.phoneBar) this.zone.run(() => (this.phoneBar = show));
        });
        this.observer.observe(this.searchEl.nativeElement);
      }
      window.addEventListener('scroll', this.onScroll, { passive: true });
      this.moveMoment();
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (typeof window !== 'undefined') window.removeEventListener('scroll', this.onScroll);
  }

  /** The photograph passes upward through the type as the section crosses the screen. */
  private moveMoment(): void {
    const el = this.momentEl?.nativeElement;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
    el.style.setProperty('--pass', `${(100 - p * 100).toFixed(1)}%`);
  }
}
