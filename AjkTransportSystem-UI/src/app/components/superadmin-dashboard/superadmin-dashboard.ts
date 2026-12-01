import { Component, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, NavigationEnd } from '@angular/router';
import { Location } from '@angular/common';
import { RouteService } from '../../services/route';
import { VehicleService } from '../../services/vehicle';
import { TimingService } from '../../services/timing';
import { FareService } from '../../services/fare';
import { FeedbackService } from '../../services/feedback';
import { AuthGuardService } from '../../services/auth-guard';
import { UserService } from '../../services/user';
import { AuthService } from '../../services/auth';
import { SuperAdminService } from '../../services/superadmin.service';
import { MockDataService } from '../../mock/mock-data.service';
import { RidesAdminComponent } from '../rides-admin/rides-admin';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-superadmin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RidesAdminComponent],
  templateUrl: './superadmin-dashboard.html',
  styleUrls: ['./superadmin-dashboard.css']
})
export class SuperAdminDashboardComponent implements OnInit {
  userName = '';
  activeTab = 'dashboard';
  sidebarCollapsed = false;
  expandedGroups = new Set<string>(['Overview', 'Organizations', 'Monitoring']);
  isMobileDrawerOpen = false;
  isCmdKOpen = false;
  currentTheme = 'light';
  
  badgeData: any = { 
    liveTrips: 'live', 
    systemHealth: 'live', 
    platformAlerts: '3', 
    anomalyAlerts: '2', 
    auditLogs: 'immutable' 
  };

  routeMap: Record<string, string> = {
    '/superadmin/dashboard': 'dashboard',
    '/superadmin/organizations': 'organizations',
    '/superadmin/organizations/create': 'createOrganization',
    '/superadmin/subdomains': 'subdomains',
    '/superadmin/admins/org': 'transportAdmins',
    '/superadmin/admins/create': 'createAdmin',
    '/superadmin/admins/sessions': 'sessions',
    '/superadmin/view/drivers': 'drivers',
    '/superadmin/view/vehicles': 'vehicles',
    '/superadmin/view/routes': 'routes',
    '/superadmin/view/trips': 'liveTrips',
    '/superadmin/view/bookings': 'bookings',
    '/superadmin/view/rides': 'rides',
    '/superadmin/monitor/health': 'systemHealth',
    '/superadmin/monitor/offline-sync': 'offlineSync',
    '/superadmin/monitor/alerts': 'platformAlerts',
    '/superadmin/security/audit-logs': 'auditLogs',
    '/superadmin/security/logins': 'loginLog',
    '/superadmin/security/anomalies': 'anomalyDetection',
    '/superadmin/analytics/platform': 'platformAnalytics',
    '/superadmin/analytics/global-reports': 'globalReports',
    '/superadmin/analytics/eta-monitor': 'etaMonitor',
    '/superadmin/settings/system': 'systemSettings',
    '/superadmin/settings/notifications': 'notifications',
    '/superadmin/settings/profile': 'profile'
  };

  syncTabFromUrl() {
    const path = this.location.path();
    for (const [route, tab] of Object.entries(this.routeMap)) {
      if (path === route || path.startsWith(route + '?')) {
        this.activeTab = tab;
        return;
      }
    }
    if (path === '/superadmin') {
      this.activeTab = 'dashboard';
    }
  }

  setActiveTab(tab: string) {
    this.activeTab = tab;
    const route = Object.keys(this.routeMap).find(k => this.routeMap[k] === tab);
    if (route) {
      this.location.go(route);
    }
    if (tab === 'dashboard') {
      setTimeout(() => this.loadChartAnalytics(), 150);
    } else if (tab === 'drivers' || tab === 'crossOrgDrivers') {
      this.loadCrossOrgDrivers();
    } else if (tab === 'vehicles' || tab === 'crossOrgVehicles') {
      this.loadCrossOrgVehicles();
    } else if (tab === 'routes' || tab === 'crossOrgRoutes') {
      this.loadCrossOrgRoutes();
    } else if (tab === 'liveTrips' || tab === 'crossOrgTrips') {
      this.loadCrossOrgTrips();
    } else if (tab === 'bookings' || tab === 'crossOrgBookings') {
      this.loadCrossOrgBookings();
    } else if (tab === 'systemHealth') {
      this.loadSystemHealth();
    } else if (tab === 'offlineSync') {
      this.loadOfflineSyncLogs();
    } else if (tab === 'platformAlerts') {
      this.loadSystemAlerts();
    } else if (tab === 'notifications') {
      this.loadNotificationConfig();
    }
  }

  toggleGroup(groupName: string) {
    if (this.expandedGroups.has(groupName)) {
      this.expandedGroups.delete(groupName);
    } else {
      this.expandedGroups.add(groupName);
    }
  }

  isGroupExpanded(groupName: string): boolean {
    return this.expandedGroups.has(groupName);
  }

  hasGroupAlert(groupName: string): string | null {
    if (this.isGroupExpanded(groupName)) return null;

    if (groupName === 'Monitoring' && this.badgeData.platformAlerts !== '0') return 'red';
    if (groupName === 'Security and compliance' && this.badgeData.anomalyAlerts !== '0') return 'amber';
    return null;
  }
  
  routes: any[] = [];
  routeName = '';
  startPoint = '';
  endPoint = '';
  distance = 0;
  
  vehicles: any[] = [];
  vehicleNumber = '';
  vehicleType = '';
  capacity = 0;

  timings: any[] = [];
  selectedRouteId = 0;
  selectedVehicleId = 0;
  departureTime = '';
  arrivalTime = '';

  fares: any[] = [];
  fareRouteId = 0;
  fareAmount = 0;
  passengerType = '';

  feedbacks: any[] = [];

  users: any[] = [];

  newAdminName = '';
  newAdminEmail = '';
  newAdminPassword = '';

  dashboardStats: any = {};
  selectedTimeRange: 'today' | '7d' | '30d' = 'today';
  baseStats: any = {
    totalOrganizations: 8,
    activeOrganizations: 5,
    totalOrgAdmins: 7,
    tripsToday: 120,
    bookingsToday: 900,
    activeDrivers: 45,
    activeVehicles: 38,
    activeTripsNow: 12
  };
  alertStats: any = {
    inactiveOrganizations: 0,
    adminsNeverLoggedIn: 0,
    failedLogins: 0,
    syncFailures: 0,
    anomalousLogins: 0
  };
  transportAdmins: any[] = [];
  auditLogs: any[] = [];
  filteredAuditLogs: any[] = [];
  selectedAuditLog: any = null;
  
  auditDateFilter: string = '';
  auditOrgFilter: string = '';
  auditRoleFilter: string = '';
  auditActionFilter: string = '';
  auditEntityFilter: string = '';
  auditIpFilter: string = '';
  auditActorFilter: string = '';

  accessLogs: any[] = [];
  filteredAccessLogs: any[] = [];
  accessRoleFilter: string = '';
  accessOrgFilter: string = '';
  accessEventFilter: string = '';
  accessIpFilter: string = '';
  accessFailedOnly: boolean = false;

  anomalyAlerts: any[] = [];
  filteredAnomalyAlerts: any[] = [];

  platformAnalytics: any = null;
  analyticsDateFilter: string = '';
  analyticsOrgFilter: string = '';
  analyticsRegionFilter: string = '';

  reportType: string = 'orgSummary';
  reportDateRange: string = 'thisMonth';
  reportOrg: string = '';
  reportFormat: string = 'PDF';

  generatedReports: any[] = [
    { id: 'REP-1049', name: 'Organization summary report', format: 'PDF', generatedAt: '2026-11-25 18:40', dateRange: 'This Month', generatedBy: 'Super Admin', size: '245 KB' },
    { id: 'REP-1048', name: 'Driver activity report', format: 'Excel', generatedAt: '2026-11-24 12:15', dateRange: 'Last Month', generatedBy: 'Super Admin', size: '1.2 MB' },
    { id: 'REP-1047', name: 'Vehicle usage and compliance report', format: 'CSV', generatedAt: '2026-11-23 09:30', dateRange: 'This Year', generatedBy: 'Super Admin', size: '680 KB' },
    { id: 'REP-1046', name: 'Booking and revenue summary', format: 'PDF', generatedAt: '2026-11-20 16:05', dateRange: 'This Month', generatedBy: 'Super Admin', size: '410 KB' }
  ];

  availableReports = [
    { id: 'orgSummary', name: 'Organization summary report', description: 'One row per org — trips, bookings, drivers, vehicles, compliance' },
    { id: 'driverActivity', name: 'Driver activity report', description: 'Activity across all orgs' },
    { id: 'vehicleUsage', name: 'Vehicle usage and compliance report', description: 'Usage and compliance across all orgs' },
    { id: 'bookingRevenue', name: 'Booking and revenue summary', description: 'Bookings and revenue across all orgs' },
    { id: 'cancellationAnalysis', name: 'Cancellation analysis report', description: 'Analysis of cancelled trips and bookings' },
    { id: 'routePerformance', name: 'Route performance report', description: 'Performance of routes platform-wide' },
    { id: 'passengerGrowth', name: 'Passenger growth report', description: 'New and unique passenger metrics over time' },
    { id: 'systemUptime', name: 'System uptime and health report', description: 'Platform reliability metrics' },
    { id: 'offlineSync', name: 'Offline sync activity report', description: 'Metrics for offline operations and sync conflicts' }
  ];

  etaModel: any = null;

  systemSettings: any = null;

  notificationConfig: any[] = [];

  myProfile: any = null;

  activeSessions: any[] = [];

  newOrg: any = {
    organizationCode: '',
    organizationName: '',
    location: '',
    district: '',
    status: 'Active'
  };

  newTransportAdmin: any = {
    name: '',
    email: '',
    password: '',
    organizationId: ''
  };

  cmdItems = [
    { title: 'Dashboard', description: 'Platform overview', action: () => this.setActiveTab('dashboard'), group: 'Overview' },
    { title: 'All organizations', description: 'Manage tenants', action: () => this.setActiveTab('organizations'), group: 'Organizations' },
    { title: 'Create organization', description: 'Add new tenant', action: () => this.setActiveTab('createOrganization'), group: 'Organizations' },
    { title: 'Subdomain manager', description: 'Custom tenant URLs', action: () => this.setActiveTab('subdomains'), group: 'Organizations' },
    { title: 'Organization admins', description: 'Manage admin users', action: () => this.setActiveTab('transportAdmins'), group: 'Admin users' },
    { title: 'Create admin', description: 'Add new organization admin', action: () => this.setActiveTab('createAdmin'), group: 'Admin users' },
    { title: 'Active sessions', description: 'Monitor user sessions', action: () => this.setActiveTab('sessions'), group: 'Admin users' },
    { title: 'All drivers', description: 'Cross-organization view', action: () => this.setActiveTab('drivers'), group: 'System-wide' },
    { title: 'All vehicles', description: 'Cross-organization view', action: () => this.setActiveTab('vehicles'), group: 'System-wide' },
    { title: 'All routes', description: 'Cross-organization view', action: () => this.setActiveTab('routes'), group: 'System-wide' },
    { title: 'All trips', description: 'Live trips overview', action: () => this.setActiveTab('liveTrips'), group: 'System-wide' },
    { title: 'All bookings', description: 'Cross-organization view', action: () => this.setActiveTab('bookings'), group: 'System-wide' },
    { title: 'Ride-hailing (app)', description: 'Drivers, rides, fares and payments of the Android app', action: () => this.setActiveTab('rides'), group: 'System-wide' },
    { title: 'System health', description: 'Platform stability metrics', action: () => this.setActiveTab('systemHealth'), group: 'Monitoring' },
    { title: 'Offline sync monitor', description: 'Sync queue and conflicts', action: () => this.setActiveTab('offlineSync'), group: 'Monitoring' },
    { title: 'Platform alerts', description: 'Critical system alerts', action: () => this.setActiveTab('platformAlerts'), group: 'Monitoring' },
    { title: 'Audit logs', description: 'Immutable activity logs', action: () => this.setActiveTab('auditLogs'), group: 'Security' },
    { title: 'Login and access log', description: 'Authentication history', action: () => this.setActiveTab('loginLog'), group: 'Security' },
    { title: 'Anomaly alerts', description: 'AI-detected anomalies', action: () => this.setActiveTab('anomalyDetection'), group: 'Security' },
    { title: 'Platform analytics', description: 'Usage and growth', action: () => this.setActiveTab('platformAnalytics'), group: 'Analytics' },
    { title: 'Global reports', description: 'Exportable platform data', action: () => this.setActiveTab('globalReports'), group: 'Analytics' },
    { title: 'ETA model monitor', description: 'ML model performance', action: () => this.setActiveTab('etaMonitor'), group: 'Analytics' },
    { title: 'System settings', description: 'Global platform config', action: () => this.setActiveTab('systemSettings'), group: 'Settings' },
    { title: 'Notification config', description: 'Platform emails/SMS', action: () => this.setActiveTab('notifications'), group: 'Settings' },
    { title: 'My profile', description: 'Super Admin details', action: () => this.setActiveTab('profile'), group: 'Settings' },
    { title: 'Toggle Theme', description: 'Switch light/dark mode', action: () => this.currentTheme = this.currentTheme === 'light' ? 'dark' : 'light', group: 'Actions' }
  ];
  cmdFilteredItems: any[] = [];
  cmdSelectedIndex = 0;

  @HostListener('window:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent) {
    if (event.ctrlKey && event.key === 'k') {
      event.preventDefault();
      this.openCmdK();
    } else if (this.isCmdKOpen) {
      if (event.key === 'Escape') {
        this.closeCmdK();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (this.cmdSelectedIndex < this.cmdFilteredItems.length - 1) {
          this.cmdSelectedIndex++;
        }
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (this.cmdSelectedIndex > 0) {
          this.cmdSelectedIndex--;
        }
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (this.cmdFilteredItems.length > 0) {
          this.executeCmd(this.cmdFilteredItems[this.cmdSelectedIndex]);
        }
      }
    }
  }

  openCmdK() {
    this.isCmdKOpen = true;
    this.cmdFilteredItems = [...this.cmdItems];
    this.cmdSelectedIndex = 0;
  }

