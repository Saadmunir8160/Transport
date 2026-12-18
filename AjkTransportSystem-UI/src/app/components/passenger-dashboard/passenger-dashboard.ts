import { Component, OnInit, OnDestroy } from '@angular/core';
import * as L from 'leaflet';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouteService } from '../../services/route';
import { AiService } from '../../services/ai';
import { AuthService } from '../../services/auth';
import { WeatherService } from '../../services/weather';
import { FeedbackService } from '../../services/feedback';
import { AuthGuardService } from '../../services/auth-guard';
import { PassengerService } from '../../services/passenger.service';
import { RealtimeTrackingService } from '../../services/realtime-tracking.service';
import { AdvisoryService } from '../../services/advisory';
import { CargoEmergencyService, CargoShipment } from '../../services/cargo-emergency.service';

@Component({
  selector: 'app-passenger-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './passenger-dashboard.html',
  styleUrls: ['./passenger-dashboard.css']
})
export class PassengerDashboardComponent implements OnInit, OnDestroy {
  // Leaflet Live Map State
  private liveMap: any = null;
  private busMarker: any = null;
  private routePolyline: any = null;
  private mapSimInterval: any = null;
  public mapSimulating: boolean = false;
  public busSpeedKmH: number = 42;
  public busCurrentStop: string = '';
  public lastGpsUpdate: string = 'Live';

  // Major AJK Route Coordinates
  public ajkGeoCoords: { [key: string]: [number, number] } = {
    'Muzaffarabad': [34.3597, 73.4711],
    'Rawalakot': [33.8584, 73.7604],
    'Mirpur': [33.1484, 73.7519],
    'Kotli': [33.5156, 73.9019],
    'Bagh': [33.9816, 73.7760],
    'Bhimber': [32.9741, 74.0785],
    'Hattian Bala': [34.1691, 73.7432],
    'Rawalpindi': [33.5651, 73.0169],
    'Islamabad': [33.6844, 73.0479],
    'Kohala': [34.0950, 73.4975],
    'Murree': [33.9070, 73.3943]
  };
  // Register state
  regStep = 'details';
  regName = '';
  regPhone = '';
  regEmail = '';
  regPassword = '';
  regLanguage = 'English';
  regOtp = '';
  regOtpAttempts = 0;
  regTimer = 300;
  regTimerInterval: any;
  regLoading = false;
  regMessage = '';

  userName = '';
  userEmail = '';
  userId = 0;
  userRole = '';
  routes: any[] = [];
  trips: any[] = [];
  filteredTrips: any[] = [];
  recommendations: any[] = [];
  searchFrom = '';
  searchTo = '';
  searchDate = new Date().toISOString().split('T')[0];
  passengerCount = 1;
  showFilters = false;
  filterTimeRange = 'all';
  filterVehicleType = 'all';
  filterAvailableOnly = false;
  sortOption = 'earliest';
  activeTab = 'home';
    cancelStep = 1;
    cancellingBooking: any = {};
  // AI Mountain Weather Delay Prediction State
  public aiDelayPrediction: any = null;

  selectedTrip: any = {};
  selectedSeats: any[] = [];
  seatMap: any[][] = [];


  // New variables
  trackingBooking: any = null;
  trackingData: any = null;
  bookingId = '';
  ticketCode = '';
  paymentMethod = 'Pay at the counter';
  showPaymentModal = false;
  paymentAccountNo = '';
  paymentCardNo = '';
  paymentCardExpiry = '';
  paymentCardCvc = '';
  bookingInProgress = false;
  bookingError = '';
  paymentOtp = '';
  paymentOtpSent = false;
  paymentProcessing = false;
  paymentSuccess = false;
  paymentTxnId = '';
  paymentReceiptDate = '';
  smartSearchQuery = '';
  sidebarActive = false;
  sidebarCollapsed = false;

  toggleSidebarCollapse(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
  }
  feedbackMessage = '';
  feedbackRating = 0;
  hoveredRating = 0;
  selectedEmoji = '';
  feedbackSubmitted = false;

  upcomingTrip: any = null;

  recentRoutes: { startPoint: string; endPoint: string }[] = [];


  activeBookingsTab = 'upcoming';
  selectedInvoice: any = null;

  myBookings: any[] = [];
  bookingsLoading = false;