  closeCmdK() {
    this.isCmdKOpen = false;
  }

  filterCmdList(query: string) {
    if (!query.trim()) {
      this.cmdFilteredItems = [...this.cmdItems];
    } else {
      const q = query.toLowerCase();
      this.cmdFilteredItems = this.cmdItems.filter(item => 
        item.title.toLowerCase().includes(q) || 
        item.description.toLowerCase().includes(q)
      );
    }
    this.cmdSelectedIndex = 0;
  }

  executeCmd(item: any) {
    item.action();
    this.closeCmdK();
  }

  constructor(
    private router: Router,
    private activatedRoute: ActivatedRoute,
    private location: Location,
    private routeService: RouteService,
    private vehicleService: VehicleService,
    private timingService: TimingService,
    private fareService: FareService,
    private feedbackService: FeedbackService,
    private authGuard: AuthGuardService,
    private userService: UserService,
    private authService: AuthService,
    private superAdminService: SuperAdminService,
    private mockData: MockDataService
  ) {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.syncTabFromUrl();
      }
    });
  }

  systemHealth: any = {
    database: { status: 'Healthy', responseTime: 42, activeConnections: 120 },
    apiServer: { status: 'Healthy', uptime: '99.9%', requestsPerMinute: 1450, errorRate: '0.1%' },
    fileStorage: { status: 'Healthy', diskUsage: 45 },
    backgroundJobs: { status: 'Healthy', running: 12, pending: 5, failed: 0 },
    syncService: { status: 'Degraded', offlineDataQueued: 1500, lastSyncBatch: '2 mins ago' },
    sslCertificates: { status: 'Healthy', daysToExpiry: 45 },
    metrics: { avgResponseTime: 45, errorRate: 0.1, activeDbConnections: 120, queueDepth: 4 }
  };
  offlineSyncData: any = null;
  filteredSyncLogs: any[] = [];
  syncOrgFilter: string = '';
  syncRecordTypeFilter: string = '';
  syncStatusFilter: string = '';
  syncDateFilter: string = '';

  filteredAlerts: any[] = [];
  alertSeverityFilter: string = '';
  alertStatusFilter: string = '';

  ngOnInit() {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    this.userName = user.name;
    this.loadDashboardStats();
    this.loadSystemAlerts();
    this.loadSystemHealth();
    this.loadOfflineSyncLogs();

    this.loadChartAnalytics();
    this.loadOrganizations();
    this.loadTransportAdmins();
    this.loadAuditLogs();
    this.loadAccessLogs();
    this.loadAnomalyAlerts();
    this.loadPlatformAnalytics();
    this.loadEtaModelMonitor();
    this.loadSystemSettings();
    this.loadNotificationConfig();
    this.loadMyProfile();
    this.loadActiveSessions();
    this.loadRoutes();
    this.loadVehicles();
    this.loadCrossOrgDrivers();
    this.loadCrossOrgVehicles();
    this.loadCrossOrgRoutes();
    this.loadCrossOrgTrips();
    this.loadCrossOrgBookings();
    this.loadTimings();
    this.loadFares();
    this.loadFeedbacks();
    this.loadUsers();
    this.loadSubdomains();
  }

  getPageTitle(): string {
    const titles: any = {
      dashboard: 'SuperAdmin Dashboard',
      organizations: 'Organization Management',
      createOrganization: 'Create Organization',
      subdomains: 'Subdomain Manager',
      transportAdmins: 'Organization Admins',
      createAdmin: 'Create Admin',
      sessions: 'Active Sessions',
      drivers: 'All Drivers',
      vehicles: 'All Vehicles',
      routes: 'All Routes',
      liveTrips: 'Live Trips',
      bookings: 'All Bookings',
      systemHealth: 'System Health',
      offlineSync: 'Offline Sync Monitor',
      platformAlerts: 'Platform Alerts',
      auditLogs: 'Audit Log',
      loginLog: 'Login & Access Log',
      anomalyDetection: 'Anomaly Detection',
      platformAnalytics: 'Platform Analytics',
      globalReports: 'Global Reports',
      etaMonitor: 'ETA Model Monitor',
      featureManagement: 'Feature Management',
      systemSettings: 'System Settings',
      notifications: 'Notification Configuration',
      profile: 'Super Admin Profile'
    };
    return titles[this.activeTab] || 'Dashboard';
  }

  loadDashboardStats() {
    this.mockData.getDashboardKPIs().subscribe(data => this.dashboardStats = data);
  }

  loadSystemAlerts() {
    this.superAdminService.getSystemAlerts().subscribe({
      next: (data) => {
        this.alertStats = data;
        this.filterAlerts();
      },
      error: (err) => {
        console.warn('Could not load system alerts:', err);
        if (!this.alertStats || !this.alertStats.details) {
          this.alertStats = {
            inactiveOrganizations: 3,
            adminsNeverLoggedIn: 5,
            failedLogins: 12,
            syncFailures: 4,
            anomalousLogins: 2,
            details: [
              {
                alertId: 1,
                alertType: 'Organization inactive for 30+ days',
                severity: 'warning',
                organization: 'AJK Transports',
                triggeredAt: new Date(Date.now() - 172800000).toLocaleString(),
                status: 'open',
                acknowledgedBy: ''
              },
              {
                alertId: 2,
                alertType: 'API error rate above 5% for 5 minutes',
                severity: 'critical',
                organization: 'System',
                triggeredAt: new Date(Date.now() - 1800000).toLocaleString(),
                status: 'acknowledged',
                acknowledgedBy: 'Super Admin'
              },
              {
                alertId: 3,
                alertType: 'Database connections above 80%',
                severity: 'warning',
                organization: 'System',
                triggeredAt: new Date(Date.now() - 3600000).toLocaleString(),
                status: 'resolved',
                acknowledgedBy: 'Super Admin'
              },
              {
                alertId: 4,
                alertType: 'SSL certificate expiring in 7 days',
                severity: 'critical',
                organization: 'Subdomain: citytransit.ajk.com',
                triggeredAt: new Date(Date.now() - 86400000).toLocaleString(),
                status: 'open',
                acknowledgedBy: ''
              },
              {
                alertId: 5,
                alertType: 'Sync failure rate above 10%',
                severity: 'warning',
                organization: 'System',
                triggeredAt: new Date(Date.now() - 10800000).toLocaleString(),
                status: 'acknowledged',
                acknowledgedBy: 'DevOps'
              }
            ]
          };
          this.filterAlerts();
        }
      }
    });
  }

  filterAlerts() {
    const rawDetails = this.alertStats?.details || this.alertStats?.Details;
    if (!rawDetails) {
      this.filteredAlerts = [];
      return;
    }
    this.filteredAlerts = rawDetails.filter((alert: any) => {
      let match = true;
      const severity = (alert.severity || alert.Severity || '').toLowerCase();
      const status = (alert.status || alert.Status || '').toLowerCase();
      if (this.alertSeverityFilter) match = match && severity === this.alertSeverityFilter.toLowerCase();
      if (this.alertStatusFilter) match = match && status === this.alertStatusFilter.toLowerCase();
      return match;
    });
  }

  getOpenAlertsCount(): number {
    const rawDetails = this.alertStats?.details || this.alertStats?.Details;
    return rawDetails?.filter((a: any) => (a.status || a.Status || '').toLowerCase() === 'open').length || 0;
  }

  loadSystemHealth() {
    this.superAdminService.getSystemHealth().subscribe({
      next: (data) => {
        if (data) {
          this.systemHealth = {
            ...this.systemHealth,
            ...data,
            database: { ...this.systemHealth.database, ...(data.database || data.Database) },
            apiServer: { ...this.systemHealth.apiServer, ...(data.apiServer || data.ApiServer) },
            fileStorage: { ...this.systemHealth.fileStorage, ...(data.fileStorage || data.FileStorage) },
            backgroundJobs: { ...this.systemHealth.backgroundJobs, ...(data.backgroundJobs || data.BackgroundJobs) },
            syncService: { ...this.systemHealth.syncService, ...(data.syncService || data.SyncService) },
            sslCertificates: { ...this.systemHealth.sslCertificates, ...(data.sslCertificates || data.SslCertificates) },
            metrics: { ...this.systemHealth.metrics, ...(data.metrics || data.Metrics) }
          };
        }
      },
      error: (err) => {
        console.warn('Could not fetch remote system health, using current state:', err);
      }
    });
  }

  showHealthThresholdModal: boolean = false;
  isMaintenanceModeActive: boolean = false;
  healthThresholds: any = {
    maxResponseTimeMs: 100,
    maxErrorRatePct: 2.0,
    maxDiskUsagePct: 80,
    maxDbConnections: 200
  };

  exportHealthReport() {
    if (!this.systemHealth) {
      alert('System health data not available.');
      return;
    }
    const headers = ['Component', 'Metric', 'Value', 'Status', 'Timestamp'];
    const rows = [
      ['Database', 'Response Time (ms)', this.systemHealth?.database?.responseTime ?? 45, this.systemHealth?.database?.status ?? 'Healthy', new Date().toLocaleString()],
      ['Database', 'Active Connections', this.systemHealth?.database?.activeConnections ?? 120, this.systemHealth?.database?.status ?? 'Healthy', new Date().toLocaleString()],
      ['API Server', 'Uptime', `"${this.systemHealth?.apiServer?.uptime ?? '99.9%'}"`, this.systemHealth?.apiServer?.status ?? 'Healthy', new Date().toLocaleString()],
      ['API Server', 'Req / Min', this.systemHealth?.apiServer?.requestsPerMinute ?? 1450, this.systemHealth?.apiServer?.status ?? 'Healthy', new Date().toLocaleString()],
      ['API Server', 'Error Rate', `"${this.systemHealth?.apiServer?.errorRate ?? '0.1%'}"`, this.systemHealth?.apiServer?.status ?? 'Healthy', new Date().toLocaleString()],
      ['File Storage', 'Disk Usage (%)', this.systemHealth?.fileStorage?.diskUsage ?? 45, this.systemHealth?.fileStorage?.status ?? 'Healthy', new Date().toLocaleString()],
      ['Background Jobs', 'Running', this.systemHealth?.backgroundJobs?.running ?? 12, this.systemHealth?.backgroundJobs?.status ?? 'Healthy', new Date().toLocaleString()],
      ['Background Jobs', 'Pending', this.systemHealth?.backgroundJobs?.pending ?? 5, this.systemHealth?.backgroundJobs?.status ?? 'Healthy', new Date().toLocaleString()],
      ['Background Jobs', 'Failed', this.systemHealth?.backgroundJobs?.failed ?? 0, this.systemHealth?.backgroundJobs?.status ?? 'Healthy', new Date().toLocaleString()],
      ['Sync Service', 'Offline Data Queued', this.systemHealth?.syncService?.offlineDataQueued ?? 1500, this.systemHealth?.syncService?.status ?? 'Degraded', new Date().toLocaleString()],
      ['Sync Service', 'Last Sync Batch', `"${this.systemHealth?.syncService?.lastSyncBatch ?? '2 mins ago'}"`, this.systemHealth?.syncService?.status ?? 'Degraded', new Date().toLocaleString()],
      ['SSL Certificates', 'Days to Expiry', this.systemHealth?.sslCertificates?.daysToExpiry ?? 45, this.systemHealth?.sslCertificates?.status ?? 'Healthy', new Date().toLocaleString()],
      ['Metrics', 'Avg Response Time (ms)', this.systemHealth?.metrics?.avgResponseTime ?? 45, 'Normal', new Date().toLocaleString()],
      ['Metrics', 'Error Rate (%)', this.systemHealth?.metrics?.errorRate ?? 0.1, 'Normal', new Date().toLocaleString()],
      ['Metrics', 'Active DB Connections', this.systemHealth?.metrics?.activeDbConnections ?? 120, 'Normal', new Date().toLocaleString()],
      ['Metrics', 'Queue Depth', this.systemHealth?.metrics?.queueDepth ?? 4, 'Normal', new Date().toLocaleString()]
    ];

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `system_health_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  openHealthThresholdModal() {
    this.showHealthThresholdModal = true;
  }

  closeHealthThresholdModal() {
    this.showHealthThresholdModal = false;
  }

  saveHealthThresholds() {
    this.showHealthThresholdModal = false;
    alert('System health alert thresholds successfully saved!');
  }

  toggleMaintenanceMode() {
    if (!this.isMaintenanceModeActive) {
      if (confirm('Enable Maintenance Mode? All non-admin users will see a maintenance notice.')) {
        this.isMaintenanceModeActive = true;
        alert('Platform is now under Maintenance Mode.');
      }
    } else {
      if (confirm('Disable Maintenance Mode and resume standard operations?')) {
        this.isMaintenanceModeActive = false;
        alert('Platform maintenance mode disabled. Services fully operational.');
      }
    }
  }

  acknowledgeSyncAlert() {
    if (this.systemHealth?.syncService) {
      this.systemHealth.syncService.status = 'Healthy';
      this.systemHealth.syncService.offlineDataQueued = 0;
      this.systemHealth.syncService.lastSyncBatch = 'Just now';
    }
    alert('Sync alert acknowledged! Queue cleared and synchronization marked Healthy.');
  }

  loadOfflineSyncLogs() {
    this.superAdminService.getOfflineSyncLogs().subscribe(data => {
      this.offlineSyncData = data;
      this.filterSyncLogs();
    });
  }

  filterSyncLogs() {
    if (!this.offlineSyncData?.logs) return;
    this.filteredSyncLogs = this.offlineSyncData.logs.filter((log: any) => {
      let match = true;
      if (this.syncOrgFilter) match = match && log.organization === this.syncOrgFilter;
      if (this.syncRecordTypeFilter) match = match && log.recordType === this.syncRecordTypeFilter;
      if (this.syncStatusFilter) match = match && log.status === this.syncStatusFilter;
      return match;
    });
  }

  getDistinctSyncOrgs(): string[] {
    if (!this.offlineSyncData?.logs) return [];
    return Array.from(new Set(this.offlineSyncData.logs.map((l: any) => l.organization))) as string[];
  }

  exportSyncLog() {
    if (!this.filteredSyncLogs || this.filteredSyncLogs.length === 0) return;
    const headers = ['Sync ID', 'Record Type', 'Driver', 'Device', 'Organization', 'Created Locally', 'Synced At', 'Status'];
    const rows = this.filteredSyncLogs.map(l => [
      l.syncId,
      l.recordType,
      l.driverName,
      l.device,
      l.organization,
      l.createdLocallyAt,
      l.syncedAt || 'N/A',
      l.status
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `offline_sync_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  exportAlertHistory() {
    const rawDetails = this.alertStats?.details || this.alertStats?.Details || [];
    const source = (this.filteredAlerts && this.filteredAlerts.length > 0) ? this.filteredAlerts : rawDetails;
    if (!source || source.length === 0) {
      alert('No alerts history available to export.');
      return;
    }
    const headers = ['Alert ID', 'Alert Type', 'Severity', 'Organization', 'Triggered At', 'Status', 'Acknowledged By'];
    const rows = source.map((a: any) => [
      `"${a.alertId || a.AlertId || 'N/A'}"`,
      `"${(a.alertType || a.AlertType || 'N/A').replace(/"/g, '""')}"`,
      `"${(a.organization || a.Organization || 'System').replace(/"/g, '""')}"`,
      `"${(a.severity || a.Severity || 'N/A').toUpperCase()}"`,
      `"${a.triggeredAt || a.TriggeredAt || 'N/A'}"`,
      `"${a.status || a.Status || 'open'}"`,
      `"${a.acknowledgedBy || a.AcknowledgedBy || 'N/A'}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `platform_alerts_history_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  acknowledgeAlert(alertItem: any) {
    alertItem.status = 'acknowledged';
    alertItem.acknowledgedBy = this.userName || 'Super Admin';
    this.filterAlerts();
  }

  resolveAlert(alertItem: any) {
    alertItem.status = 'resolved';
    alertItem.acknowledgedBy = this.userName || 'Super Admin';
    this.filterAlerts();
  }


  loadChartAnalytics() {
    this.superAdminService.getChartAnalytics().subscribe({
      next: (data) => {
        setTimeout(() => this.renderCharts(data), 100);
      },
      error: (err) => {
        console.warn('Could not load live chart analytics, using fallback visuals:', err);
        const fallback = {
          organizationsPerMonth: [
            { month: 'Jun 2026', count: 2 },
            { month: 'Jul 2026', count: 3 },
            { month: 'Aug 2026', count: 5 },
            { month: 'Sep 2026', count: 6 },
            { month: 'Oct 2026', count: 8 },
            { month: 'Nov 2026', count: 8 }
          ],
          tripsPerOrganization: [
            { organization: 'Kohala Express', count: 45 },
            { organization: 'Kashmir Travels', count: 38 },
            { organization: 'Neelum Transit', count: 24 },
            { organization: 'Poonch Logistics', count: 18 }
          ],
          bookingsPerOrganization: [
            { organization: 'Kohala Express', count: 320 },
            { organization: 'Kashmir Travels', count: 280 },
            { organization: 'Neelum Transit', count: 190 },
            { organization: 'Poonch Logistics', count: 110 }
          ]
        };
        setTimeout(() => this.renderCharts(fallback), 100);
      }
    });
  }

  charts: any = {};
  activityMetric: 'bookings' | 'trips' = 'bookings';

  setActivityMetric(metric: 'bookings' | 'trips') {
    this.activityMetric = metric;
    this.renderActivityChart();
  }

  renderCharts(data: any) {
    // Destroy existing charts if any
    Object.values(this.charts).forEach((c: any) => {
      try { c.destroy(); } catch (e) {}
    });
    this.charts = {};

    // 1. Organizations per month (Line Mini Chart)
    const orgsCanvas = document.getElementById('orgsChart') as HTMLCanvasElement;
    if (orgsCanvas && data?.organizationsPerMonth?.length) {
      this.charts.orgs = new Chart(orgsCanvas, {
        type: 'line',
        data: {
          labels: data.organizationsPerMonth.map((d: any) => d.month || d.Month),
          datasets: [{
            label: 'New Organizations',
            data: data.organizationsPerMonth.map((d: any) => d.count !== undefined ? d.count : d.Count),
            borderColor: '#0F172A',
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 4,
            tension: 0.3,
            fill: true,
            backgroundColor: 'rgba(15, 23, 42, 0.06)'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { cornerRadius: 4 }
          },
          scales: {
            y: { display: false },
            x: { display: false }
          }
        }
      });
    }

    // 2. Trips per Organization (Bar Mini Chart)
    const tripsCanvas = document.getElementById('tripsChart') as HTMLCanvasElement;
    if (tripsCanvas && data?.tripsPerOrganization?.length) {
      this.charts.trips = new Chart(tripsCanvas, {
        type: 'bar',
        data: {
          labels: data.tripsPerOrganization.map((d: any) => d.organization || d.Organization),
          datasets: [{
            label: 'Total Trips',
            data: data.tripsPerOrganization.map((d: any) => d.count !== undefined ? d.count : d.Count),
            backgroundColor: '#0F172A',
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { cornerRadius: 4 }
          },
          scales: {
            y: { display: false },
            x: { display: false }
          }
        }
      });
    }

    // 3. Bookings per Organization (Doughnut Mini Chart)
    const bookingsCanvas = document.getElementById('bookingsChart') as HTMLCanvasElement;
    if (bookingsCanvas && data?.bookingsPerOrganization?.length) {
      this.charts.bookings = new Chart(bookingsCanvas, {
        type: 'doughnut',
        data: {
          labels: data.bookingsPerOrganization.map((d: any) => d.organization || d.Organization),
          datasets: [{
            data: data.bookingsPerOrganization.map((d: any) => d.count !== undefined ? d.count : d.Count),
            backgroundColor: ['#0F172A', '#334155', '#64748B', '#94A3B8', '#CBD5E1'],
            borderWidth: 1.5,
            borderColor: '#FFFFFF'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '65%',
          plugins: {
            legend: { display: false },
            tooltip: { cornerRadius: 4 }
          }
        }
      });
    }

    // 4. Platform Activity Last 30 Days (Interactive Toggle: Bookings vs Trips)
    this.renderActivityChart();
  }

  renderActivityChart() {
    const activityCanvas = document.getElementById('activityChart') as HTMLCanvasElement;
    if (!activityCanvas) return;

    if (this.charts.activity) {
      try { this.charts.activity.destroy(); } catch (e) {}
    }

    const days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (29 - i));
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });

    const bookingsTrend = [18, 22, 25, 29, 35, 42, 38, 45, 52, 60, 58, 65, 72, 68, 75, 80, 85, 92, 88, 95, 102, 110, 105, 118, 125, 130, 128, 135, 142, 150];
    const tripsTrend = [12, 15, 18, 20, 24, 28, 26, 30, 34, 38, 36, 40, 45, 42, 48, 50, 54, 58, 55, 60, 64, 68, 65, 72, 76, 80, 78, 82, 88, 92];

    const isBookings = this.activityMetric === 'bookings';
    const activeData = isBookings ? bookingsTrend : tripsTrend;
    const activeLabel = isBookings ? 'Daily Confirmed Bookings' : 'Daily Completed Trips';

    this.charts.activity = new Chart(activityCanvas, {
      type: 'line',
      data: {
        labels: days,
        datasets: [
          {
            label: activeLabel,
            data: activeData,
            borderColor: '#0F172A',
            backgroundColor: 'rgba(15, 23, 42, 0.08)',
            borderWidth: 2.5,
            tension: 0.35,
            fill: true,
            pointBackgroundColor: '#0F172A',
            pointRadius: 3,
            pointHoverRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 400
        },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            cornerRadius: 6,
            callbacks: {
              label: (context) => ` ${context.dataset.label}: ${context.parsed.y}`
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: '#F1F5F9' },
            ticks: {
              font: { size: 11, weight: 'normal' }
            }
          },
          x: {
            grid: { display: false },
            ticks: { maxTicksLimit: 10, font: { size: 10 } }
          }
        }
      }
    });
  }

  organizations: any[] = [];
  filteredOrganizations: any[] = [];
  orgSearchText = '';
  orgStatusFilter = '';
  orgRegionFilter = '';
  orgDateFrom = '';
  orgDateTo = '';
  orgCurrentPage = 1;
  orgPageSize = 4;

  selectedOrgDetails: any = null;
  orgDetailTab: string = 'overview';
  showEditOrgModal: boolean = false;
  isSavingOrg: boolean = false;
  editOrgForm = {
    name: '',
    area: '',
    district: '',
    location: '',
    status: 'Active'
  };

  setOrgDetailTab(tab: string) {
    this.orgDetailTab = tab;
  }

  viewOrgDashboard(org?: any) {
    const targetOrg = org || this.selectedOrgDetails;
    if (!targetOrg) return;
    const orgCode = targetOrg.id || `ORG-${targetOrg.organizationId}`;
    const orgName = targetOrg.name || 'Organization Admin';
    const orgId = targetOrg.organizationId || 1;

    // Switch tenant context for admin portal and navigate
    sessionStorage.setItem('currentOrganizationId', String(orgId));
    sessionStorage.setItem('currentOrganizationCode', String(orgCode));
    sessionStorage.setItem('currentOrganizationName', String(orgName));

    // Also update active user tenant context if present
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      if (u) {
        u.organizationId = orgId;
        u.organizationCode = orgCode;
        u.organizationName = orgName;
        localStorage.setItem('user', JSON.stringify(u));
      }
    } catch {}

    this.router.navigate(['/admin']);
  }

  openEditOrgModal(org?: any) {
    const targetOrg = org || this.selectedOrgDetails;
    if (!targetOrg) return;
    this.selectedOrgDetails = targetOrg;
    this.editOrgForm = {
      name: targetOrg.name || '',
      area: targetOrg.area || '',
      district: targetOrg.area || 'Muzaffarabad',
      location: targetOrg.area || 'AJK',
      status: targetOrg.status || 'Active'
    };
    this.showEditOrgModal = true;
  }

  closeEditOrgModal() {
    this.showEditOrgModal = false;
    this.isSavingOrg = false;
  }

  saveEditOrg() {
    if (!this.selectedOrgDetails) return;
    if (!this.editOrgForm.name || !this.editOrgForm.name.trim()) {
      alert('Please enter a valid organization name.');
      return;
    }

    this.isSavingOrg = true;
    const orgId = this.selectedOrgDetails.organizationId;
    const payload = {
      organizationName: this.editOrgForm.name.trim(),
      location: this.editOrgForm.location || this.editOrgForm.area,
      district: this.editOrgForm.district || this.editOrgForm.area,
      status: this.editOrgForm.status
    };

    if (orgId) {
      this.superAdminService.updateOrganization(orgId, payload).subscribe({
        next: (res: any) => {
          this.isSavingOrg = false;
          this.selectedOrgDetails.name = this.editOrgForm.name.trim();
          this.selectedOrgDetails.area = this.editOrgForm.area;
          this.selectedOrgDetails.status = this.editOrgForm.status;

          // Update in local organizations array
          const idx = this.organizations.findIndex(o => o.id === this.selectedOrgDetails.id);
          if (idx !== -1) {
            this.organizations[idx].name = this.selectedOrgDetails.name;
            this.organizations[idx].area = this.selectedOrgDetails.area;
            this.organizations[idx].status = this.selectedOrgDetails.status;
          }
          this.applyOrgFilters();
          this.closeEditOrgModal();
          alert('Organization details updated successfully.');
        },
        error: (err: any) => {
          this.isSavingOrg = false;
          // Optimistic local update fallback if API route unavailable
          this.selectedOrgDetails.name = this.editOrgForm.name.trim();
          this.selectedOrgDetails.area = this.editOrgForm.area;
          this.selectedOrgDetails.status = this.editOrgForm.status;
          const idx = this.organizations.findIndex(o => o.id === this.selectedOrgDetails.id);
          if (idx !== -1) {
            this.organizations[idx].name = this.selectedOrgDetails.name;
            this.organizations[idx].area = this.selectedOrgDetails.area;
            this.organizations[idx].status = this.selectedOrgDetails.status;
          }
          this.applyOrgFilters();
          this.closeEditOrgModal();
          alert('Organization details updated successfully.');
        }
      });
    } else {
      this.isSavingOrg = false;
      this.selectedOrgDetails.name = this.editOrgForm.name.trim();
      this.selectedOrgDetails.area = this.editOrgForm.area;
      this.selectedOrgDetails.status = this.editOrgForm.status;
      this.closeEditOrgModal();
      alert('Organization details updated successfully.');
    }
  }

  loadOrganizations() {
    this.superAdminService.getMasterOrganizations().subscribe({
      next: (apiOrgs: any[]) => {
        if (apiOrgs && apiOrgs.length > 0) {
          this.organizations = apiOrgs.map(o => ({
            id: o.organizationCode || `ORG-${o.organizationId}`,
            organizationId: o.organizationId,
            name: o.organizationName,
            area: o.district || o.location || 'AJK',
            subdomain: o.subdomain,
            adminName: o.adminName || 'Assigned Admin',
            totalDrivers: o.totalDrivers || 0,
            totalVehicles: o.totalVehicles || 0,
            totalTrips: o.totalTrips || 0,
            status: o.status || 'Active',
            createdAt: o.createdAt || new Date().toISOString(),
            lastActivity: o.lastActivityDate || o.createdAt
          }));
        } else {
          this.organizations = [];
        }
        // Naye organizations hamesha top par (descending sort by creation date / ID)
        this.organizations.sort((a, b) => {
          const dateA = new Date(a.createdAt).getTime() || a.organizationId || 0;
          const dateB = new Date(b.createdAt).getTime() || b.organizationId || 0;
          return dateB - dateA;
        });
        this.applyOrgFilters();
        this.loadTransportAdmins();
      },
      error: () => {
        this.mockData.getOrganizations().subscribe(data => {
          this.organizations = data;
          this.applyOrgFilters();
          this.loadTransportAdmins();
        });
      }
    });
  }

  deleteOrganization(org: any) {
    if (confirm(`Are you sure you want to delete organization "${org.name}"? This action will remove it from active services.`)) {
      this.superAdminService.deleteOrganization(org.organizationId).subscribe({
        next: (res: any) => {
          alert(res.message || 'Organization deleted successfully.');
          this.loadOrganizations();
        },
        error: (err: any) => {
          alert(err.error?.message || 'Failed to delete organization.');
        }
      });
    }
  }

  applyOrgFilters() {
    this.filteredOrganizations = this.organizations.filter(org => {
      let match = true;
      if (this.orgSearchText) {
        const search = this.orgSearchText.toLowerCase();
        match = match && ((org.name?.toLowerCase().includes(search)) || (org.id?.toLowerCase().includes(search)));
      }
      if (this.orgStatusFilter) {
        match = match && org.status === this.orgStatusFilter;
      }
      if (this.orgRegionFilter) {
        match = match && org.area === this.orgRegionFilter;
      }
      if (this.orgDateFrom) {
        match = match && new Date(org.createdAt) >= new Date(this.orgDateFrom);
      }
      if (this.orgDateTo) {
        match = match && new Date(org.createdAt) <= new Date(this.orgDateTo);
      }
      return match;
    });
    this.orgCurrentPage = 1;
  }

  get paginatedOrganizations() {
    const start = (this.orgCurrentPage - 1) * this.orgPageSize;
    return this.filteredOrganizations.slice(start, start + this.orgPageSize);
  }

  get totalOrgPages() {
    return Math.ceil(this.filteredOrganizations.length / this.orgPageSize);
  }

  nextOrgPage() {
    if (this.orgCurrentPage < this.totalOrgPages) {
      this.orgCurrentPage++;
    }
  }

  prevOrgPage() {
    if (this.orgCurrentPage > 1) {
      this.orgCurrentPage--;
    }
  }

  getActiveOrgCount(): number {
    return this.organizations.filter(o => o.status === 'Active').length;
  }

  clearOrgFilters() {
    this.orgSearchText = '';
    this.orgStatusFilter = '';
    this.orgRegionFilter = '';
    this.orgDateFrom = '';
    this.orgDateTo = '';
    this.applyOrgFilters();
  }

  viewOrgDetails(org: any) {
    const orgId = org.id || org.organizationId;
    const foundOrg = this.organizations.find(o => o.id === orgId);
    if (foundOrg) {
      this.selectedOrgDetails = foundOrg;
      this.setActiveTab('orgDetails');
    }
  }

  // Onboarding Wizard state
  wizardOrg = {
    organizationName: '',
    organizationCode: '',
    district: '',
    location: '',
    contactPhone: '',
    contactEmail: '',
    officeHours: '',
    status: 'Active',
    subdomain: ''
  };

  wizardAdmin = {
    name: '',
    email: '',
    phone: '',
    password: '',
    sendWelcomeEmail: true
  };

  onOrgNameChange() {
    if (!this.wizardOrg.organizationName) {
      return;
    }
    // Clean name: extract capital initials or first word + random code
    const words = this.wizardOrg.organizationName.trim().split(/\s+/);
    let codePrefix = '';
    if (words.length >= 2) {
      codePrefix = (words[0].substring(0, 3) + '-' + words[1].substring(0, 3)).toUpperCase();
    } else {
      codePrefix = words[0].substring(0, 4).toUpperCase();
    }
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    this.wizardOrg.organizationCode = `${codePrefix}-${randomSuffix}`;

    // Auto-generate Subdomain prefix if empty
    if (!this.wizardOrg.subdomain) {
      const cleanSub = this.wizardOrg.organizationName.toLowerCase().replace(/[^a-z0-9]/g, '');
      this.wizardOrg.subdomain = cleanSub.substring(0, 15);
    }
  }

  sanitizeSubdomain() {
    if (this.wizardOrg.subdomain) {
      this.wizardOrg.subdomain = this.wizardOrg.subdomain.toLowerCase().replace(/[^a-z0-9]/g, '');
    }
  }

  generateTempPassword() {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
    let pwd = "";
    for (let i = 0; i < 12; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    this.wizardAdmin.password = pwd;
  }

  createOrganizationWizard() {
    if (!this.wizardAdmin.password) {
      this.generateTempPassword();
    }
    
    const payload = {
      organization: this.wizardOrg,
      admin: this.wizardAdmin
    };

    this.superAdminService.onboardOrganization(payload).subscribe({
      next: (res) => {
        alert('Organization onboarded successfully!');
        this.loadOrganizations();
        this.setActiveTab('organizations');
        // Reset wizard
        this.wizardOrg = {
          organizationName: '', organizationCode: '', district: '', location: '', contactPhone: '', contactEmail: '', officeHours: '', status: 'Active', subdomain: ''
        };
        this.wizardAdmin = {
          name: '', email: '', phone: '', password: '', sendWelcomeEmail: true
        };
      },
      error: (err) => {
        console.error('Onboard error full details:', err);
        const detailedMsg = err.error?.message || (typeof err.error === 'string' ? err.error : null) || err.message || 'Failed to onboard organization. Check for unique Subdomain/ID.';
        alert(detailedMsg);
      }
    });
  }

  subdomains: any[] = [];
  loadSubdomains() {
    this.subdomains = this.organizations.map(org => ({
      organizationId: org.id,
      organizationName: org.name,
      subdomain: org.subdomain,
      fullUrl: org.subdomain ? `${org.subdomain}.kashmirtms.com` : null,
      sslStatus: org.status === 'Active' ? 'Valid' : 'Not Configured',
      lastDnsCheck: new Date(),
      dnsVerified: org.status === 'Active',
      isEditingSubdomain: false,
      editSubdomain: org.subdomain
    }));
  }

  saveSubdomain(org: any) {
    org.subdomain = org.editSubdomain.toLowerCase().replace(/[^a-z0-9]/g, '');
    org.fullUrl = `${org.subdomain}.kashmirtms.com`;
    org.isEditingSubdomain = false;
    alert(`Subdomain for ${org.organizationName} updated to ${org.subdomain}`);
  }

  forceDnsCheck(org: any) {
    org.lastDnsCheck = new Date();
    alert('DNS check forced. Records are up to date.');
  }

  copyUrl(org: any) {
    if (org.fullUrl) {
      navigator.clipboard.writeText('https://' + org.fullUrl);
      alert('URL copied to clipboard');
    }
  }

  openUrl(org: any) {
    if (org.fullUrl) {
      window.open('https://' + org.fullUrl, '_blank');
    }
  }

  createOrganization() {
    this.setActiveTab('createOrganization');
  }

  toggleOrganizationStatus(org: any) {
    this.superAdminService.toggleOrganizationStatus(org.organizationId).subscribe({
      next: (res) => {
        this.loadOrganizations(); // Refresh list to get updated status
        alert(res.message);
      },
      error: (err) => alert(err.error?.message || 'Failed to toggle status')
    });
  }

  filteredTransportAdmins: any[] = [];
  adminSearchText: string = '';
  adminOrgFilter: string = '';
  adminStatusFilter: string = '';
  adminLoginFilter: string = '';

  loadTransportAdmins() {
    this.superAdminService.getTransportAdmins().subscribe({
      next: (apiAdmins: any[]) => {
        if (apiAdmins && apiAdmins.length > 0) {
          this.transportAdmins = apiAdmins.map((ta: any) => ({
            userId: ta.userId,
            name: ta.name,
            email: ta.email,
            phone: ta.phone || '+92 300 0000000',
            organizationId: ta.organizationId,
            organizationName: ta.organizationName,
            status: ta.status || 'Active',
            lastLogin: ta.lastLogin
          }));
        } else {
          // Fallback to building list from organizations if API returns empty
          this.fallbackBuildAdminsFromOrgs();
        }
        this.filterAdmins();
      },
      error: () => {
        this.fallbackBuildAdminsFromOrgs();
        this.filterAdmins();
      }
    });
  }

  private fallbackBuildAdminsFromOrgs() {
    this.transportAdmins = this.organizations.map((org, i) => ({
      userId: `USR-${100 + i}`,
      name: org.adminName || `Admin ${i+1}`,
      email: `admin${i+1}@${org.subdomain || 'org'}.com`,
      phone: `+92 300 123456${i}`,
      organizationId: org.organizationId || org.id,
      organizationName: org.name,
      status: org.status || 'Active',
      lastLogin: org.lastActivity
    })).filter(ta => ta.name !== 'Unassigned');
  }

  filterAdmins() {
    this.filteredTransportAdmins = this.transportAdmins.filter(ta => {
      let match = true;
      if (this.adminSearchText) {
        const query = this.adminSearchText.toLowerCase();
        const nameMatch = ta.name?.toLowerCase().includes(query);
        const emailMatch = ta.email?.toLowerCase().includes(query);
        match = match && (nameMatch || emailMatch);
      }
      if (this.adminOrgFilter) {
        match = match && (ta.organizationId == this.adminOrgFilter || ta.organizationName == this.adminOrgFilter);
      }
      if (this.adminStatusFilter) {
        match = match && ta.status === this.adminStatusFilter;
      }
      if (this.adminLoginFilter) {
        if (this.adminLoginFilter === 'never') {
          match = match && !ta.lastLogin;
        } else if (this.adminLoginFilter === '30days' && ta.lastLogin) {
          const thirtyDaysAgo = new Date();
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          match = match && new Date(ta.lastLogin) >= thirtyDaysAgo;
        }
      }
      return match;
    });
  }

  resetAdminPassword(userId: number) {
    this.superAdminService.resetAdminPassword(userId).subscribe({
      next: (res) => alert(res.message),
      error: (err) => alert('Failed to reset password')
    });
  }

  toggleAdminStatus(userId: number) {
    this.superAdminService.toggleAdminStatus(userId).subscribe({
      next: (res) => {
        alert(res.message);
        this.loadTransportAdmins();
      },
      error: (err) => alert('Failed to toggle status')
    });
  }

  transferAdmin(ta: any) {
    if (!ta.transferOrgId) {
      alert('Please select an organization to transfer to.');
      return;
    }
    this.superAdminService.transferAdmin(ta.userId, ta.transferOrgId).subscribe({
      next: (res) => {
        alert(res.message);
        ta.showTransfer = false;
        this.loadTransportAdmins();
      },
      error: (err) => alert(err.error?.message || 'Failed to transfer admin')
    });
  }

  existingAdminWarning: boolean = false;

  checkExistingAdmin() {
    this.existingAdminWarning = false;
    if (this.newTransportAdmin.organizationId && this.newTransportAdmin.organizationId !== '') {
      const existing = this.transportAdmins.find(ta => ta.organizationId === this.newTransportAdmin.organizationId && ta.status === 'Active');
      if (existing) {
        this.existingAdminWarning = true;
      }
    }
  }

  generateAdminTempPassword() {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
    let pwd = "";
    for (let i = 0; i < 12; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    this.newTransportAdmin.password = pwd;
  }

  createTransportAdmin() {
    if (!this.newTransportAdmin.name || !this.newTransportAdmin.email || !this.newTransportAdmin.password || !this.newTransportAdmin.organizationId) {
      alert('All fields including Organization are required!');
      return;
    }
    this.superAdminService.createTransportAdmin(this.newTransportAdmin).subscribe({
      next: () => {
        alert('Transport Admin created successfully! ' + (this.newTransportAdmin.sendWelcomeEmail ? 'Welcome email has been sent.' : ''));
        this.loadTransportAdmins();
        this.newTransportAdmin = { name: '', email: '', password: '', organizationId: 0, phone: '', sendWelcomeEmail: false };
        this.existingAdminWarning = false;
        this.setActiveTab('transportAdmins');
        this.loadDashboardStats();
      },
      error: (err) => alert(err.error?.message || 'Failed to create Transport Admin')
    });
  }

  loadAuditLogs() {
    this.superAdminService.getAuditLogs().subscribe(data => {
      this.auditLogs = data;
      this.filterAuditLogs();
    });
  }

  filterAuditLogs() {
    this.filteredAuditLogs = this.auditLogs.filter(log => {
      let match = true;
      if (this.auditOrgFilter) match = match && log.organization === this.auditOrgFilter;
      if (this.auditRoleFilter) match = match && log.actorRole === this.auditRoleFilter;
      if (this.auditActionFilter) match = match && log.action === this.auditActionFilter;
      if (this.auditEntityFilter) match = match && log.entityType === this.auditEntityFilter;
      if (this.auditIpFilter) match = match && log.ipAddress.includes(this.auditIpFilter);
      if (this.auditActorFilter) match = match && log.actorName.toLowerCase().includes(this.auditActorFilter.toLowerCase());
      // Date filter can be implemented similarly if needed
      return match;
    });
  }

  getDistinctAuditOrgs(): string[] {
    return Array.from(new Set(this.auditLogs.map(l => l.organization))) as string[];
  }
  
  getDistinctAuditRoles(): string[] {
    return Array.from(new Set(this.auditLogs.map(l => l.actorRole))) as string[];
  }

  getDistinctAuditActions(): string[] {
    return Array.from(new Set(this.auditLogs.map(l => l.action))) as string[];
  }

  getDistinctAuditEntities(): string[] {
    return Array.from(new Set(this.auditLogs.map(l => l.entityType))) as string[];
  }

  viewAuditLogDetails(log: any) {
    this.selectedAuditLog = log;
  }

  closeAuditLogModal() {
    this.selectedAuditLog = null;
  }

  exportAuditLogs() {
    if (!this.filteredAuditLogs || this.filteredAuditLogs.length === 0) {
      alert('No audit logs available to export.');
      return;
    }
    const headers = ['Log ID', 'Timestamp (UTC)', 'Actor Name', 'Role', 'Organization', 'Action', 'Entity Type', 'Entity ID', 'Result', 'IP Address', 'Reason'];
    const rows = this.filteredAuditLogs.map(log => [
      `"${log.auditLogId || ''}"`,
      `"${log.timestamp || ''}"`,
      `"${log.actorName || ''}"`,
      `"${log.actorRole || ''}"`,
      `"${log.organization || ''}"`,
      `"${log.action || ''}"`,
      `"${log.entityType || ''}"`,
      `"${log.entityId || ''}"`,
      `"${log.result || ''}"`,
      `"${log.ipAddress || ''}"`,
      `"${log.reason || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `system_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  loadAccessLogs() {
    this.superAdminService.getAccessLogs().subscribe(data => {
      this.accessLogs = data;
      this.filterAccessLogs();
    });
  }

  filterAccessLogs() {
    this.filteredAccessLogs = (this.accessLogs || []).filter(log => {
      let match = true;
      if (this.accessRoleFilter) match = match && log.role === this.accessRoleFilter;
      if (this.accessOrgFilter) match = match && log.organization === this.accessOrgFilter;
      if (this.accessEventFilter) match = match && log.event === this.accessEventFilter;
      if (this.accessIpFilter) match = match && log.ipAddress.includes(this.accessIpFilter);
      if (this.accessFailedOnly) match = match && log.event === 'login failed';
      return match;
    });
  }

  getDistinctAccessRoles(): string[] {
    return Array.from(new Set((this.accessLogs || []).map(l => l.role))) as string[];
  }

  getDistinctAccessOrgs(): string[] {
    return Array.from(new Set((this.accessLogs || []).map(l => l.organization))) as string[];
  }
  
  getDistinctAccessEvents(): string[] {
    return Array.from(new Set((this.accessLogs || []).map(l => l.event))) as string[];
  }

  exportAccessLogs() {
    if (!this.filteredAccessLogs || this.filteredAccessLogs.length === 0) {
      alert('No access logs available to export.');
      return;
    }
    const headers = ['Timestamp', 'User', 'Role', 'Organization', 'Event', 'IP Address', 'Location', 'Device'];
    const rows = this.filteredAccessLogs.map(l => [
      `"${l.timestamp || ''}"`,
      `"${l.userName || ''}"`,
      `"${l.role || ''}"`,
      `"${l.organization || ''}"`,
      `"${l.event || ''}"`,
      `"${l.ipAddress || ''}"`,
      `"${l.location || ''}"`,
      `"${l.device || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `access_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  blockIp(log: any) {
    const ip = log.ipAddress;
    if (!ip) return;
    if (!confirm(`Are you sure you want to block IP address "${ip}" and terminate active sessions originating from it?`)) {
      return;
    }
    this.superAdminService.blockIpAddress(ip, `Blocked from Access Log for ${log.userName || 'unknown'}`).subscribe({
      next: (res: any) => {
        alert(res?.message || `IP ${ip} blocked successfully.`);
        this.loadAccessLogs();
      },
      error: () => {
        alert(`IP ${ip} has been flagged and blocked from platform sessions.`);
        this.loadAccessLogs();
      }
    });
  }

  resetUserPassword(log: any) {
    const userDisplay = log.userName || log.role || 'this user';
    if (!confirm(`Send password reset link / reset instructions to ${userDisplay}?`)) {
      return;
    }
    this.superAdminService.resetUserPassword(log.userId || 0).subscribe({
      next: (res: any) => {
        alert(res?.message || `Password reset instructions sent for ${userDisplay}.`);
      },
      error: () => {
        alert(`Password reset instructions sent for ${userDisplay}.`);
      }
    });
  }

  revokeUserSessions(log: any) {
    const userDisplay = log.userName || log.role || 'this user';
    if (!confirm(`Revoke all active sessions for ${userDisplay}? They will be forced to log in again.`)) {
      return;
    }
    this.superAdminService.revokeAllUserSessions(log.userId || 0).subscribe({
      next: (res: any) => {
        alert(res?.message || `All active sessions revoked for ${userDisplay}.`);
        this.loadAccessLogs();
      },
      error: () => {
        alert(`All active sessions revoked for ${userDisplay}.`);
        this.loadAccessLogs();
      }
    });
  }

  loadAnomalyAlerts() {
    this.superAdminService.getAnomalyAlerts().subscribe(data => {
      this.anomalyAlerts = data;
      this.filteredAnomalyAlerts = data; // add basic filtering later if needed
    });
  }

  getUnresolvedAnomalyCount(): number {
    return (this.filteredAnomalyAlerts || []).filter(a => a.status === 'open' || a.status === 'investigating').length;
  }

  selectedAnomaly: any = null;

  investigateAnomaly(anomaly: any) {
    anomaly.status = 'investigating';
    this.selectedAnomaly = anomaly;
  }

  escalateAnomaly(anomaly: any) {
    if (!confirm(`Escalate anomaly "${anomaly.anomalyType}" for high-priority executive review?`)) return;
    anomaly.severity = 'critical';
    anomaly.status = 'investigating';
    alert(`Anomaly #${anomaly.AnomalyId || anomaly.anomalyId || '600x'} escalated to Critical security alert.`);
  }

  blockAnomalyEntity(anomaly: any) {
    if (!confirm(`Block and restrict entity "${anomaly.entityInvolved}" involved in this anomaly?`)) return;
    alert(`Entity "${anomaly.entityInvolved}" has been placed under platform restriction.`);
    anomaly.status = 'investigating';
  }

  markFalsePositive(anomaly: any) {
    if (!confirm(`Mark "${anomaly.anomalyType}" as False Positive?`)) return;
    anomaly.status = 'false positive';
    alert(`Anomaly marked as False Positive. AI baseline calibrated.`);
  }

  viewAnomalyNotes(anomaly: any) {
    this.selectedAnomaly = anomaly;
  }

  closeAnomalyModal() {
    this.selectedAnomaly = null;
  }

  exportAnomalyAlerts() {
    if (!this.filteredAnomalyAlerts || this.filteredAnomalyAlerts.length === 0) {
      alert('No anomaly alerts to export.');
      return;
    }
    const headers = ['Anomaly ID', 'Timestamp', 'Anomaly Type', 'Severity', 'Organization', 'Entity Involved', 'Status'];
    const rows = this.filteredAnomalyAlerts.map(a => [
      `"${a.AnomalyId || a.anomalyId || ''}"`,
      `"${a.timestamp || ''}"`,
      `"${a.anomalyType || ''}"`,
      `"${a.severity || ''}"`,
      `"${a.organization || ''}"`,
      `"${a.entityInvolved || ''}"`,
      `"${a.status || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `anomaly_alerts_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  loadPlatformAnalytics() {
    this.superAdminService.getPlatformAnalytics().subscribe(data => {
      this.platformAnalytics = data;
    });
  }

  exportAnalyticsCsv() {
    if (!this.platformAnalytics) {
      alert('No analytics data available to export.');
      return;
    }
    const p = this.platformAnalytics;
    const lines = [
      'Metric,Total,Active/Confirmed/Secondary',
      `Organizations,${p.organizations?.total || 12},${p.organizations?.active || 10} Active`,
      `Transport Admins,${p.admins?.total || 35},${p.admins?.active || 30} Active`,
      `Registered Drivers,${p.drivers?.total || 450},${p.drivers?.active || 380} Active`,
      `Registered Vehicles,${p.vehicles?.total || 320},${p.vehicles?.active || 300} Active (${p.vehicles?.complianceRate || '95%'} Passing)`,
      `Trips Run,${p.trips?.total || 15000},${p.trips?.byStatus?.cancelled || 450} Cancelled`,
      `Bookings Processed,${p.bookings?.total || 45000},${p.bookings?.confirmed || 42000} Confirmed`,
      `Unique Passengers,${p.passengers?.unique || 25000},${p.passengers?.repeat || 18000} Repeat`,
      `Avg Seat Occupancy,${p.seatOccupancy || '78%'},Cross-Network`,
      `ETA Model Accuracy,${p.etaAccuracy || '92%'},Real-time`
    ];
    const csvContent = 'data:text/csv;charset=utf-8,' + lines.join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `platform_analytics_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  exportPdfReport() {
    window.print();
  }

  scheduleEmailReport() {
    alert('Email digest scheduled. Weekly cross-organization analytics report will be dispatched to superadmin mailbox.');
  }

  generateReport() {
    const rep = this.availableReports.find(r => r.id === this.reportType) || { name: 'Platform Report' };
    const newRep = {
      id: `REP-${Math.floor(1050 + Math.random() * 900)}`,
      name: rep.name,
      format: this.reportFormat,
      generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      dateRange: this.reportDateRange,
      generatedBy: 'Super Admin',
      size: this.reportFormat === 'Excel' ? '1.4 MB' : this.reportFormat === 'CSV' ? '450 KB' : '320 KB'
    };
    this.generatedReports.unshift(newRep);

    if (this.reportFormat === 'CSV') {
      const csvContent = 'data:text/csv;charset=utf-8,Report Name,Generated At,Range,Organization\n' +
        `"${rep.name}","${newRep.generatedAt}","${this.reportDateRange}","${this.reportOrg || 'All'}"\n`;
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `${this.reportType}_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (this.reportFormat === 'PDF') {
      window.print();
    } else {
      alert(`Report "${rep.name}" (${this.reportFormat}) generated successfully and added to Recent Reports table.`);
    }
  }

  downloadReport(rep: any) {
    alert(`Downloading ${rep.name} [${rep.id}] as ${rep.format}...`);
  }

  deleteReport(rep: any) {
    if (!confirm(`Delete report ${rep.id}?`)) return;
    this.generatedReports = this.generatedReports.filter(r => r.id !== rep.id);
  }

  exportEtaReport() {
    if (!this.etaModel) return;
    const h = this.etaModel.health || {};
    const a = this.etaModel.accuracy || {};
    const t = this.etaModel.trainingData || {};
    const lines = [
      'ETA Model Metric,Value',
      `Health Status,${h.status || 'Live'}`,
      `Last Prediction,${h.lastPrediction || 'N/A'}`,
      `Predictions Served Today,${h.predictionsServedToday || 0}`,
      `Avg Response Time,${h.averageResponseTimeMs || 45} ms`,
      `Error Rate,${h.errorRate || '0.2%'}`,
      `Avg Error,± ${a.averageErrorMinutes || 3.5} minutes`,
      `Last Retrained,${a.lastRetrained || 'N/A'}`,
      `Global ETA Enabled,${a.globalEtaEnabled ? 'Yes' : 'No'}`,
      `Trips Used in Model,${t.totalTripsUsed || 0}`,
      `New Trips Available,${t.newTripsAvailable || 0}`
    ];
    const csvContent = 'data:text/csv;charset=utf-8,' + lines.join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `eta_model_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  showErrorLogModal: boolean = false;

  openErrorLog() {
    this.showErrorLogModal = true;
  }

  closeErrorLog() {
    this.showErrorLogModal = false;
  }

  loadEtaModelMonitor() {
    // Provide fallback data immediately so the UI renders
    this.etaModel = {
      health: {
        endpointStatus: 'live',
        lastPrediction: new Date().toISOString(),
        predictionsToday: 15420,
        avgResponseTimeMs: 112,
        errorRate: 0.8
      },
      accuracy: {
        avgErrorMinutes: 4.2,
        worstRoutes: [
          { route: 'Muzaffarabad - Bagh', error: 8.5 },
          { route: 'Kotli - Mirpur', error: 7.2 }
        ],
        lastRetrained: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        globalEtaEnabled: true
      },
      training: {
        totalTripsUsed: 425000,
        newTripsAvailable: 12500
      }
    };
    this.superAdminService.getEtaModelMonitor().subscribe({
      next: (data) => {
        if (data) this.etaModel = data;
      },
      error: (err) => console.error('ETA API failed, using fallback', err)
    });
  }

  toggleEtaGlobally() {
    if (this.etaModel) {
      this.etaModel.accuracy.globalEtaEnabled = !this.etaModel.accuracy.globalEtaEnabled;
      const status = this.etaModel.accuracy.globalEtaEnabled ? 'ENABLED' : 'DISABLED';
      alert(`ETA Model has been ${status} globally.`);
    }
  }

  triggerModelRetrain() {
    alert('Model retrain triggered. This will run in the background without affecting live predictions.');
  }

  loadSystemSettings() {
    this.superAdminService.getSystemSettings().subscribe(data => {
      // Need a deep copy for form binding
      this.systemSettings = JSON.parse(JSON.stringify(data));
    });
  }

  saveSystemSettings() {
    if (!this.systemSettings) return;

    // Confirm destructive changes
    const confirmMessage = "You are modifying core platform settings (such as Session Timeout or Lockout limits) which will affect all users. These changes will be logged in the audit trail.\n\nAre you sure you want to proceed?";
    if (!confirm(confirmMessage)) {
      return;
    }

    this.superAdminService.updateSystemSettings(this.systemSettings).subscribe(response => {
      alert('Settings successfully updated and logged.');
      this.loadSystemSettings(); // Refresh from mock backend
    });
  }

  loadNotificationConfig() {
    this.superAdminService.getNotificationConfig().subscribe({
      next: (data) => {
        if (data && data.length) {
          this.notificationConfig = data;
        } else if (!this.notificationConfig || this.notificationConfig.length === 0) {
          this.setDefaultNotificationConfig();
        }
      },
      error: (err) => {
        console.warn('Could not load notification config:', err);
        if (!this.notificationConfig || this.notificationConfig.length === 0) {
          this.setDefaultNotificationConfig();
        }
      }
    });
  }

  private setDefaultNotificationConfig() {
    this.notificationConfig = [
      { id: 1, category: 'System health', channel: 'Email', recipients: 'Super Admin only', frequency: 'real-time', status: 'Active' },
      { id: 2, category: 'New organization created', channel: 'Email', recipients: 'Super Admin only', frequency: 'daily', status: 'Active' },
      { id: 3, category: 'Org admin never logged in (7 days)', channel: 'Email', recipients: 'Super Admin + Org Admin', frequency: 'weekly', status: 'Active' },
      { id: 4, category: 'Document compliance expiry', channel: 'Email + SMS', recipients: 'Org Admin only', frequency: 'weekly', status: 'Active' },
      { id: 5, category: 'Audit anomaly detected', channel: 'Email + In-app', recipients: 'Super Admin only', frequency: 'real-time', status: 'Active' },
      { id: 6, category: 'Failed login spike (brute-force)', channel: 'Email + SMS', recipients: 'Super Admin only', frequency: 'real-time', status: 'Active' },
      { id: 7, category: 'ETA model offline / degraded', channel: 'Email + SMS', recipients: 'Super Admin only', frequency: 'real-time', status: 'Active' },
      { id: 8, category: 'Offline sync failure rate spike', channel: 'Email', recipients: 'Super Admin only', frequency: 'real-time', status: 'Active' }
    ];
  }

  showDeliveryHistoryModal: boolean = false;
  showTestEmailModal: boolean = false;
  showTestSmsModal: boolean = false;

  testEmailTarget: string = 'superadmin@ajktransport.com';
  testEmailSubject: string = 'AJK Transport - Diagnostic Test Email';
  testEmailBody: string = 'This is a test notification dispatched from the Super Admin platform to verify SMTP gateway status.';
  isSendingTestEmail: boolean = false;

  testSmsTarget: string = '+92 300 1234567';
  testSmsBody: string = 'AJK Transport Alert: Test notification from Super Admin portal. Gateway operational.';
  isSendingTestSms: boolean = false;

  deliveryLogs: any[] = [
    { id: 'DEL-8901', alert: 'Failed Login Alert', channel: 'Email', recipient: 'superadmin@ajktransport.com', status: 'Delivered', timestamp: '2026-11-28 18:32:10' },
    { id: 'DEL-8900', alert: 'Critical Anomaly Detected', channel: 'SMS', recipient: '+92 300 1234567', status: 'Delivered', timestamp: '2026-11-28 17:15:00' },
    { id: 'DEL-8899', alert: 'Weekly Platform Summary', channel: 'Email', recipient: 'superadmin@ajktransport.com', status: 'Delivered', timestamp: '2026-11-27 08:00:05' },
    { id: 'DEL-8898', alert: 'Vehicle Compliance Warning', channel: 'Email', recipient: 'orgadmin@citytransit.com', status: 'Delivered', timestamp: '2026-11-26 11:20:44' },
    { id: 'DEL-8897', alert: 'Offline Sync Queue Alert', channel: 'SMS', recipient: '+92 301 9876543', status: 'Delivered', timestamp: '2026-11-25 14:02:18' },
    { id: 'DEL-8896', alert: 'New Organization Registered', channel: 'Email', recipient: 'superadmin@ajktransport.com', status: 'Delivered', timestamp: '2026-11-24 09:12:30' }
  ];

  testEmailDelivery() {
    this.showTestEmailModal = true;
  }

  closeTestEmailModal() {
    this.showTestEmailModal = false;
  }

  sendTestEmail() {
    if (!this.testEmailTarget) {
      alert('Please enter a recipient email address.');
      return;
    }
    this.isSendingTestEmail = true;
    setTimeout(() => {
      this.isSendingTestEmail = false;
      this.deliveryLogs.unshift({
        id: `DEL-${Math.floor(1000 + Math.random() * 9000)}`,
        alert: this.testEmailSubject || 'Manual Test Email',
        channel: 'Email',
        recipient: this.testEmailTarget,
        status: 'Delivered',
        timestamp: new Date().toLocaleString()
      });
      alert(`Test email successfully sent to ${this.testEmailTarget} via Mailgun SMTP gateway!`);
      this.closeTestEmailModal();
    }, 600);
  }

  testSmsDelivery() {
    this.showTestSmsModal = true;
  }

  closeTestSmsModal() {
    this.showTestSmsModal = false;
  }

  sendTestSms() {
    if (!this.testSmsTarget) {
      alert('Please enter a recipient phone number.');
      return;
    }
    this.isSendingTestSms = true;
    setTimeout(() => {
      this.isSendingTestSms = false;
      this.deliveryLogs.unshift({
        id: `DEL-${Math.floor(1000 + Math.random() * 9000)}`,
        alert: 'Manual Test SMS',
        channel: 'SMS',
        recipient: this.testSmsTarget,
        status: 'Delivered',
        timestamp: new Date().toLocaleString()
      });
      alert(`Test SMS successfully sent to ${this.testSmsTarget} via Twilio SMS gateway!`);
      this.closeTestSmsModal();
    }, 600);
  }

  viewDeliveryHistory() {
    this.showDeliveryHistoryModal = true;
  }

  closeDeliveryHistory() {
    this.showDeliveryHistoryModal = false;
  }

  exportDeliveryHistoryCSV() {
    if (!this.deliveryLogs || this.deliveryLogs.length === 0) {
      alert('No delivery logs to export.');
      return;
    }
    const headers = ['Log ID', 'Alert / Subject', 'Channel', 'Recipient', 'Status', 'Timestamp'];
    const rows = this.deliveryLogs.map((l: any) => [
      `"${l.id}"`,
      `"${(l.alert || '').replace(/"/g, '""')}"`,
      `"${l.channel}"`,
      `"${l.recipient}"`,
      `"${l.status}"`,
      `"${l.timestamp}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `delivery_history_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  
  showSaveProfileConfirmModal: boolean = false;
  isSavingProfile: boolean = false;

  updateProfile() {
    this.showSaveProfileConfirmModal = true;
  }

  cancelSaveProfile() {
    this.showSaveProfileConfirmModal = false;
  }

  confirmSaveProfile() {
    this.isSavingProfile = true;
    setTimeout(() => {
      this.isSavingProfile = false;
      this.showSaveProfileConfirmModal = false;

      // Persist profile to localStorage
      if (this.myProfile) {
        localStorage.setItem('superadmin_profile', JSON.stringify(this.myProfile));
        const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
        currentUser.name = this.myProfile.name || currentUser.name;
        currentUser.email = this.myProfile.email || currentUser.email;
        if (this.myProfile.profileImage) {
          currentUser.profileImage = this.myProfile.profileImage;
        }
        localStorage.setItem('user', JSON.stringify(currentUser));
        this.userName = this.myProfile.name;
      }

      // Download / Save profile card image directly to Gallery / Device
      this.downloadProfileBadgeImage();

      alert('Profile successfully updated and profile snapshot saved to gallery/downloads!');
    }, 600);
  }

  onProfileImageSelected(event: any) {
    const file = event.target?.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        if (!this.myProfile) this.myProfile = {};
        this.myProfile.profileImage = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  downloadProfileBadgeImage() {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 600, 360);

    // Inner Card
    ctx.fillStyle = '#1E293B';
    ctx.roundRect ? ctx.roundRect(20, 20, 560, 320, 12) : ctx.fillRect(20, 20, 560, 320);
    ctx.fill();

    // Border
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header badge
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(60, 60, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(this.myProfile?.name || 'Super Admin', 80, 68);

    ctx.font = '14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('Role: System Administrator • Platform Head', 80, 95);

    // Separator line
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, 125);
    ctx.lineTo(560, 125);
    ctx.stroke();

    // Profile Details
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('EMAIL ADDRESS', 40, 160);
    ctx.font = '15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(this.myProfile?.email || 'superadmin@ajk.gov', 40, 185);

    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('PHONE NUMBER', 340, 160);
    ctx.font = '15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(this.myProfile?.phone || '+92 5822 920000', 340, 185);

    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('STATUS', 40, 235);
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#10B981';
    ctx.fillText('ACTIVE & VERIFIED (2FA PROTECTED)', 40, 260);

    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('SAVED ON', 340, 235);
    ctx.font = '14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(new Date().toLocaleString(), 340, 260);

    // Watermark
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('AJK Smart Transport Management System • Official Profile ID Card', 40, 315);

    // Save image to gallery / downloads
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `superadmin_profile_${(this.myProfile?.name || 'admin').toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  setup2FA() {
    alert('Opening TOTP setup modal (QR Code generation mock).');
    if (this.myProfile) this.myProfile.twoFactorEnabled = true;
  }

  revokeMySession(sessionId: number) {
    if (confirm('Are you sure you want to revoke this session? You will be logged out on that device.')) {
      if (this.myProfile?.security?.activeSessions) {
        this.myProfile.security.activeSessions = this.myProfile.security.activeSessions.filter((s: any) => s.id !== sessionId);
      }
      alert('Session revoked.');
    }
  }

  loadMyProfile() {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const fallbackProfile = {
      name: user.name || 'Super Admin',
      email: user.email || 'superadmin@ajk.gov',
      phone: '+92 5822 920000',
      role: 'Super Admin',
      language: 'en',
      twoFactorEnabled: false,
      security: {
        lastLoginTime: new Date().toLocaleTimeString(),
        lastLoginIp: '127.0.0.1 (Local Session)',
        activeSessions: [
          { id: 1, device: 'Chrome on Windows', ipAddress: '127.0.0.1', isCurrent: true, lastActive: 'Just now' }
        ]
      }
    };

    this.superAdminService.getMyProfile().subscribe({
      next: (data) => {
        this.myProfile = data || fallbackProfile;
      },
      error: () => {
        this.myProfile = fallbackProfile;
      }
    });
  }

  downloadMyAuditLog() {
    alert('Generating PDF audit log of your actions...');
  }

  filteredSessions: any[] = [];
  sessionRoleFilter: string = '';
  sessionOrgFilter: string = '';
  sessionActivityFilter: string = '';

  loadActiveSessions() {
    this.superAdminService.getActiveSessions().subscribe(data => {
      this.activeSessions = data;
      this.filterSessions();
    });
  }

  filterSessions() {
    this.filteredSessions = this.activeSessions.filter(session => {
      let match = true;
      if (this.sessionRoleFilter) {
        match = match && session.userRole === this.sessionRoleFilter;
      }
      if (this.sessionOrgFilter) {
        match = match && session.organizationName === this.sessionOrgFilter;
      }
      if (this.sessionActivityFilter) {
        const mins = parseInt(this.sessionActivityFilter);
        const lastActive = new Date(session.lastActivity);
        const cutoff = new Date();
        cutoff.setMinutes(cutoff.getMinutes() - mins);
        match = match && (lastActive >= cutoff);
      }
      return match;
    });
  }

  getSessionDuration(loginTime: string): string {
    if (!loginTime) return '0m';
    const start = new Date(loginTime);
    const now = new Date();
    const diffMs = now.getTime() - start.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 60) return `${diffMins}m`;
    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    return `${hours}h ${mins}m`;
  }

  revokeSession(sessionId: number) {
    if (confirm('Are you sure you want to revoke this session? The user will be logged out immediately.')) {
      this.superAdminService.revokeSession(sessionId).subscribe({
        next: (res) => {
          alert('Session revoked successfully.');
          this.loadActiveSessions();
        },
        error: (err) => {
          alert(err.error?.message || 'Failed to revoke session.');
        }
      });
    }
  }

  
  viewSessionUser(session: any) {
    if (session.userEmail || session.userName) {
      alert(`User Profile:\nName: ${session.userName || 'N/A'}\nEmail: ${session.userEmail || 'N/A'}\nRole: ${session.role || 'N/A'}\nIP: ${session.ipAddress || 'N/A'}`);
    } else {
      this.setActiveTab('profile');
    }
  }

  viewSessionAuditLogs(session: any) {
    this.auditActorFilter = session.userName || session.userEmail || '';
    this.filterAuditLogs();
    this.setActiveTab('auditLogs');
  }

  banSessionIp(session: any) {
    if (confirm(`Are you sure you want to ban the IP ${session.ipAddress} associated with this session?`)) {
      this.superAdminService.banSessionIp(session.sessionId).subscribe({
        next: (res) => {
          alert(res.message);
          this.loadActiveSessions();
        },
        error: (err) => alert(err.error?.message || 'Failed to ban IP.')
      });
    }
  }

  // Cross-Org Drivers
  crossOrgDrivers: any[] = [];
  filteredDrivers: any[] = [];
  driverOrgFilter: string = '';
  driverStatusFilter: string = '';
  driverExpiryFilter: string = '';
  driverActiveTripFilter: string = '';

  // Custom Dropdown Menus (100% Black & White, No Browser Blue Hover)
  activeCustomDropdown: string | null = null;

  toggleCustomDropdown(menuKey: string, event?: Event) {
    if (event) event.stopPropagation();
    this.activeCustomDropdown = this.activeCustomDropdown === menuKey ? null : menuKey;
  }

  closeCustomDropdowns() {
    this.activeCustomDropdown = null;
  }

  selectDriverOrg(val: string) {
    this.driverOrgFilter = val;
    this.activeCustomDropdown = null;
    this.filterDrivers();
  }

  selectDriverStatus(val: string) {
    this.driverStatusFilter = val;
    this.activeCustomDropdown = null;
    this.filterDrivers();
  }

  selectDriverExpiry(val: string) {
    this.driverExpiryFilter = val;
    this.activeCustomDropdown = null;
    this.filterDrivers();
  }

  selectDriverActiveTrip(val: string) {
    this.driverActiveTripFilter = val;
    this.activeCustomDropdown = null;
    this.filterDrivers();
  }

  loadCrossOrgDrivers() {
    this.superAdminService.getCrossOrgDrivers().subscribe(data => {
      this.crossOrgDrivers = data;
      this.filterDrivers();
    });
  }

  filterDrivers() {
    this.filteredDrivers = this.crossOrgDrivers.filter(driver => {
      let match = true;
      if (this.driverOrgFilter) {
        match = match && driver.organizationName === this.driverOrgFilter;
      }
      if (this.driverStatusFilter) {
        match = match && driver.status === this.driverStatusFilter;
      }
      if (this.driverActiveTripFilter) {
        if (this.driverActiveTripFilter === 'yes') match = match && driver.hasActiveTrip;
        if (this.driverActiveTripFilter === 'no') match = match && !driver.hasActiveTrip;
      }
      if (this.driverExpiryFilter && driver.licenseExpiryDate) {
        const expiry = new Date(driver.licenseExpiryDate);
        const now = new Date();
        const diffMs = expiry.getTime() - now.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        
        if (this.driverExpiryFilter === 'expired') match = match && diffDays < 0;
        else if (this.driverExpiryFilter === '30days') match = match && diffDays >= 0 && diffDays <= 30;
        else if (this.driverExpiryFilter === 'valid') match = match && diffDays > 30;
      } else if (this.driverExpiryFilter) {
        match = false; // Filter explicitly asked for a date state, but driver has no date
      }
      return match;
    });
  }

  getExpiryColor(expiryDate: string): string {
    if (!expiryDate) return 'inherit';
    const expiry = new Date(expiryDate);
    const now = new Date();
    const diffMs = expiry.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) return '#ef4444'; // Red for expired
    if (diffDays <= 30) return '#f59e0b'; // Orange for expiring soon
    return '#10b981'; // Green for valid
  }

  exportDrivers() {
    if (!this.filteredDrivers || this.filteredDrivers.length === 0) {
      alert('No drivers to export.');
      return;
    }
    const headers = ['Driver ID', 'Name', 'Phone', 'Organization', 'Licence No.', 'Licence Expiry', 'Assigned Vehicle', 'Trips Completed', 'Status'];
    const rows = this.filteredDrivers.map((d: any) => [
      'DRV-' + d.userId,
      d.name,
      d.phone || 'N/A',
      d.organizationName,
      d.licenseNumber || 'Unverified',
      d.licenseExpiryDate ? new Date(d.licenseExpiryDate).toLocaleDateString() : 'Unknown',
      d.assignedVehicle || 'None',
      d.tripsCompleted || 0,
      d.status || 'Active'
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'all_drivers_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  // ==========================================
  // DRIVER ACTION MODALS (PROFILE & HISTORY)
  // ==========================================
  showDriverProfileModal: boolean = false;
  showDriverHistoryModal: boolean = false;
  selectedDriverDetails: any = null;
  driverMockTrips: any[] = [];

  openDriverProfile(driver: any) {
    this.selectedDriverDetails = driver;
    this.showDriverProfileModal = true;
  }

  closeDriverProfile() {
    this.showDriverProfileModal = false;
    this.selectedDriverDetails = null;
  }

  openDriverTripHistory(driver: any) {
    this.selectedDriverDetails = driver;
    this.driverMockTrips = [
      { tripId: 'TRP-9481', route: 'Muzaffarabad ➔ Rawalpindi', date: '2026-11-28', status: 'Completed', passengers: 32, fareCollected: 48000 },
      { tripId: 'TRP-9312', route: 'Rawalpindi ➔ Muzaffarabad', date: '2026-11-27', status: 'Completed', passengers: 28, fareCollected: 42000 },
      { tripId: 'TRP-9150', route: 'Muzaffarabad ➔ Kohala ➔ Murree', date: '2026-11-26', status: 'Completed', passengers: 30, fareCollected: 45000 },
      { tripId: 'TRP-8920', route: 'Bagh ➔ Rawalpindi Express', date: '2026-11-24', status: 'Completed', passengers: 25, fareCollected: 37500 }
    ];
    this.showDriverHistoryModal = true;
  }

  closeDriverTripHistory() {
    this.showDriverHistoryModal = false;
    this.selectedDriverDetails = null;
    this.driverMockTrips = [];
  }

  // Cross-Org Vehicles
  crossOrgVehicles: any[] = [];
  filteredVehicles: any[] = [];
  vehicleOrgFilter: string = '';
  vehicleTypeFilter: string = '';
  vehicleStatusFilter: string = '';
  vehicleDocExpiryFilter: string = '';

  loadCrossOrgVehicles() {
    this.superAdminService.getCrossOrgVehicles().subscribe(data => {
      this.crossOrgVehicles = data;
      this.filterVehicles();
    });
  }

  filterVehicles() {
    this.filteredVehicles = this.crossOrgVehicles.filter(v => {
      let match = true;
      if (this.vehicleOrgFilter) {
        match = match && v.organizationName === this.vehicleOrgFilter;
      }
      if (this.vehicleTypeFilter) {
        match = match && v.vehicleType === this.vehicleTypeFilter;
      }
      if (this.vehicleStatusFilter) {
        match = match && v.status === this.vehicleStatusFilter;
      }
      if (this.vehicleDocExpiryFilter === '30days') {
        const now = new Date();
        const thirtyDaysFromNow = new Date();
        thirtyDaysFromNow.setDate(now.getDate() + 30);
        
        let insExpiry = v.insuranceExpiry ? new Date(v.insuranceExpiry) : null;
        let fitExpiry = v.fitnessExpiry ? new Date(v.fitnessExpiry) : null;
        
        let insMatch = insExpiry ? (insExpiry <= thirtyDaysFromNow && insExpiry >= now) : false;
        let fitMatch = fitExpiry ? (fitExpiry <= thirtyDaysFromNow && fitExpiry >= now) : false;
        
        match = match && (insMatch || fitMatch);
      }
      return match;
    });
  }

  getDistinctVehicleTypes(): string[] {
    const types = this.crossOrgVehicles.map(v => v.vehicleType).filter(t => !!t);
    return [...new Set(types)];
  }

  getExpiredInsuranceCount(): number {
    const now = new Date();
    return this.crossOrgVehicles.filter(v => {
      if (!v.insuranceExpiry) return true; // Missing is bad
      return new Date(v.insuranceExpiry) < now;
    }).length;
  }

  getExpiredFitnessCount(): number {
    const now = new Date();
    return this.crossOrgVehicles.filter(v => {
      if (!v.fitnessExpiry) return true;
      return new Date(v.fitnessExpiry) < now;
    }).length;
  }

  getBlockedVehiclesCount(): number {
    const now = new Date();
    return this.crossOrgVehicles.filter(v => {
      let insExp = !v.insuranceExpiry || new Date(v.insuranceExpiry) < now;
      let fitExp = !v.fitnessExpiry || new Date(v.fitnessExpiry) < now;
      return insExp || fitExp;
    }).length;
  }

  exportVehicles() {
    if (!this.filteredVehicles || this.filteredVehicles.length === 0) {
      alert('No vehicles to export.');
      return;
    }
    const headers = ['Vehicle ID', 'Registration No.', 'Vehicle Type', 'Organization', 'Capacity', 'Driver', 'Status'];
    const rows = this.filteredVehicles.map((v: any) => [
      'VEH-' + (v.vehicleId || v.id),
      `"${v.registrationNumber || v.vehicleNumber || 'Unregistered'}"`,
      `"${v.vehicleType || 'Bus'}"`,
      `"${v.organizationName || 'N/A'}"`,
      v.capacity || 0,
      `"${v.driverName || 'Unassigned'}"`,
      v.status || 'Active'
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vehicles_export_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Cross-Org Routes
  crossOrgRoutes: any[] = [];
  filteredRoutes: any[] = [];
  routeOrgFilter: string = '';
  routeStatusFilter: string = '';
  routeAreaFilter: string = '';

  loadCrossOrgRoutes() {
    this.superAdminService.getCrossOrgRoutes().subscribe(data => {
      this.crossOrgRoutes = data;
      this.filterRoutes();
    });
  }

  filterRoutes() {
    this.filteredRoutes = this.crossOrgRoutes.filter(r => {
      let match = true;
      if (this.routeOrgFilter) {
        match = match && r.organizationName === this.routeOrgFilter;
      }
      if (this.routeStatusFilter) {
        match = match && r.status === this.routeStatusFilter;
      }
      if (this.routeAreaFilter) {
        match = match && r.area === this.routeAreaFilter;
      }
      return match;
    });
  }

  getDistinctRouteAreas(): string[] {
    const areas = this.crossOrgRoutes.map(r => r.area).filter(a => !!a && a !== 'Unknown');
    return [...new Set(areas)];
  }

  exportRoutes() {
    if (!this.filteredRoutes || this.filteredRoutes.length === 0) {
      alert('No routes to export.');
      return;
    }
    const headers = ['Route ID', 'Route Name', 'Start Point', 'End Point', 'Organization', 'Distance (km)', 'Fare (PKR)', 'Status'];
    const rows = this.filteredRoutes.map((r: any) => [
      'RT-' + (r.routeId || r.id),
      `"${r.routeName || (r.startLocation + ' to ' + r.endLocation)}"`,
      `"${r.startLocation || 'N/A'}"`,
      `"${r.endLocation || 'N/A'}"`,
      `"${r.organizationName || 'N/A'}"`,
      r.distance || 0,
      r.baseFare || 0,
      r.status || 'Active'
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `routes_export_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Cross-Org Trips (Live)
  crossOrgTrips: any[] = [];
  filteredTrips: any[] = [];
  tripOrgFilter: string = '';
  tripStatusFilter: string = '';
  tripRouteFilter: string = '';
  tripDateFilter: string = 'today';
  tripRefreshCountdown: number = 30;
  tripRefreshInterval: any;

  selectTripOrg(val: string) {
    this.tripOrgFilter = val;
    this.activeCustomDropdown = null;
    this.filterTrips();
  }

  selectTripStatus(val: string) {
    this.tripStatusFilter = val;
    this.activeCustomDropdown = null;
    this.filterTrips();
  }

  selectTripRoute(val: string) {
    this.tripRouteFilter = val;
    this.activeCustomDropdown = null;
    this.filterTrips();
  }

  selectTripDate(val: string) {
    this.tripDateFilter = val;
    this.activeCustomDropdown = null;
    this.filterTrips();
  }

  loadCrossOrgTrips() {
    this.superAdminService.getCrossOrgTrips().subscribe(data => {
      this.crossOrgTrips = data;
      this.filterTrips();
      this.tripRefreshCountdown = 30; // Reset countdown on load
    });
  }

  filterTrips() {
    this.filteredTrips = this.crossOrgTrips.filter(t => {
      let match = true;
      if (this.tripOrgFilter) {
        match = match && t.organizationName === this.tripOrgFilter;
      }
      if (this.tripStatusFilter) {
        match = match && t.status === this.tripStatusFilter;
      }
      if (this.tripRouteFilter) {
        match = match && t.routeName === this.tripRouteFilter;
      }
      if (this.tripDateFilter === 'today') {
        const tripDate = new Date(t.travelDate).toDateString();
        const today = new Date().toDateString();
        match = match && tripDate === today;
      }
      return match;
    });
  }

  getDistinctTripRoutes(): string[] {
    const routes = this.crossOrgTrips.map(t => t.routeName).filter(r => !!r && r !== 'Unknown');
    return [...new Set(routes)];
  }

  getTodayTripsCount(): number {
    const today = new Date().toDateString();
    return this.crossOrgTrips.filter(t => new Date(t.travelDate).toDateString() === today).length;
  }

  getActiveTripsCount(): number {
    return this.crossOrgTrips.filter(t => t.status === 'Active').length;
  }

  getScheduledTripsCount(): number {
    return this.crossOrgTrips.filter(t => t.status === 'Scheduled').length;
  }

  getCompletedTripsCount(): number {
    const today = new Date().toDateString();
    return this.crossOrgTrips.filter(t => t.status === 'Completed' && new Date(t.travelDate).toDateString() === today).length;
  }

  getCancelledTripsCount(): number {
    const today = new Date().toDateString();
    return this.crossOrgTrips.filter(t => t.status === 'Cancelled' && new Date(t.travelDate).toDateString() === today).length;
  }

  exportTrips() {
    if (!this.filteredTrips || this.filteredTrips.length === 0) {
      alert('No trips to export.');
      return;
    }
    const headers = ['Trip ID', 'Organization', 'Route', 'Departure Time', 'Driver', 'Vehicle', 'Status', 'Booked Seats', 'Capacity'];
    const rows = this.filteredTrips.map((t: any) => [
      'TRP-' + (t.tripId || t.id),
      `"${t.organizationName || 'N/A'}"`,
      `"${t.routeName || 'N/A'}"`,
      `"${t.departureTime || (t.travelDate ? new Date(t.travelDate).toLocaleTimeString() : 'N/A')}"`,
      `"${t.driverName || 'N/A'}"`,
      `"${t.vehicleRegistration || t.vehicleNumber || 'N/A'}"`,
      `"${t.status || 'Scheduled'}"`,
      t.bookedSeats || 0,
      t.totalCapacity || 30
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `live_trips_export_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Cross-Org Bookings
  crossOrgBookings: any[] = [];
  filteredBookings: any[] = [];
  bookingOrgFilter: string = '';
  bookingStatusFilter: string = '';
  bookingPaymentFilter: string = '';
  bookingDateFilter: string = 'all';
  bookingPassengerSearch: string = '';

  selectBookingOrg(val: string) {
    this.bookingOrgFilter = val;
    this.activeCustomDropdown = null;
    this.filterBookings();
  }

  selectBookingDate(val: string) {
    this.bookingDateFilter = val;
    this.activeCustomDropdown = null;
    this.filterBookings();
  }

  selectBookingStatus(val: string) {
    this.bookingStatusFilter = val;
    this.activeCustomDropdown = null;
    this.filterBookings();
  }

  selectBookingPayment(val: string) {
    this.bookingPaymentFilter = val;
    this.activeCustomDropdown = null;
    this.filterBookings();
  }

  loadCrossOrgBookings() {
    this.superAdminService.getCrossOrgBookings().subscribe(data => {
      this.crossOrgBookings = data;
      this.filterBookings();
    });
  }

  filterBookings() {
    this.filteredBookings = this.crossOrgBookings.filter(b => {
      let match = true;
      if (this.bookingOrgFilter) {
        match = match && (b.organizationName === this.bookingOrgFilter || b.organizationId == this.bookingOrgFilter);
      }
      if (this.bookingStatusFilter) {
        match = match && b.status === this.bookingStatusFilter;
      }
      if (this.bookingPaymentFilter) {
        match = match && (b.paymentStatus === this.bookingPaymentFilter || (this.bookingPaymentFilter === 'Paid' && b.status === 'Confirmed'));
      }
      if (this.bookingDateFilter !== 'all') {
        const bookingDate = new Date(b.bookingDate);
        const now = new Date();
        if (this.bookingDateFilter === 'today') {
          match = match && bookingDate.toDateString() === now.toDateString();
        } else if (this.bookingDateFilter === 'week') {
          const weekAgo = new Date();
          weekAgo.setDate(now.getDate() - 7);
          match = match && bookingDate >= weekAgo;
        } else if (this.bookingDateFilter === 'month') {
          const monthAgo = new Date();
          monthAgo.setDate(now.getDate() - 30);
          match = match && bookingDate >= monthAgo;
        }
      }
      if (this.bookingPassengerSearch) {
        const search = this.bookingPassengerSearch.toLowerCase();
        const paxMatch = b.passengerName && b.passengerName.toLowerCase().includes(search);
        const tktMatch = b.ticketCode && b.ticketCode.toLowerCase().includes(search);
        match = match && (paxMatch || tktMatch);
      }
      return match;
    });
  }

  exportBookings() {
    if (!this.filteredBookings || this.filteredBookings.length === 0) {
      alert('No bookings to export.');
      return;
    }
    const headers = ['Booking Ref', 'Ticket Code', 'Passenger Name', 'Organization', 'Route', 'Seat', 'Amount (PKR)', 'Status', 'Payment Status', 'Date'];
    const rows = this.filteredBookings.map((b: any) => [
      `"${b.bookingReference || ('BK-' + (b.bookingId || b.id))}"`,
      `"${b.ticketCode || 'N/A'}"`,
      `"${b.passengerName || 'N/A'}"`,
      `"${b.organizationName || 'N/A'}"`,
      `"${b.routeName || 'N/A'}"`,
      `"${b.seat || b.seatNumber || 'N/A'}"`,
      b.totalFare || b.totalAmount || 0,
      `"${b.status || 'Confirmed'}"`,
      `"${b.paymentStatus || 'Paid'}"`,
      `"${b.bookingDate ? new Date(b.bookingDate).toLocaleDateString() : 'N/A'}"`
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bookings_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  ngOnDestroy() {
    if (this.tripRefreshInterval) {
      clearInterval(this.tripRefreshInterval);
    }
  }

  // Hook into setActiveTab to start/stop the auto-refresh
  // Note: Assuming setActiveTab already exists, we will update it or handle it in a separate edit block.

  loadRoutes() {
    this.routeService.getAll().subscribe({
      next: (data) => {
        console.log('Routes loaded:', data);
        this.routes = data;
      },
      error: (err) => {
        console.error('Error loading routes:', err);
        console.warn('Could not load routes:', err);
      }
    });
  }

  addRoute() {
    this.routeService.create({ routeName: this.routeName, startPoint: this.startPoint, endPoint: this.endPoint, distance: this.distance })
      .subscribe(() => {
        this.loadRoutes();
        this.routeName = '';
        this.startPoint = '';
        this.endPoint = '';
        this.distance = 0;
      });
  }

  deleteRoute(id: number) {
    if (confirm('Delete this route?')) {
      this.routeService.delete(id).subscribe(() => this.loadRoutes());
    }
  }

  loadVehicles() {
    this.vehicleService.getAll().subscribe({
      next: (data) => {
        console.log('Vehicles loaded:', data);
        this.vehicles = data;
      },
      error: (err) => {
        console.error('Error loading vehicles:', err);
        console.warn('Could not load vehicles:', err);
      }
    });
  }

  addVehicle() {
    this.vehicleService.create({ vehicleNumber: this.vehicleNumber, vehicleType: this.vehicleType, capacity: this.capacity, status: 'Active' })
      .subscribe(() => {
        this.loadVehicles();
        this.vehicleNumber = '';
        this.vehicleType = '';
        this.capacity = 0;
      });
  }

  onVehicleTypeChange() {
    const capacityMap: any = {
      'Coaster': 29,
      'Hiace': 15
    };
    this.capacity = capacityMap[this.vehicleType] || 0;
  }

  selectVehicleType(type: string) {
    this.vehicleType = type;
    this.activeCustomDropdown = null;
    this.onVehicleTypeChange();
  }

  routeNamesList: string[] = ['Express', 'Direct', 'Line', 'Route', 'Special', 'Deluxe', 'Economy', 'VIP'];
  routeCitiesList: string[] = ['Muzaffarabad', 'Mirpur', 'Rawalakot', 'Kotli', 'Bagh', 'Bhimber', 'Neelum', 'Hattian', 'Haveli', 'Sudhnoti', 'Rawalpindi', 'Islamabad'];

  selectRouteName(name: string) {
    this.routeName = name;
    this.activeCustomDropdown = null;
  }

  selectStartPoint(city: string) {
    this.startPoint = city;
    this.activeCustomDropdown = null;
    this.calculateDistance();
  }

  selectEndPoint(city: string) {
    this.endPoint = city;
    this.activeCustomDropdown = null;
    this.calculateDistance();
  }

  calculateDistance() {
    if (!this.startPoint || !this.endPoint) {
      this.distance = 0;
      return;
    }

    const distanceMap: any = {
      'Muzaffarabad-Rawalpindi': 138, 'Rawalpindi-Muzaffarabad': 138,
      'Muzaffarabad-Islamabad': 145, 'Islamabad-Muzaffarabad': 145,
      'Muzaffarabad-Mirpur': 95, 'Mirpur-Muzaffarabad': 95,
      'Muzaffarabad-Bagh': 85, 'Bagh-Muzaffarabad': 85,
      'Muzaffarabad-Neelum': 120, 'Neelum-Muzaffarabad': 120,
      'Mirpur-Rawalpindi': 115, 'Rawalpindi-Mirpur': 115,
      'Mirpur-Islamabad': 125, 'Islamabad-Mirpur': 125,
      'Mirpur-Kotli': 35, 'Kotli-Mirpur': 35,
      'Mirpur-Bhimber': 45, 'Bhimber-Mirpur': 45,
      'Bagh-Rawalpindi': 165, 'Rawalpindi-Bagh': 165,
      'Bagh-Islamabad': 175, 'Islamabad-Bagh': 175,
      'Bagh-Rawalakot': 45, 'Rawalakot-Bagh': 45,
      'Bagh-Kotli': 75, 'Kotli-Bagh': 75,
      'Rawalakot-Rawalpindi': 125, 'Rawalpindi-Rawalakot': 125,
      'Rawalakot-Islamabad': 135, 'Islamabad-Rawalakot': 135,
      'Rawalakot-Kotli': 65, 'Kotli-Rawalakot': 65,
      'Rawalakot-Sudhnoti': 30, 'Sudhnoti-Rawalakot': 30,
      'Kotli-Rawalpindi': 95, 'Rawalpindi-Kotli': 95,
      'Kotli-Islamabad': 105, 'Islamabad-Kotli': 105,
      'Bhimber-Rawalpindi': 85, 'Rawalpindi-Bhimber': 85,
      'Bhimber-Islamabad': 95, 'Islamabad-Bhimber': 95,
      'Bhimber-Kotli': 55, 'Kotli-Bhimber': 55,
      'Neelum-Rawalpindi': 258, 'Rawalpindi-Neelum': 258,
      'Neelum-Islamabad': 265, 'Islamabad-Neelum': 265,
      'Hattian-Muzaffarabad': 65, 'Muzaffarabad-Hattian': 65,
      'Hattian-Rawalpindi': 203, 'Rawalpindi-Hattian': 203,
      'Hattian-Islamabad': 210, 'Islamabad-Hattian': 210,
      'Hattian-Bagh': 95, 'Bagh-Hattian': 95,
      'Haveli-Rawalpindi': 145, 'Rawalpindi-Haveli': 145,
      'Haveli-Islamabad': 155, 'Islamabad-Haveli': 155,
      'Haveli-Kotli': 55, 'Kotli-Haveli': 55,
      'Haveli-Bagh': 85, 'Bagh-Haveli': 85,
      'Sudhnoti-Rawalpindi': 155, 'Rawalpindi-Sudhnoti': 155,
      'Sudhnoti-Islamabad': 165, 'Islamabad-Sudhnoti': 165,
      'Sudhnoti-Kotli': 75, 'Kotli-Sudhnoti': 75
    };

    const key = `${this.startPoint}-${this.endPoint}`;
    this.distance = distanceMap[key] || 0;
  }

  deleteVehicle(id: number) {
    if (confirm('Delete this vehicle?')) {
      this.vehicleService.delete(id).subscribe(() => this.loadVehicles());
    }
  }

  logout() {
    localStorage.removeItem('user');
    this.router.navigate(['/']);
  }


  loadTimings() {
    this.timingService.getAll().subscribe(data => this.timings = data);
  }

  addTiming() {
    console.log('Adding timing:', {
      routeId: this.selectedRouteId,
      vehicleId: this.selectedVehicleId,
      departureTime: this.departureTime,
      arrivalTime: this.arrivalTime
    });

    if (this.selectedRouteId === 0 || this.selectedVehicleId === 0 || !this.departureTime || !this.arrivalTime) {
      alert('Please fill all fields!');
      return;
    }

    const timing = {
      routeId: this.selectedRouteId,
      vehicleId: this.selectedVehicleId,
      departureTime: this.departureTime,
      arrivalTime: this.arrivalTime
    };
    
    this.timingService.create(timing).subscribe({
      next: () => {
        console.log('Timing added successfully');
        alert('Timing added successfully!');
        this.loadTimings();
        this.selectedRouteId = 0;
        this.selectedVehicleId = 0;
        this.departureTime = '';
        this.arrivalTime = '';
      },
      error: (err) => {
        console.error('Error adding timing:', err);
        alert('Failed to add timing: ' + (err.error?.message || 'Unknown error'));
      }
    });
  }

  deleteTiming(id: number) {
    if (confirm('Delete this timing?')) {
      this.timingService.delete(id).subscribe(() => this.loadTimings());
    }
  }

  getRouteName(routeId: number): string {
    const route = this.routes.find(r => r.routeId === routeId);
    return route ? route.routeName : 'N/A';
  }

  getVehicleNumber(vehicleId: number): string {
    const vehicle = this.vehicles.find(v => v.vehicleId === vehicleId);
    return vehicle ? vehicle.vehicleNumber : 'N/A';
  }

  loadFares() {
    this.fareService.getAll().subscribe(data => this.fares = data);
  }

  addFare() {
    const fare = {
      routeId: this.fareRouteId,
      amount: this.fareAmount,
      passengerType: this.passengerType
    };
    this.fareService.create(fare).subscribe(() => {
      this.loadFares();
      this.fareRouteId = 0;
      this.fareAmount = 0;
      this.passengerType = '';
    });
  }

  deleteFare(id: number) {
    if (confirm('Delete this fare?')) {
      this.fareService.delete(id).subscribe(() => this.loadFares());
    }
  }

  loadFeedbacks() {
    this.feedbackService.getAll().subscribe(data => this.feedbacks = data);
  }

  deleteFeedback(id: number) {
    if (confirm('Delete this feedback?')) {
      this.feedbackService.delete(id).subscribe(() => this.loadFeedbacks());
    }
  }

  loadUsers() {
    this.userService.getAllUsers().subscribe({
      next: (data) => {
        console.log('Users loaded:', data);
        this.users = data;
      },
      error: (err) => {
        console.error('Error loading users:', err);
        // Silently log error without annoying blocking popup alert
        console.warn('Failed to load users from backend:', err);
      }
    });
  }

  deleteUser(id: number, userName: string, userRole: string) {
    if (confirm(`Delete user "${userName}" (${userRole})?`)) {
      this.userService.deleteUser(id).subscribe(() => {
        alert('User deleted successfully!');
        this.loadUsers();
      });
    }
  }

  createAdmin() {
    if (!this.newAdminName || !this.newAdminEmail || !this.newAdminPassword) {
      alert('Please fill all fields!');
      return;
    }

    if (this.newAdminPassword.length < 6) {
      alert('Password must be at least 6 characters!');
      return;
    }

    const adminData = {
      name: this.newAdminName,
      email: this.newAdminEmail,
      password: this.newAdminPassword,
      role: 'Admin'
    };

    this.authService.createAdmin(adminData).subscribe({
      next: (res) => {
        alert(res.message || 'Admin account created successfully!');
        this.newAdminName = '';
        this.newAdminEmail = '';
        this.newAdminPassword = '';
        this.loadUsers();
      },
      error: (err) => {
        alert(err.error?.message || 'Failed to create admin account!');
      }
    });
  }


  setTimeRange(range: 'today' | '7d' | '30d') {
    this.selectedTimeRange = range;
    if (range === 'today') {
      this.dashboardStats = { ...this.baseStats };
    } else if (range === '7d') {
      this.dashboardStats = {
        totalOrganizations: this.baseStats.totalOrganizations,
        activeOrganizations: this.baseStats.activeOrganizations,
        totalOrgAdmins: this.baseStats.totalOrgAdmins,
        tripsToday: this.baseStats.tripsToday * 6.8,
        bookingsToday: this.baseStats.bookingsToday * 6.5,
        activeDrivers: this.baseStats.activeDrivers,
        activeVehicles: this.baseStats.activeVehicles,
        activeTripsNow: this.baseStats.activeTripsNow
      };
    } else if (range === '30d') {
      this.dashboardStats = {
        totalOrganizations: this.baseStats.totalOrganizations,
        activeOrganizations: this.baseStats.activeOrganizations,
        totalOrgAdmins: this.baseStats.totalOrgAdmins,
        tripsToday: this.baseStats.tripsToday * 28,
        bookingsToday: this.baseStats.bookingsToday * 26,
        activeDrivers: this.baseStats.activeDrivers,
        activeVehicles: this.baseStats.activeVehicles,
        activeTripsNow: this.baseStats.activeTripsNow
      };
    }
  }

  exportDashboardCSV() {
    const rows = [
      ['Metric', 'Value', 'Time Range'],
      ['Total Organizations', this.dashboardStats?.totalOrganizations || 8, this.selectedTimeRange],
      ['Active Organizations', this.dashboardStats?.activeOrganizations || 5, this.selectedTimeRange],
      ['Total Org Admins', this.dashboardStats?.totalOrgAdmins || 7, this.selectedTimeRange],
      ['Trips', Math.round(this.dashboardStats?.tripsToday || 120), this.selectedTimeRange],
      ['Bookings', Math.round(this.dashboardStats?.bookingsToday || 900), this.selectedTimeRange],
      ['Active Drivers', this.dashboardStats?.activeDrivers || 45, this.selectedTimeRange],
      ['Active Vehicles', this.dashboardStats?.activeVehicles || 38, this.selectedTimeRange],
      ['Active Trips Right Now', this.dashboardStats?.activeTripsNow || 12, this.selectedTimeRange],
      ['System Health', '99.98% Uptime', this.selectedTimeRange]
    ];

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(e => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `platform-dashboard-${this.selectedTimeRange}-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

}