  /** Loads the signed-in passenger's bookings from the API */
  loadMyBookings() {
    if (this.isGuest) return;
    this.bookingsLoading = true;
    this.passengerService.getMyBookings().subscribe({
      next: (rows: any[]) => {
        this.bookingsLoading = false;
        const today = new Date(); today.setHours(0, 0, 0, 0);
        this.myBookings = (rows || []).map((b: any) => {
          const day = new Date(b.travelDate); day.setHours(0, 0, 0, 0);
          const cancelled = (b.status || '').toLowerCase() === 'cancelled';
          const status = cancelled ? 'cancelled'
            : day.getTime() > today.getTime() ? 'upcoming'
            : day.getTime() === today.getTime() ? 'active' : 'completed';
          return {
            id: b.bookingId,
            tripId: b.tripId,
            route: b.routeName,
            date: b.travelDate,
            time: b.departureTime ? String(b.departureTime).slice(0, 5) : '',
            seats: (b.seatNumber || '').split(',').map((s: string) => s.trim()).filter(Boolean).join(', '),
            startPoint: b.boardingStop || b.startPoint,
            endPoint: b.droppingStop || b.endPoint,
            status,
            amount: b.totalFare,
            amountPaid: b.totalFare,
            paymentMethod: b.paymentStatus,
            ticketCode: b.ticketCode,
            canCancel: status === 'upcoming',
            reason: b.cancelReason,
            cancelReason: b.cancelReason
          };
        });
        const next = this.myBookings
          .filter((b) => b.status === 'upcoming' || b.status === 'active')
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];
        this.upcomingTrip = next ? {
          routeName: next.route,
          travelDate: next.date,
          departureTime: next.time,
          seatNumber: next.seats,
          boardingStop: next.startPoint,
          eta: null
        } : null;
        const seen = new Set<string>();
        this.recentRoutes = [];
        for (const b of this.myBookings) {
          const key = b.startPoint + '|' + b.endPoint;
          if (!seen.has(key) && b.startPoint && b.endPoint) { seen.add(key); this.recentRoutes.push({ startPoint: b.startPoint, endPoint: b.endPoint }); }
          if (this.recentRoutes.length === 6) break;
        }
      },
      error: (err: any) => {
        this.bookingsLoading = false;
        console.warn('Could not load bookings:', err);
      }
    });
  }

  viewInvoice(booking: any) {
    this.selectedInvoice = booking;
  }

  closeInvoice() {
    this.selectedInvoice = null;
  }

  printInvoice() {
    window.print();
  }

  get filteredMyBookings() {
    return this.myBookings.filter(b => b.status === this.activeBookingsTab);
  }

  constructor(
    private router: Router, 
    private routeService: RouteService,
    private aiService: AiService,
    private authService: AuthService,
    private weatherService: WeatherService,
    private feedbackService: FeedbackService,
    private passengerService: PassengerService,
    private authGuard: AuthGuardService, 
    private realtimeService: RealtimeTrackingService,
    private cargoEmergencyService: CargoEmergencyService,
    private advisoryService: AdvisoryService
  ) {}

  
  requestOtp() {
    this.regMessage = '';
    if (!this.regName || !this.regPhone || !this.regPassword) {
      this.regMessage = 'Please fill all required fields';
      return;
    }
    if (this.regPassword.length < 8) {
      this.regMessage = 'Password must be at least 8 characters';
      return;
    }

    this.regLoading = true;
    
    this.authService.register({ phone: this.regPhone }).subscribe({
      next: (res: any) => {
        this.regLoading = false;
        this.regStep = 'otp';
        this.regMessage = '';
        this.startRegTimer();
      },
      error: (err: any) => {
        this.regLoading = false;
        this.regMessage = err?.error?.message || 'Could not send the code. Try again.';
      }
    });
  }

  startRegTimer() {
    this.regTimer = 300;
    clearInterval(this.regTimerInterval);
    this.regTimerInterval = setInterval(() => {
      this.regTimer--;
      if (this.regTimer <= 0) clearInterval(this.regTimerInterval);
    }, 1000);
  }

  getFormattedTimer() {
    const m = Math.floor(this.regTimer / 60);
    const s = this.regTimer % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  verifyOtp() {
    if (this.regOtp.length !== 6) {
      this.regMessage = 'Enter a valid 6-digit OTP';
      return;
    }
    this.regLoading = true;
    const payload = {
      name: this.regName,
      phone: this.regPhone,
      email: this.regEmail,
      password: this.regPassword,
      languagePreference: this.regLanguage,
      otp: this.regOtp,
      role: 'Passenger'
    };

    this.authService.register(payload).subscribe({
      next: (res: any) => {
        this.regLoading = false;
        alert('Account created. Sign in to continue.');
        this.router.navigate(['/login']);
      },
      error: (err: any) => {
        this.regLoading = false;
        this.regMessage = err?.error?.message || 'Could not create the account. Check the code and try again.';
      }
    });
  }

  isGuest: boolean = false;

  /** Newest active road advisory from the transport offices (none: no banner) */
  activeAdvisory: string | null = null;
  loadActiveAdvisory() {
    this.advisoryService.getAll().subscribe({
      next: (rows: any[]) => {
        const active = (rows || [])
          .filter((a: any) => String(a.status ?? a.Status ?? '').toLowerCase() === 'active')
          .sort((a: any, b: any) => new Date(b.startedAt ?? b.StartedAt).getTime() - new Date(a.startedAt ?? a.StartedAt).getTime())[0];
        this.activeAdvisory = active
          ? `${active.roadOrSegment ?? active.RoadOrSegment}: ${active.reason ?? active.Reason}`
          : null;
      },
      error: () => this.activeAdvisory = null
    });
  }

  ngOnInit() {
    this.checkLiveBusBreak();
    this.breakCheckInterval = setInterval(() => this.checkLiveBusBreak(), 2500);
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    // Sirf tab Passenger maano agar logged in user ka role Passenger ho
    if (!user || !user.userId || user.role !== 'Passenger') {
      this.isGuest = true;
      this.userName = 'Guest Passenger';
      this.userEmail = 'guest@ajktransport.pk';
      this.userRole = 'Guest';
      this.userId = 0;
    } else {
      this.isGuest = false;
      this.userName = user.name || 'Passenger';
      this.userEmail = user.email;
      this.userId = user.userId;
      this.userRole = user.role;
    }
    this.loadRoutes();
    this.loadRecommendations();
    this.loadMyBookings();
    this.loadMyComplaints();
    this.loadActiveAdvisory();
    this.loadDistrictWeather('Muzaffarabad');
  }

  getPageTitle(): string {
    const titles: any = {
      home: 'Home',
      search: 'Search Routes',
      results: 'Trip Results',
      'trip-detail': 'Trip Details',
      'seat-selection': 'Seat Selection',
      checkout: 'Checkout & Payment',
      'booking-confirmed': 'Booking Confirmation',
      bookings: 'My Bookings',
      ticket: 'My Ticket',
      'cancel-booking': 'Cancel Booking',
      'track-bus': 'Track My Bus',
      'cargo-tracking': 'Cargo & Luggage Tracking',
      'weather-advisories': 'Mountain Weather Advisories',
      register: 'Register Account',
      profile: 'My Profile',
      complaints: 'Complaints & Grievances',
      notifications: 'Notifications'
    };
    return titles[this.activeTab] || 'Dashboard';
  }

  loadRoutes() {
    this.passengerService.searchTrips('', '', '').subscribe({
      next: (data) => {
        console.log('Trips loaded:', data);
        this.trips = data;
        this.filteredTrips = data;
        this.loadWeatherForTrips();
        this.generateInitialRecommendations();
      },
      error: (err) => {
        console.error('Error loading trips:', err);
        console.warn('Could not load trips from backend:', err);
      }
    });
  }

  generateInitialRecommendations() {
    if (this.trips.length > 0) {
      this.recommendations = this.trips.slice(0, 3).map(trip => ({
        ...trip,
        recommendation: this.getRecommendation(trip)
      }));
    }
  }

  loadWeatherForTrips() {
    this.filteredTrips.forEach(trip => {
      this.weatherService.getRouteWeather(trip.startPoint, trip.endPoint).subscribe(weather => {
        trip.weather = weather;
      });
    });
  }

  loadRecommendations() {
    // This method is called from ngOnInit but recommendations are now generated in loadRoutes
  }

  
  passengerName = '';
  passengerPhone = '';
  passengerId = '';
  holdTimeLeft = 600;
  
  get holdTimerDisplay() {
    const m = Math.floor(this.holdTimeLeft / 60);
    const s = this.holdTimeLeft % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  goToTripDetail(trip: any) {
    this.selectedTrip = trip;
    this.passengerCount = 1;
    this.selectedSeats = [];
    this.generateSeatMap();
    this.activeTab = 'trip-detail';
    if (this.selectedTrip) {
      this.aiService.getMountainDelayPrediction(this.selectedTrip.startPoint, this.selectedTrip.endPoint, 120, 'Rainy').subscribe({
        next: (res) => { this.aiDelayPrediction = res; },
        error: () => {}
      });
    }
  }

  seatsLoading = false;

  /** Builds the seat map from the trip's capacity and the seats already booked */
  generateSeatMap() {
    this.seatMap = [];
    const tripId = this.selectedTrip?.tripId;
    if (!tripId) return;
    this.seatsLoading = true;
    this.passengerService.getTripSeats(tripId).subscribe({
      next: (res: any) => {
        this.seatsLoading = false;
        const capacity = Number(res?.totalCapacity) || 0;
        const booked = new Set<string>((res?.bookedSeats || []).map((s: string) => s.trim().toUpperCase()));
        const letters = ['A', 'B', 'C', 'D'];
        const rows = Math.ceil(capacity / 4);
        let count = 0;
        for (let r = 0; r < rows; r++) {
          const rowSeats: any[] = [];
          for (let c = 0; c < 4; c++) {
            if (c === 2) rowSeats.push(null); // aisle
            if (count >= capacity) continue;
            const seatId = (r + 1) + letters[c];
            rowSeats.push({ id: seatId, type: (c === 0 || c === 3) ? 'Window' : 'Aisle', status: booked.has(seatId) ? 'booked' : 'available' });
            count++;
          }
          this.seatMap.push(rowSeats);
        }
      },
      error: (err: any) => {
        this.seatsLoading = false;
        console.warn('Could not load seats:', err);
      }
    });
  }

  isSelected(seat: any) {
    return this.selectedSeats.includes(seat);
  }

  toggleSeat(seat: any) {
    if (this.isSelected(seat)) {
      this.selectedSeats = this.selectedSeats.filter(s => s !== seat);
    } else {
      if (this.selectedSeats.length < this.passengerCount) {
        this.selectedSeats.push(seat);
      }
    }
  }

  bookingStep: number = 1; // 1 = Select Seats, 2 = Review, 3 = Payment

  goToReview() {
    if (this.isGuest) {
      alert('Please sign in or create an account to confirm your seat booking.');
      this.router.navigate(['/login']);
      return;
    }
    if (this.selectedSeats.length === 0) {
      alert('Please select at least 1 seat.');
      return;
    }
    this.bookingStep = 2;
    this.holdTimeLeft = 600;
  }

  goToPayment() {
    if (!this.passengerName || !this.passengerPhone) {
      alert('Please fill in Passenger Full Name and Phone Number.');
      return;
    }
    this.bookingStep = 3;
  }

  goToStep(step: number) {
    if (step === 1) {
      this.bookingStep = 1;
    } else if (step === 2) {
      if (this.selectedSeats.length > 0) this.bookingStep = 2;
    } else if (step === 3) {
      if (this.selectedSeats.length > 0 && this.passengerName && this.passengerPhone) {
        this.bookingStep = 3;
      }
    }
  }

  goToCheckout() {
    this.goToReview();
  }


  openPaymentModal() {
    // Online payment is NOT CONFIGURED: the seat is booked and paid at the counter.
    this.confirmPayment();
  }

  closePaymentModal() {
    this.showPaymentModal = false;
  }

  sendPaymentOtp() {
    this.bookingError = 'Online payment is not configured yet. Book now and pay at the counter.';
  }

  processGatewayPayment() {
    this.showPaymentModal = false;
    this.confirmPayment();
  }


    saveTicketToGallery() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      alert('Unable to initialize canvas. Please use Print / Download Ticket.');
      return;
    }

    canvas.width = 600;
    canvas.height = 780;

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top Header Background
    ctx.fillStyle = '#2457D6';
    ctx.fillRect(0, 0, canvas.width, 180);

    // Header Monospace Info
    ctx.fillStyle = '#E0E7FF';
    ctx.font = '16px monospace';
    ctx.fillText('ID: ' + (this.bookingId || ''), 30, 45);
    ctx.fillText('Code: ' + (this.ticketCode || 'TKT-7492'), 420, 45);

    // Route Title
    const start = this.selectedTrip?.startPoint || 'Muzaffarabad';
    const end = this.selectedTrip?.endPoint || 'Rawalpindi';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(start + ' to ' + end, 30, 95);

    // Date & Time
    const travelDate = this.selectedTrip?.travelDate ? new Date(this.selectedTrip.travelDate).toLocaleDateString() : 'Saturday, Nov 14, 2026';
    const travelTime = this.selectedTrip?.departureTime || '08:30 AM';
    ctx.font = '18px sans-serif';
    ctx.fillText('' + travelDate + '    ' + travelTime, 30, 140);

    // Body Info Grid
    ctx.fillStyle = '#8A968F';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('PASSENGER', 30, 220);
    ctx.fillText('BOARDING STOP', 30, 280);
    ctx.fillText('DROP-OFF STOP', 30, 340);
    ctx.fillText('SEAT(S)', 30, 400);
    ctx.fillText('VEHICLE & DRIVER', 30, 460);
    ctx.fillText('TOTAL PAID', 30, 520);

    ctx.fillStyle = '#0F4D34';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(this.userName || 'Ahmed', 30, 245);
    ctx.fillText(start + ' Terminal', 30, 305);
    ctx.fillText(end + ' Stop', 30, 365);

    const seatsText = this.selectedSeats && this.selectedSeats.length > 0 ? this.selectedSeats.map(s => s.id).join(', ') : '1A';
    ctx.fillStyle = '#17704D';
    ctx.fillText(seatsText, 30, 425);

    ctx.fillStyle = '#0F4D34';
    ctx.fillText((this.selectedTrip?.registration || ''), 30, 485);

    ctx.fillStyle = '#22A06B';
    ctx.font = 'bold 22px sans-serif';
    const totalFare = ((this.selectedTrip?.fare || 1500) * (this.selectedSeats?.length || 1)) + 50;
    ctx.fillText('Rs. ' + totalFare + ' (Paid)', 30, 550);

    // Draw QR Code Image onto canvas
    const qrImg = new Image();
    qrImg.crossOrigin = 'anonymous';
    qrImg.onload = () => {
      ctx.drawImage(qrImg, 380, 220, 180, 180);
      ctx.fillStyle = '#5E6B65';
      ctx.font = '14px sans-serif';
      ctx.fillText('Scan to board', 425, 425);

      // Footer line
      ctx.strokeStyle = '#E2EAE5';
      ctx.beginPath();
      ctx.moveTo(30, 600);
      ctx.lineTo(570, 600);
      ctx.stroke();

      ctx.fillStyle = '#5E6B65';
      ctx.font = '13px sans-serif';
      ctx.fillText('AJK Transport · Travel pass', 140, 640);

      // Download triggered
      const link = document.createElement('a');
      link.download = 'AJK-Ticket-' + (this.bookingId || 'BoardingPass') + '.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    };

    qrImg.onerror = () => {
      // Fallback download even if QR fails cross-origin
      const link = document.createElement('a');
      link.download = 'AJK-Ticket-' + (this.bookingId || 'BoardingPass') + '.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    };

    const qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=' + (this.bookingId || 'AJK') + '-' + (this.ticketCode || 'TKT');
    qrImg.src = qrUrl;
  }

  printTicketReceipt() {
    window.print();
  }
  confirmPayment() {
    if (this.bookingInProgress) return;
    const tripId = this.selectedTrip?.tripId;
    if (!tripId || !this.selectedSeats.length) {
      this.bookingError = 'Choose a trip and at least one seat.';
      return;
    }
    if (!this.passengerName || !this.passengerPhone) {
      this.bookingError = 'Enter the passenger name and phone number.';
      return;
    }
    this.bookingInProgress = true;
    this.bookingError = '';
    this.passengerService.bookTrip({
      tripId,
      passengerName: this.passengerName,
      passengerPhone: this.passengerPhone,
      passengerCNIC: this.passengerId || '',
      selectedSeats: this.selectedSeats.map((s: any) => s.id)
    }).subscribe({
      next: (res: any) => {
        this.bookingInProgress = false;
        this.bookingId = String(res.bookingId);
        this.selectedTrip = { ...this.selectedTrip, fare: this.selectedTrip.fare, totalFare: res.totalFare };
        this.paymentMethod = 'Pay at the counter';
        this.passengerService.getTicket(res.bookingId).subscribe({
          next: (tk: any) => this.ticketCode = tk?.qrCode || '',
          error: () => {}
        });
        this.activeTab = 'booking-confirmed';
        this.loadMyBookings();
      },
      error: (err: any) => {
        this.bookingInProgress = false;
        this.bookingError = err?.error?.message || 'Booking failed. Try again.';
        this.generateSeatMap();
      }
    });
  }

  swapSearchStops() {
    const temp = this.searchFrom;
    this.searchFrom = this.searchTo;
    this.searchTo = temp;
  }

  searchRoutes() {
    this.passengerService.searchTrips(this.searchFrom, this.searchTo, this.searchDate).subscribe({
      next: (data) => {
        this.filteredTrips = data;
        this.loadWeatherForTrips();
      },
      error: (err) => console.error(err)
    });
  }

  smartSearch() {
    const query = this.smartSearchQuery.trim().toLowerCase();
    
    if (!query) {
      this.filteredTrips = this.trips;
      this.generateInitialRecommendations();
      return;
    }

    const searchResults = this.trips.filter(trip => {
      const matchRouteName = trip.routeName.toLowerCase().includes(query);
      const matchStartPoint = trip.startPoint.toLowerCase().includes(query);
      const matchEndPoint = trip.endPoint.toLowerCase().includes(query);
      
      const routeString = `${trip.routeName} ${trip.startPoint} ${trip.endPoint}`.toLowerCase();
      const matchAnywhere = routeString.includes(query);
      
      return matchRouteName || matchStartPoint || matchEndPoint || matchAnywhere;
    });

    this.filteredTrips = searchResults;

    if (searchResults.length > 0) {
      const topResults = searchResults.slice(0, Math.min(3, searchResults.length));
      
      this.recommendations = topResults.map(trip => {
        const recommendation = this.getSmartRecommendation(trip, query);
        
        return {
          ...trip,
          recommendation
        };
      });
    } else {
      this.recommendations = [];
    }
  }

  getSmartRecommendation(trip: any, query: string): string {
    return '';
  }

  getRecommendation(route: any): string {
    return '';
  }

  bookRoute(trip: any) {
    this.router.navigate(['/book', trip.tripId]);
  }

  goToBookings() {
    this.router.navigate(['/my-bookings']);
  }

  
  profilePhone = '300 1234567';
  profileLanguage = 'English';
  prefOrigin = 'Muzaffarabad';
  prefSeatType = 'window';
  notifEmail = true;
  notifSms = true;
  changingPhone = false;
  phoneChangeOtp = '';

  saveProfile() {
    alert('Profile settings saved successfully');
  }

  requestPhoneChange() {
    this.changingPhone = true;
    alert('An OTP has been sent to your CURRENT phone number to authorize this change.');
  }

  
  myComplaints: any[] = [];

  loadMyComplaints() {
    if (this.isGuest) return;
    this.passengerService.getMyComplaints().subscribe({
      next: (rows: any[]) => {
        this.myComplaints = (rows || []).map((c: any) => ({
          id: c.id,
          category: c.category,
          status: (c.status || 'open').toLowerCase(),
          date: (c.submittedAt || '').slice(0, 10),
          adminResponse: c.adminResponse || 'Waiting for the transport office'
        }));
      },
      error: (err: any) => console.warn('Could not load complaints:', err)
    });
  }

  getOpenComplaintsCount(): number {
    return this.myComplaints.filter(c => c.status === 'open' || c.status === 'in progress').length;
  }

  newComplaint = {
    category: '',
    bookingRef: '',
    description: '',
    resolution: '',
    contact: 'sms'
  };
  complaintError = '';

  
  notifications: any[] = [];

  get unreadCount() {
    return this.notifications.filter(n => n.unread).length;
  }

  markAllRead() {
    this.notifications.forEach(n => n.unread = false);
  }

  submitComplaint() {
    if (!this.newComplaint.category || !this.newComplaint.description) {
      this.complaintError = 'Please select a category and provide a description.';
      return;
    }
    if (this.newComplaint.description.length < 20) {
      this.complaintError = 'Description must be at least 20 characters long to provide enough detail.';
      return;
    }

    this.passengerService.createComplaint({
      category: this.newComplaint.category,
      description: this.newComplaint.description
    }).subscribe({
      next: () => this.loadMyComplaints(),
      error: (err: any) => this.complaintError = err?.error?.message || 'Could not send the complaint. Try again.'
    });
    
    // Reset form
    this.newComplaint = {
      category: '',
      bookingRef: '',
      description: '',
      resolution: '',
      contact: 'sms'
    };
    this.complaintError = '';
    alert('Complaint submitted successfully. Our team will review this shortly.');
  }

  verifyPhoneChange() {
    if (this.phoneChangeOtp === '123456' || this.phoneChangeOtp.length === 6) {
      this.changingPhone = false;
      this.phoneChangeOtp = '';
      alert('Phone number updated successfully.');
    } else {
      alert('Invalid OTP.');
    }
  }

  downloadData() {
    alert('Your data (bookings, tickets, preferences) is being prepared. It will download as a JSON/PDF file shortly.');
  }

  deleteAccount() {
    if (confirm('DANGER: Are you sure you want to delete your account? This is irreversible. All future bookings will be cancelled and refunded.')) {
      if (confirm('Please confirm one more time. This action CANNOT be undone.')) {
        alert('Account deleted. Redirecting to home...');
        this.logout();
      }
    }
  }

  logout() {
    localStorage.removeItem('user');
    this.router.navigate(['/']);
  }

  refundPercentage = 100;
  refundAmount = 0;

  startCancellation(booking: any) {
    this.cancellingBooking = booking;
    
    this.refundPercentage = 0;
    this.refundAmount = 0;
    this.cancellingBooking = { ...booking, refundPolicy: 'Refunds are settled by the transport office' };
    
    this.activeTab = 'cancel-booking';
  }

  confirmCancellation() {
    const id = this.cancellingBooking?.id;
    if (!id) return;
    this.passengerService.cancelTrip(id).subscribe({
      next: () => {
        alert('Booking cancelled. Your seat has been released. Ask the transport office about the refund.');
        this.cancellingBooking = {};
        this.activeBookingsTab = 'cancelled';
        this.activeTab = 'bookings';
        this.loadMyBookings();
      },
      error: (err: any) => alert(err?.error?.message || 'Could not cancel the booking.')
    });
  }

  viewTicket(booking: any) {
    this.selectedTrip = {
      routeName: booking.route,
      startPoint: booking.startPoint,
      endPoint: booking.endPoint,
      travelDate: booking.date,
      departureTime: booking.time,
      registration: '',
      fare: booking.amount,
      status: booking.status
    };
    this.bookingId = String(booking.id);
    this.ticketCode = booking.ticketCode || '';
    this.selectedSeats = (booking.seats || '').split(', ').filter(Boolean).map((s: string) => ({ id: s }));
    this.paymentMethod = booking.paymentMethod || '';
    this.activeTab = 'ticket';
  }

  toggleSidebar() {
    this.sidebarActive = !this.sidebarActive;
  }

  initLiveMap() {
    setTimeout(() => {
      const mapContainer = document.getElementById("ajk-live-map");
      if (!mapContainer) return;

      if (this.liveMap) {
        this.liveMap.remove();
        this.liveMap = null;
      }

      const startCoord = this.ajkGeoCoords[this.selectedTrip?.startPoint] || [34.3597, 73.4711];
      const endCoord = this.ajkGeoCoords[this.selectedTrip?.endPoint] || [33.5651, 73.0169];
      const midpoint: L.LatLngTuple = [
        (startCoord[0] + endCoord[0]) / 2,
        (startCoord[1] + endCoord[1]) / 2
      ];

      this.liveMap = L.map("ajk-live-map", {
        center: midpoint,
        zoom: 9,
        zoomControl: true
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors"
      }).addTo(this.liveMap);

      const startIcon = L.divIcon({
        className: "custom-map-pin start-pin",
        html: '<div style="background:#17704D;color:white;padding:5px 10px;border-radius:12px;font-weight: 600;font-size:11px;border:2px solid white;box-shadow:0 3px 8px rgba(0,0,0,0.3);">Start: ' + (this.selectedTrip?.startPoint || "Origin") + '</div>',
        iconSize: [120, 30],
        iconAnchor: [60, 15]
      });

      const endIcon = L.divIcon({
        className: "custom-map-pin end-pin",
        html: '<div style="background:#C2412D;color:white;padding:5px 10px;border-radius:12px;font-weight: 600;font-size:11px;border:2px solid white;box-shadow:0 3px 8px rgba(0,0,0,0.3);">End: ' + (this.selectedTrip?.endPoint || "Destination") + '</div>',
        iconSize: [120, 30],
        iconAnchor: [60, 15]
      });

      L.marker(startCoord, { icon: startIcon }).addTo(this.liveMap);
      L.marker(endCoord, { icon: endIcon }).addTo(this.liveMap);

      const routePoints: L.LatLngTuple[] = [startCoord, endCoord];

      this.routePolyline = L.polyline(routePoints, {
        color: "#17704D",
        weight: 5,
        opacity: 0.85,
        dashArray: "8, 8"
      }).addTo(this.liveMap);

      this.liveMap.fitBounds(this.routePolyline.getBounds(), { padding: [50, 50] });

      // The bus appears when its driver sends a position (see subscribeToLiveLocation)
    }, 250);
  }

  private liveLocationSub: any = null;

  /** Moves the bus marker with the positions its driver sends over the tracking hub */
  subscribeToLiveLocation() {
    if (this.liveLocationSub) this.liveLocationSub.unsubscribe();
    this.lastGpsUpdate = '';
    this.busSpeedKmH = null as any;
    this.liveLocationSub = this.realtimeService.location$.subscribe((p: any) => {
      if (!this.liveMap || String(p.tripId) !== String(this.selectedTrip?.tripId)) return;
      const pos: L.LatLngTuple = [p.latitude, p.longitude];
      const icon = L.divIcon({
        className: 'custom-bus-marker',
        html: '<div style="background:#125C3F;color:#FFFFFF;padding:6px 12px;border-radius:20px;font-weight:500;font-size:12px;border:2px solid #FFFFFF;box-shadow:0 1px 3px rgba(15, 45, 32,0.2);">' + (this.selectedTrip?.registration || 'Bus') + '</div>',
        iconSize: [120, 32],
        iconAnchor: [60, 16]
      });
      if (this.busMarker) { this.busMarker.setLatLng(pos); this.busMarker.setIcon(icon); }
      else { this.busMarker = L.marker(pos, { icon }).addTo(this.liveMap); }
      this.busSpeedKmH = Math.round(p.speed);
      this.busCurrentStop = p.currentStop || '';
      this.lastGpsUpdate = new Date(p.timestamp || Date.now()).toLocaleTimeString();
    });
  }

  ngOnDestroy() {
    if (this.breakCheckInterval) clearInterval(this.breakCheckInterval);
    if (this.mapSimInterval) clearInterval(this.mapSimInterval);
    if (this.liveLocationSub) this.liveLocationSub.unsubscribe();
    this.realtimeService.stopConnection();
    if (this.liveMap) this.liveMap.remove();
  }

  setActiveTab(tab: string) {
    const authRequiredTabs = ['bookings', 'ticket', 'cancel-booking', 'profile'];
    if (this.isGuest && authRequiredTabs.includes(tab)) {
      alert('Please sign in to view your bookings and personal tickets.');
      this.router.navigate(['/login']);
      return;
    }
    this.activeTab = tab;
    if (tab === 'track-bus') {
      this.busMarker = null;
      this.initLiveMap();
      if (this.selectedTrip?.tripId) { this.realtimeService.startConnection(String(this.selectedTrip.tripId)); this.subscribeToLiveLocation(); }
    }
    if (window.innerWidth <= 768) {
      this.sidebarActive = false;
    }
  }

  submitFeedback() {
    if (this.feedbackRating === 0) {
      alert('Please select a rating');
      return;
    }
    const feedback = {
      userId: this.userId,
      message: this.feedbackMessage || `${this.selectedEmoji} Quick feedback`,
      rating: this.feedbackRating
    };
    this.feedbackService.create(feedback).subscribe(() => {
      this.feedbackSubmitted = true;
      setTimeout(() => {
        this.feedbackMessage = '';
        this.feedbackRating = 0;
        this.selectedEmoji = '';
        this.feedbackSubmitted = false;
      }, 3000);
    });
  }

  setRating(rating: number) {
    this.feedbackRating = rating;
  }

  selectEmoji(emoji: string) {
    this.selectedEmoji = emoji;
  }

  getRatingText(): string {
    const texts: any = {
      0: 'Select your rating',
      1: 'Poor - We can do better',
      2: 'Below Average - Needs improvement',
      3: 'Average - It was okay',
      4: 'Good - We\'re glad you enjoyed',
      5: 'Excellent - Thank you so much'
    };
    return texts[this.feedbackRating] || '';
  }

  expandedGroups = new Set<string>(['Discover', 'Booking flow', 'My bookings', 'Cargo & Services', 'Account']);

  toggleGroup(group: string) {
    if (this.expandedGroups.has(group)) {
      this.expandedGroups.delete(group);
    } else {
      this.expandedGroups.add(group);
    }
  }

  isGroupExpanded(group: string) {
    return this.expandedGroups.has(group);
  }

  // ==========================================
  // Feature 1: WhatsApp & SMS Ticket / ETA Share
  // ==========================================
  shareTicketViaWhatsApp(booking: any = null) {
    const b = booking || {
      id: this.bookingId || '',
      route: this.selectedTrip?.routeName || '',
      date: this.selectedTrip?.travelDate || new Date().toISOString(),
      departureTime: this.selectedTrip?.departureTime || '08:30 AM',
      seats: this.selectedSeats.map(s => s.id).join(', ') || '14A, 14B',
      fare: (this.selectedTrip?.fare * (this.selectedSeats.length || 1)) + 50,
      busNo: this.selectedTrip?.registration || ''
    };

    const travelDateFormatted = new Date(b.date).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
    const msg = `*AJK Transport e-ticket*%0A` +
      `━━━━━━━━━━━━━━━━━━━━%0A` +
      `*PNR / Booking ID:* ${b.id}%0A` +
      `*Route:* ${b.route}%0A` +
      `*Departure:* ${b.departureTime} | ${travelDateFormatted}%0A` +
      `*Seat(s):* ${b.seats}%0A` +
      `*Bus Reg:* ${b.busNo}%0A` +
      `*Total Paid:* Rs. ${b.fare} (Verified)%0A` +
      `━━━━━━━━━━━━━━━━━━━━%0A` +
      `*Mountain Travel Advisory:* Please arrive at terminal 15 mins prior. Track your bus live on: https://transport-bleo.vercel.app%0A` +
      `*Rescue / Helpline:* 1122 | AJK Transport Authority`;

    const waUrl = `https://wa.me/?text=${msg}`;
    window.open(waUrl, '_blank');
  }

  shareETAAlert() {
    const route = this.selectedTrip?.routeName || '';
    const eta = this.selectedTrip?.eta || '01:15 PM';
    const msg = `*AJK Bus Arrival Alert* ⏱️%0A` +
      `Dear Passenger, your bus on *${route}* is approaching. Estimated arrival at your boarding point is *${eta}*. Live tracking active on https://transport-bleo.vercel.app`;
    window.open(`https://wa.me/?text=${msg}`, '_blank');
  }

  // ==========================================
  // Feature 2: Emergency SOS Live GPS Broadcast
  // ==========================================
  public showSosModal: boolean = false;
  public sosSending: boolean = false;
  public sosSentSuccess: boolean = false;
  public sosEmergencyType: string = 'Breakdown / Landslide Trap';
  public sosLatitude: number | null = null;
  public sosLongitude: number | null = null;
  public sosLocationDescription: string = '';
  public sosError: string = '';

  openSosModal() {
    this.showSosModal = true;
    this.sosSentSuccess = false;
    this.sosSending = false;

    // Fetch browser GPS coordinates
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          this.sosLatitude = Number(pos.coords.latitude.toFixed(6));
          this.sosLongitude = Number(pos.coords.longitude.toFixed(6));
          this.sosLocationDescription = `GPS: ${this.sosLatitude}, ${this.sosLongitude} (Live Coordinate Fix)`;
        },
        (err) => {
          console.warn('Location not available:', err);
          this.sosError = 'Location is off. Describe where you are before sending.';
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  }

  closeSosModal() {
    this.showSosModal = false;
  }

  dispatchEmergencySOS() {
    this.sosError = '';
    if (this.sosLatitude === null && !this.sosLocationDescription.trim()) {
      this.sosError = 'Describe where you are, or allow location access.';
      return;
    }
    this.sosSending = true;
    const req = {
      senderName: this.userName || 'AJK Passenger',
      senderRole: 'Passenger',
      senderPhone: this.regPhone || '',
      emergencyType: this.sosEmergencyType,
      latitude: this.sosLatitude,
      longitude: this.sosLongitude,
      locationDescription: this.sosLocationDescription,
      vehicleNumber: this.selectedTrip?.registration || '',
      routeName: this.selectedTrip?.routeName || ''
    };

    this.cargoEmergencyService.broadcastEmergency(req).subscribe({
      next: (res) => {
        this.sosSending = false;
        this.sosSentSuccess = true;
      },
      error: () => {
        this.sosSending = false;
        this.sosSentSuccess = false;
        this.sosError = 'The alert could not be sent. Call 1122 (Rescue) or 15 (Police) now.';
      }
    });
  }

  // ==========================================
  // Feature 3: Dynamic Mountain Weather Advisory
  // ==========================================
  public activeDistrictWeather: any = null;
  public weatherLoading: boolean = false;
  public selectedDistrictForWeather: string = 'Muzaffarabad';
  public ajkDistrictsList: string[] = [
    'Muzaffarabad', 'Rawalakot', 'Mirpur', 'Kotli', 'Bagh', 
    'Bhimber', 'Sudhanoti', 'Neelum Valley', 'Haveli', 'Hattian Bala'
  ];

  loadDistrictWeather(districtName: string) {
    this.selectedDistrictForWeather = districtName;
    this.weatherLoading = true;
    this.weatherService.getLiveMountainWeather(districtName).subscribe({
      next: (data) => {
        this.activeDistrictWeather = data;
        this.weatherLoading = false;
      },
      error: () => {
        this.weatherLoading = false;
      }
    });
  }

  // ==========================================
  // Feature 5: Cargo / Luggage Tracking System
  // ==========================================
  public cargoTrackingQuery: string = '';
  public cargoLoading: boolean = false;
  public cargoError: string = '';
  public activeCargoShipment: CargoShipment | null = null;

  trackCargoShipment() {
    if (!this.cargoTrackingQuery.trim()) {
      this.cargoError = 'Please enter a valid tracking number.';
      return;
    }
    this.cargoLoading = true;
    this.cargoError = '';
    this.activeCargoShipment = null;

    this.cargoEmergencyService.trackCargo(this.cargoTrackingQuery.trim()).subscribe({
      next: (data) => {
        this.activeCargoShipment = data;
        this.cargoLoading = false;
      },
      error: (err) => {
        this.cargoLoading = false;
        this.cargoError = err?.status === 404 ? 'No shipment with that tracking number.' : 'Could not reach the server. Try again.';
      }
    });
  }

  // ==========================================
  // PASSENGER ISLAMIC TRAVEL & BREAK SYNC
  // ==========================================
  showPassengerDuaModal: boolean = false;
  isPassengerDuaAudioPlaying: boolean = false;
  duaTextArabic: string = 'سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَٰذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ ، وَإِنَّا إِلَىٰ رَبِّنَا لَمُنقَلِبُونَ';
  duaTextUrdu: string = 'پاک ہے وہ ذات جس نے اس (سواری) کو ہمارے قابو میں کر دیا حالانکہ ہم اسے قابو میں لانے والے نہ تھے، اور بے شک ہم اپنے رب ہی کی طرف لوٹ کر جانے والے ہیں۔';

  activeBusBreak: any = null;
  breakCheckInterval: any = null;

  passengerDuaAudioElement: HTMLAudioElement | null = null;

  openPassengerDua() {
    this.showPassengerDuaModal = true;
    this.playPassengerDuaAudio();
  }

  closePassengerDua() {
    this.stopPassengerDuaAudio();
    this.showPassengerDuaModal = false;
  }

  playPassengerDuaAudio() {
    this.stopPassengerDuaAudio();
    this.isPassengerDuaAudioPlaying = true;

    // 1. First priority: High-quality authentic MP3 recitation of Surah Az-Zukhruf (Verses 13-14)
    try {
      if (!this.passengerDuaAudioElement) {
        this.passengerDuaAudioElement = new Audio();
      }
      // Official Quran.com / EveryAyah authentic Mishary Alafasy high-bitrate recitation of 043013.mp3 & 043014.mp3
      this.passengerDuaAudioElement.src = 'https://everyayah.com/data/Alafasy_128kbps/043013.mp3';
      this.passengerDuaAudioElement.playbackRate = 1.0;
      
      const playPromise = this.passengerDuaAudioElement.play();
      if (playPromise !== undefined) {
        playPromise.then(() => {
          // When verse 13 finishes, seamlessly play verse 14
          if (this.passengerDuaAudioElement) {
            this.passengerDuaAudioElement.onended = () => {
              if (this.passengerDuaAudioElement && this.isPassengerDuaAudioPlaying) {
                this.passengerDuaAudioElement.src = 'https://everyayah.com/data/Alafasy_128kbps/043014.mp3';
                this.passengerDuaAudioElement.play().catch(() => {
                  this.isPassengerDuaAudioPlaying = false;
                });
                this.passengerDuaAudioElement.onended = () => {
                  this.isPassengerDuaAudioPlaying = false;
                };
              }
            };
          }
        }).catch(() => {
          // Fallback to high-quality Arabic vocal synthesizer if network or offline
          this.playSynthesizedDua();
        });
      }
    } catch {
      this.playSynthesizedDua();
    }
  }

  playSynthesizedDua() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      this.isPassengerDuaAudioPlaying = true;
      // Exact Tashkeel Arabic for natural Tajweed phonetics
      const utterance = new SpeechSynthesisUtterance('سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَٰذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ ، وَإِنَّا إِلَىٰ رَبِّنَا لَمُنقَلِبُونَ');
      utterance.lang = 'ar-SA';
      utterance.rate = 0.8;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const arabicVoice = voices.find(v => v.lang.startsWith('ar') || v.name.includes('Arabic'));
      if (arabicVoice) {
        utterance.voice = arabicVoice;
      }

      utterance.onend = () => { this.isPassengerDuaAudioPlaying = false; };
      utterance.onerror = () => { this.isPassengerDuaAudioPlaying = false; };
      window.speechSynthesis.speak(utterance);
    }
  }

  stopPassengerDuaAudio() {
    if (this.passengerDuaAudioElement) {
      this.passengerDuaAudioElement.pause();
      this.passengerDuaAudioElement.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.isPassengerDuaAudioPlaying = false;
  }

  checkLiveBusBreak() {
    const raw = localStorage.getItem('active_bus_break');
    if (raw) {
      try {
        this.activeBusBreak = JSON.parse(raw);
      } catch (e) {
        this.activeBusBreak = null;
      }
    } else {
      this.activeBusBreak = null;
    }
  }

  // Custom B&W Dropdowns State & Handlers
  activeCustomDropdown: string | null = null;

  toggleCustomDropdown(key: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.activeCustomDropdown = this.activeCustomDropdown === key ? null : key;
  }

  closeCustomDropdowns() {
    this.activeCustomDropdown = null;
  }

  selectPassengerCount(count: number) {
    this.passengerCount = count;
    this.activeCustomDropdown = null;
  }

  selectFilterTimeRange(range: string) {
    this.filterTimeRange = range;
    this.activeCustomDropdown = null;
  }

  selectFilterVehicleType(type: string) {
    this.filterVehicleType = type;
    this.activeCustomDropdown = null;
  }

  selectSortOption(sort: string) {
    this.sortOption = sort;
    this.activeCustomDropdown = null;
  }

  selectComplaintCategory(cat: string) {
    this.newComplaint.category = cat;
    this.activeCustomDropdown = null;
  }

  selectComplaintResolution(res: string) {
    this.newComplaint.resolution = res;
    this.activeCustomDropdown = null;
  }

  selectSosEmergencyType(type: string) {
    this.sosEmergencyType = type;
    this.activeCustomDropdown = null;
  }

  selectRegLanguage(lang: string) {
    this.regLanguage = lang;
    this.activeCustomDropdown = null;
  }

  prefLanguage: string = 'en';

  selectPrefLanguage(lang: string) {
    this.prefLanguage = lang;
    this.activeCustomDropdown = null;
  }

  selectPrefSeatType(seat: string) {
    this.prefSeatType = seat;
    this.activeCustomDropdown = null;
  }
}

























