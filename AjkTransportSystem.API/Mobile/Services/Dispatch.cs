using System.Collections.Concurrent;
using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Mobile.Dispatch;
using AjkTransportSystem.API.Mobile.Routing;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Services
{
    /// <summary>In-process timers keyed by ride or bid; each run gets its own DI scope.</summary>
    public class RideTimers
    {
        private readonly ConcurrentDictionary<string, CancellationTokenSource> _timers = new();
        private readonly IServiceScopeFactory _scopes;
        private readonly ILogger<RideTimers> _log;

        public RideTimers(IServiceScopeFactory scopes, ILogger<RideTimers> log)
        {
            _scopes = scopes;
            _log = log;
        }

        public void Schedule(string key, TimeSpan delay, Func<IServiceProvider, Task> work)
        {
            Clear(key);
            var cts = new CancellationTokenSource();
            _timers[key] = cts;
            _ = Task.Run(async () =>
            {
                try
                {
                    await Task.Delay(delay < TimeSpan.Zero ? TimeSpan.Zero : delay, cts.Token);
                    _timers.TryRemove(new KeyValuePair<string, CancellationTokenSource>(key, cts));
                    using var scope = _scopes.CreateScope();
                    await work(scope.ServiceProvider);
                }
                catch (TaskCanceledException) { }
                catch (Exception e)
                {
                    _log.LogError(e, "ride timer {Key} failed", key);
                }
            });
        }

        public void Clear(string key)
        {
            if (_timers.TryRemove(key, out var cts)) cts.Cancel();
        }

        public bool Has(string key) => _timers.ContainsKey(key);
    }

    /// <summary>
    /// Live dispatch on top of the tested matching algorithm (Mobile/Dispatch/Matcher.cs).
    ///
    /// Fixed mode: request → eligible drivers near the pickup → rank (Matcher) → offer
    /// to the best one for 20 s → on decline/timeout mark them declined and offer the
    /// next → nobody left: no_driver.
    ///
    /// Offers mode (inDrive-style): the ranked drivers are asked in rounds
    /// (driversPerRound each); they accept the passenger's fare or counter within the
    /// admin's limits; the passenger accepts one offer, which locks the fare.
    ///
    /// Acceptance is always one conditional update inside a transaction, so two
    /// drivers can never win the same ride and a driver can never hold two rides.
    /// Timers live in this process; on restart searching rides are resumed.
    /// </summary>
    public class RideDispatch
    {
        public const int OfferTimeoutSec = 20;

        private readonly IServiceScopeFactory _scopes;
        private readonly RideTimers _timers;
        private readonly RideRealtime _rt;
        private readonly RideNotifier _notify;
        private readonly RideAudit _audit;
        private readonly RoadNetwork _network;

        public RideDispatch(IServiceScopeFactory scopes, RideTimers timers, RideRealtime rt, RideNotifier notify, RideAudit audit, RoadNetwork network)
        {
            _scopes = scopes;
            _timers = timers;
            _rt = rt;
            _notify = notify;
            _audit = audit;
            _network = network;
        }

        private static string OfferKey(Guid rideId) => $"offer:{rideId}";
        private static string RoundKey(Guid rideId) => $"round:{rideId}";
        private static string BidKey(Guid bidId) => $"bid:{bidId}";

        // ------------------------------------------------------------------ shared

        public async Task PushRideUpdate(IServiceProvider sp, Ride ride)
        {
            var views = sp.GetRequiredService<RideViews>();
            await _rt.ToUser(ride.PassengerId, "ride:update", await views.Ride(ride, "passenger"));
            if (ride.DriverProfileId is int d) await _rt.ToDriver(d, "trip:update", await views.Ride(ride, "driver"));
            await _rt.ToAdmins("admin:tripUpdate", new { id = ride.Id.ToString(), status = ride.Status });
        }

        /// <summary>Eligible drivers near the pickup (both modes): approved, online, free, right vehicle, fresh GPS, not declined.</summary>
        public async Task<List<DriverSnapshot>> CandidateSnapshots(IServiceProvider sp, Ride ride)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var cfg = DispatchConfig.Default;
            var fresh = DateTime.UtcNow.AddSeconds(-cfg.FreshGpsSec);
            var declined = await db.RideDriverMarks.Where(m => m.RideId == ride.Id && m.Declined).Select(m => m.DriverProfileId).ToListAsync();
            var drivers = await db.DriverProfiles.AsNoTracking()
                .Where(d => d.VerificationStatus == "approved" && d.IsOnline && !d.IsBusy && d.VehicleCategory == ride.Category
                    && d.LastLocationAt >= fresh && d.Lat != null && d.Lng != null
                    && d.UserId != ride.PassengerId // one account has both modes: never offer people their own ride
                    && !declined.Contains(d.Id))
                .ToListAsync();
            var maxKm = cfg.RingsKm.Max();
            var near = drivers.Where(d => Geo.HaversineKm(d.Lat!.Value, d.Lng!.Value, ride.PickupLat, ride.PickupLng) <= maxKm)
                .OrderBy(d => Geo.HaversineKm(d.Lat!.Value, d.Lng!.Value, ride.PickupLat, ride.PickupLng)).Take(cfg.MaxCandidates).ToList();
            var userIds = near.Select(d => d.UserId).ToList();
            var users = await db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => userIds.Contains(u.UserId))
                .Select(u => new { u.UserId, u.Name, u.Status }).ToListAsync();
            var ratings = await sp.GetRequiredService<RideViews>().RatingsOf(userIds);
            return near.Where(d => users.Any(u => u.UserId == d.UserId)).Select(d =>
            {
                var u = users.First(x => x.UserId == d.UserId);
                return new DriverSnapshot(d.Id, u.Name ?? "", d.VehicleCategory, d.VerificationStatus, AppAuthService.IsActiveStatus(u.Status),
                    d.IsOnline, d.IsBusy, new LatLng(d.Lat!.Value, d.Lng!.Value), d.LastLocationAt!.Value,
                    ratings[d.UserId].Avg ?? 5, d.LastTripEndedAt); // new drivers start neutral
            }).ToList();
        }

        private async Task<HashSet<int>> Declined(AppDbContext db, Guid rideId) =>
            (await db.RideDriverMarks.Where(m => m.RideId == rideId && m.Declined).Select(m => m.DriverProfileId).ToListAsync()).ToHashSet();

        private static async Task Mark(AppDbContext db, Guid rideId, int driverId, bool? notified = null, bool? declined = null)
        {
            var m = await db.RideDriverMarks.FirstOrDefaultAsync(x => x.RideId == rideId && x.DriverProfileId == driverId);
            if (m == null)
            {
                m = new RideDriverMark { RideId = rideId, DriverProfileId = driverId };
                db.RideDriverMarks.Add(m);
            }
            if (notified == true) m.Notified = true;
            if (declined == true) m.Declined = true;
            await db.SaveChangesAsync();
        }

        /// <summary>Start (or continue) dispatching a searching ride.</summary>
        public Task Start(Guid rideId)
        {
            _timers.Schedule(OfferKey(rideId), TimeSpan.Zero, sp => DispatchNext(sp, rideId));
            return Task.CompletedTask;
        }

        // ------------------------------------------------------------------ fixed mode

        public async Task DispatchNext(IServiceProvider sp, Guid rideId)
        {
            _timers.Clear(OfferKey(rideId));
            var db = sp.GetRequiredService<AppDbContext>();
            var ride = await db.Rides.AsNoTracking().FirstOrDefaultAsync(r => r.Id == rideId);
            if (ride == null || ride.Status != "searching") return;
            if (ride.BookingMode == "offers")
            {
                await NextRound(sp, rideId);
                return;
            }

            var snapshots = await CandidateSnapshots(sp, ride);
            var result = Matcher.Match(ride.Pickup, ride.Category, snapshots, _network.Graph, declined: await Declined(db, rideId));
            var next = result.Ranked.FirstOrDefault();

            if (next == null)
            {
                var ended = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching")
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "no_driver").SetProperty(r => r.OfferedToDriverId, (int?)null).SetProperty(r => r.OfferExpiresAt, (DateTime?)null));
                if (ended > 0)
                {
                    var r = await db.Rides.AsNoTracking().FirstAsync(x => x.Id == rideId);
                    await PushRideUpdate(sp, r);
                    await _notify.Notify(r.PassengerId, "ride.no_driver", new("No driver available", "کوئی ڈرائیور دستیاب نہیں"), new("Please try again in a few minutes.", "چند منٹ بعد دوبارہ کوشش کریں۔"));
                }
                return;
            }

            var expiresAt = DateTime.UtcNow.AddSeconds(OfferTimeoutSec);
            var offered = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching")
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferedToDriverId, next.DriverId).SetProperty(r => r.OfferExpiresAt, expiresAt));
            if (offered == 0) return;

            var snap = snapshots.First(s => s.Id == next.DriverId);
            var approach = Planner.PlanRoute(_network.Graph, snap.Location, ride.Pickup, "time");
            var views = sp.GetRequiredService<RideViews>();
            var passengerName = await db.Users.IgnoreQueryFilters().Where(u => u.UserId == ride.PassengerId).Select(u => u.Name).FirstOrDefaultAsync();
            var rating = await views.RatingOf(ride.PassengerId);
            var route = Json.Read<RoutePlan>(ride.RouteJson);
            await _rt.ToDriver(next.DriverId, "ride:offer", new
            {
                tripId = rideId.ToString(),
                pickup = RideViews.Stop(ride.PickupLabel, ride.PickupLat, ride.PickupLng),
                dropoff = RideViews.Stop(ride.DropoffLabel, ride.DropoffLat, ride.DropoffLng),
                route = new { distanceKm = route.DistanceKm, durationMin = route.DurationMin, path = route.Path },
                approach = approach == null ? null : new { distanceKm = approach.DistanceKm, durationMin = approach.DurationMin, path = approach.Path },
                fare = Json.Read<FareBreakdown>(ride.FareEstimateJson),
                // only the driver holding this offer receives the passenger's comment
                comment = ride.Comment,
                paymentMethod = ride.PaymentMethod,
                passenger = new { name = passengerName ?? "", rating = rating.Avg },
                expiresAt = Json.Ms(expiresAt),
                seconds = OfferTimeoutSec,
            });
            var driverId = next.DriverId;
            _timers.Schedule(OfferKey(rideId), TimeSpan.FromSeconds(OfferTimeoutSec), s => ReleaseOffer(s, rideId, driverId, "ride:offerExpired"));
        }

        /// <summary>Decline or timeout: remember the driver and offer the ride to the next one.</summary>
        private async Task<bool> ReleaseOffer(IServiceProvider sp, Guid rideId, int driverId, string evt)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var n = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching" && r.OfferedToDriverId == driverId)
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferedToDriverId, (int?)null).SetProperty(r => r.OfferExpiresAt, (DateTime?)null));
            if (n == 0) return false;
            await Mark(db, rideId, driverId, declined: true);
            await _rt.ToDriver(driverId, evt, new { tripId = rideId.ToString() });
            await DispatchNext(sp, rideId);
            return true;
        }

        public async Task DeclineOffer(IServiceProvider sp, int driverId, Guid rideId)
        {
            _timers.Clear(OfferKey(rideId));
            if (!await ReleaseOffer(sp, rideId, driverId, "ride:offerWithdrawn"))
                throw ApiException.Conflict("offer_unavailable", "This request is no longer available");
        }

        /// <summary>
        /// Atomic acceptance: the ride moves searching → accepted only if THIS driver
        /// holds an unexpired offer, and the driver moves free → busy, in one transaction.
        /// </summary>
        public async Task<Ride> AcceptOffer(IServiceProvider sp, int driverId, Guid rideId)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var strategy = db.Database.CreateExecutionStrategy();
            await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await db.Database.BeginTransactionAsync();
                var now = DateTime.UtcNow;
                var n = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching" && r.OfferedToDriverId == driverId && r.OfferExpiresAt > now)
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "accepted").SetProperty(r => r.DriverProfileId, driverId).SetProperty(r => r.AcceptedAt, now)
                        .SetProperty(r => r.OfferedToDriverId, (int?)null).SetProperty(r => r.OfferExpiresAt, (DateTime?)null));
                if (n == 0) throw ApiException.Conflict("offer_unavailable", "This request is no longer available");
                var busy = await db.DriverProfiles.Where(d => d.Id == driverId && !d.IsBusy && d.IsOnline).ExecuteUpdateAsync(s => s.SetProperty(d => d.IsBusy, true));
                if (busy == 0) throw ApiException.Conflict("driver_busy", "You already have an active trip");
                await tx.CommitAsync();
            });
            _timers.Clear(OfferKey(rideId));
            var ride = await db.Rides.AsNoTracking().FirstAsync(r => r.Id == rideId);
            await PushRideUpdate(sp, ride);
            await _notify.Notify(ride.PassengerId, "ride.accepted", new("Driver on the way", "ڈرائیور راستے میں ہے"), new("Your driver accepted the ride.", "ڈرائیور نے آپ کی سواری قبول کر لی۔"), new { tripId = rideId.ToString() });
            return ride;
        }

        /// <summary>Passenger cancelled: stop the timer and withdraw a held offer.</summary>
        public async Task CancelDispatch(Guid rideId, int? offeredTo)
        {
            _timers.Clear(OfferKey(rideId));
            if (offeredTo is int d) await _rt.ToDriver(d, "ride:offerWithdrawn", new { tripId = rideId.ToString() });
        }

        // ------------------------------------------------------------------ offers mode

        private async Task NextRound(IServiceProvider sp, Guid rideId)
        {
            _timers.Clear(RoundKey(rideId));
            var db = sp.GetRequiredService<AppDbContext>();
            var ride = await db.Rides.AsNoTracking().FirstOrDefaultAsync(r => r.Id == rideId);
            if (ride == null || ride.BookingMode != "offers" || ride.Status != "searching") return;
            var cfg = await sp.GetRequiredService<SettingsService>().Bidding();

            if (ride.Round >= cfg.Rounds)
            {
                // the passenger may still be deciding on live offers: wait until those expire
                var now = DateTime.UtcNow;
                var open = await db.RideBids.Where(b => b.RideId == rideId && b.Status == "open" && b.ExpiresAt > now).OrderByDescending(b => b.ExpiresAt).FirstOrDefaultAsync();
                if (open != null)
                {
                    _timers.Schedule(RoundKey(rideId), open.ExpiresAt - now + TimeSpan.FromMilliseconds(500), s => NextRound(s, rideId));
                    return;
                }
                await EndWithoutDriver(sp, rideId);
                return;
            }

            // the nearest-driver algorithm ranks the eligible drivers; the next ones not yet asked get this round
            var snapshots = await CandidateSnapshots(sp, ride);
            var asked = (await db.RideDriverMarks.Where(m => m.RideId == rideId && m.Notified).Select(m => m.DriverProfileId).ToListAsync()).ToHashSet();
            var result = Matcher.Match(ride.Pickup, ride.Category, snapshots, _network.Graph, declined: await Declined(db, rideId));
            var chosen = result.Ranked.Where(r => !asked.Contains(r.DriverId)).Take(cfg.DriversPerRound).ToList();

            var roundEndsAt = DateTime.UtcNow.AddSeconds(cfg.RequestWindowSec);
            var updated = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching")
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.Round, r => r.Round + 1).SetProperty(r => r.RoundEndsAt, roundEndsAt));
            if (updated == 0) return;
            foreach (var c in chosen) await Mark(db, rideId, c.DriverId, notified: true);
            var fresh = await db.Rides.AsNoTracking().FirstAsync(r => r.Id == rideId);

            var views = sp.GetRequiredService<RideViews>();
            foreach (var c in chosen)
                await _rt.ToDriver(c.DriverId, "ride:request", await views.Request(fresh, c.RoadKm, c.RoadEtaMin));
            if (chosen.Count > 0) await _audit.Write(null, "trip.request_sent", "Ride", rideId.ToString(), new { round = fresh.Round, drivers = chosen.Select(c => c.DriverId) });
            var notified = await db.RideDriverMarks.CountAsync(m => m.RideId == rideId && m.Notified);
            // a small progress notice for the passenger's "finding offers" screen
            await _rt.ToUser(fresh.PassengerId, "ride:round", new { tripId = rideId.ToString(), round = fresh.Round, roundEndsAt = Json.Ms(roundEndsAt), notified });
            _timers.Schedule(RoundKey(rideId), TimeSpan.FromSeconds(cfg.RequestWindowSec), s => NextRound(s, rideId));
        }

        private async Task EndWithoutDriver(IServiceProvider sp, Guid rideId)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var n = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching")
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "no_driver").SetProperty(r => r.RoundEndsAt, (DateTime?)null));
            if (n == 0) return;
            var ride = await db.Rides.AsNoTracking().FirstAsync(r => r.Id == rideId);
            await CloseRequest(sp, ride, "expired");
            await PushRideUpdate(sp, ride);
            await _notify.Notify(ride.PassengerId, "ride.no_driver", new("No driver available", "کوئی ڈرائیور دستیاب نہیں"),
                new("No driver took this ride. Try again, or offer a higher fare.", "کسی ڈرائیور نے یہ سواری نہیں لی۔ دوبارہ کوشش کریں یا زیادہ کرایہ پیش کریں۔"));
        }

        /// <summary>The request is over (taken, cancelled, expired): close open offers and tell the asked drivers.</summary>
        public async Task CloseRequest(IServiceProvider sp, Ride ride, string reason, int? exceptDriver = null)
        {
            _timers.Clear(RoundKey(ride.Id));
            var db = sp.GetRequiredService<AppDbContext>();
            var open = await db.RideBids.Where(b => b.RideId == ride.Id && b.Status == "open").Select(b => b.Id).ToListAsync();
            foreach (var id in open) _timers.Clear(BidKey(id));
            var to = reason == "expired" ? "expired" : "closed";
            await db.RideBids.Where(b => b.RideId == ride.Id && b.Status == "open").ExecuteUpdateAsync(s => s.SetProperty(b => b.Status, to));
            var drivers = await db.RideDriverMarks.Where(m => m.RideId == ride.Id && m.Notified).Select(m => m.DriverProfileId).ToListAsync();
            foreach (var d in drivers.Where(d => d != exceptDriver))
                await _rt.ToDriver(d, "ride:requestClosed", new { tripId = ride.Id.ToString(), reason });
        }

        /// <summary>Open requests this driver was asked about (resync after a reconnect), with their own offer if any.</summary>
        public async Task<List<object>> OpenRequestsForDriver(IServiceProvider sp, int driverId)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var cfg = await sp.GetRequiredService<SettingsService>().Bidding();
            var rideIds = await db.RideDriverMarks.Where(m => m.DriverProfileId == driverId && m.Notified && !m.Declined).Select(m => m.RideId).ToListAsync();
            var rides = await db.Rides.AsNoTracking().Where(r => rideIds.Contains(r.Id) && r.Status == "searching" && r.BookingMode == "offers")
                .OrderByDescending(r => r.CreatedAt).Take(20).ToListAsync();
            var d = await db.DriverProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.Id == driverId);
            var from = d?.Lat is double la && d.Lng is double lo ? new LatLng(la, lo) : null;
            var views = sp.GetRequiredService<RideViews>();
            var list = new List<object>();
            foreach (var t in rides)
            {
                var approach = from == null ? null : Planner.PlanRoute(_network.Graph, from, t.Pickup, "time");
                var mine = await db.RideBids.AsNoTracking().Where(b => b.RideId == t.Id && b.DriverProfileId == driverId).OrderByDescending(b => b.CreatedAt).FirstOrDefaultAsync();
                var counters = await db.RideBids.CountAsync(b => b.RideId == t.Id && b.DriverProfileId == driverId && b.Kind == "counter");
                list.Add(await views.Request(t, approach?.DistanceKm, approach?.DurationMin,
                    mine == null ? null : new { id = mine.Id.ToString(), amount = mine.Amount, status = mine.Status, expiresAt = Json.Ms(mine.ExpiresAt) },
                    Math.Max(0, cfg.CountersPerDriver - counters)));
            }
            return list;
        }

        /// <summary>
        /// A driver answers a request: the passenger's amount accepts it; anything else is a
        /// counter-offer, between the offer and the admin's ceiling, at most countersPerDriver times.
        /// </summary>
        public async Task<object> PlaceBid(IServiceProvider sp, int driverId, Guid rideId, int amount)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var asked = await db.RideDriverMarks.AnyAsync(m => m.RideId == rideId && m.DriverProfileId == driverId && m.Notified && !m.Declined);
            var ride = asked ? await db.Rides.AsNoTracking().FirstOrDefaultAsync(r => r.Id == rideId && r.Status == "searching" && r.BookingMode == "offers") : null;
            if (ride == null) throw ApiException.Conflict("request_unavailable", "This request is no longer available");
            var driver = await db.DriverProfiles.AsNoTracking().FirstOrDefaultAsync(d => d.Id == driverId && d.VerificationStatus == "approved" && d.IsOnline && !d.IsBusy)
                ?? throw ApiException.Conflict("driver_unavailable", "Go online and finish any active trip to make offers");
            if (driver.VehicleCategory != ride.Category) throw ApiException.Conflict("request_unavailable", "This request is for another vehicle type");

            var cfg = await sp.GetRequiredService<SettingsService>().Bidding();
            var offered = ride.OfferedFare ?? 0;
            var kind = amount == offered ? "accept" : "counter";
            if (kind == "counter")
            {
                if (amount < offered) throw new ApiException(422, "counter_below_offer", "A counter-offer must be higher than the passenger's offer", new() { ["min"] = offered.ToString() });
                if (ride.CounterMax is int max && amount > max) throw new ApiException(422, "counter_too_high", $"The highest counter-offer for this ride is Rs {max}", new() { ["max"] = max.ToString() });
                var used = await db.RideBids.CountAsync(b => b.RideId == rideId && b.DriverProfileId == driverId && b.Kind == "counter");
                if (used >= cfg.CountersPerDriver) throw ApiException.Conflict("no_counters_left", "You have no counter-offers left for this ride");
            }

            // the driver's road distance and time to the pickup now (Dijkstra)
            var approach = driver.Lat is double la && driver.Lng is double lo ? Planner.PlanRoute(_network.Graph, new LatLng(la, lo), ride.Pickup, "time") : null;

            // replace this driver's previous open offer (one open offer each)
            var previous = await db.RideBids.Where(b => b.RideId == rideId && b.DriverProfileId == driverId && b.Status == "open").Select(b => b.Id).ToListAsync();
            foreach (var id in previous) _timers.Clear(BidKey(id));
            await db.RideBids.Where(b => b.RideId == rideId && b.DriverProfileId == driverId && b.Status == "open").ExecuteUpdateAsync(s => s.SetProperty(b => b.Status, "withdrawn"));

            var bid = new RideBid
            {
                RideId = rideId,
                DriverProfileId = driverId,
                Amount = amount,
                Kind = kind,
                EtaMin = approach == null ? null : Math.Max(1, approach.DurationMin),
                ApproachKm = approach == null ? null : Math.Round(approach.DistanceKm, 1),
                ExpiresAt = DateTime.UtcNow.AddSeconds(cfg.BidValiditySec),
            };
            db.RideBids.Add(bid);
            try
            {
                await db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                throw ApiException.Conflict("bid_in_progress", "Your previous offer is still being processed");
            }
            await _audit.Write(driver.UserId, kind == "accept" ? "bid.created" : "bid.countered", "Ride", rideId.ToString(), new { amount, offered, bidId = bid.Id });
            var view = await sp.GetRequiredService<RideViews>().Bid(bid);
            await _rt.ToUser(ride.PassengerId, "ride:bid", view);

            var bidId = bid.Id;
            var passengerId = ride.PassengerId;
            _timers.Schedule(BidKey(bidId), TimeSpan.FromSeconds(cfg.BidValiditySec), async s =>
            {
                var sdb = s.GetRequiredService<AppDbContext>();
                var n = await sdb.RideBids.Where(b => b.Id == bidId && b.Status == "open").ExecuteUpdateAsync(x => x.SetProperty(b => b.Status, "expired"));
                if (n > 0)
                {
                    await _rt.ToUser(passengerId, "ride:bidExpired", new { tripId = rideId.ToString(), bidId = bidId.ToString() });
                    await _rt.ToDriver(driverId, "ride:bidExpired", new { tripId = rideId.ToString(), bidId = bidId.ToString() });
                }
            });
            return view;
        }

        /// <summary>The driver hides a request: they won't be asked about it again.</summary>
        public async Task DismissRequest(IServiceProvider sp, int driverId, Guid rideId)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            if (!await db.RideDriverMarks.AnyAsync(m => m.RideId == rideId && m.DriverProfileId == driverId && m.Notified)) return;
            await Mark(db, rideId, driverId, declined: true);
            var open = await db.RideBids.FirstOrDefaultAsync(b => b.RideId == rideId && b.DriverProfileId == driverId && b.Status == "open");
            if (open != null)
            {
                open.Status = "withdrawn";
                await db.SaveChangesAsync();
                _timers.Clear(BidKey(open.Id));
                var passengerId = await db.Rides.Where(r => r.Id == rideId).Select(r => r.PassengerId).FirstAsync();
                await _rt.ToUser(passengerId, "ride:bidExpired", new { tripId = rideId.ToString(), bidId = open.Id.ToString() });
            }
        }

        private static async Task<Ride> OwnOffersRide(AppDbContext db, int passengerId, Guid rideId)
        {
            var ride = await db.Rides.AsNoTracking().FirstOrDefaultAsync(r => r.Id == rideId && r.PassengerId == passengerId) ?? throw ApiException.NotFound("Ride not found");
            if (ride.BookingMode != "offers") throw ApiException.Conflict("not_offers", "This ride has a fixed fare");
            return ride;
        }

        /// <summary>The passenger's live offers (open, not expired), best ETA first.</summary>
        public async Task<List<object>> ListBids(IServiceProvider sp, int passengerId, Guid rideId)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var ride = await OwnOffersRide(db, passengerId, rideId);
            var now = DateTime.UtcNow;
            var bids = await db.RideBids.AsNoTracking().Where(b => b.RideId == ride.Id && b.Status == "open" && b.ExpiresAt > now)
                .OrderBy(b => b.EtaMin).ThenBy(b => b.Amount).ToListAsync();
            var views = sp.GetRequiredService<RideViews>();
            var list = new List<object>();
            foreach (var b in bids) list.Add(await views.Bid(b));
            return list;
        }

        /// <summary>
        /// The passenger accepts one offer. In one transaction: the offer must still be open
        /// and valid, the ride searching, the driver free; then the ride is assigned, the fare
        /// is LOCKED at the offer's amount, the driver is busy and every other offer closes.
        /// Of two simultaneous accepts only one can win.
        /// </summary>
        public async Task<Ride> AcceptBid(IServiceProvider sp, int passengerId, Guid rideId, Guid bidId)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var ride = await OwnOffersRide(db, passengerId, rideId);
            RideBid? winner = null;
            var driverBusy = false;
            try
            {
                var strategy = db.Database.CreateExecutionStrategy();
                await strategy.ExecuteAsync(async () =>
                {
                    driverBusy = false;
                    await using var tx = await db.Database.BeginTransactionAsync();
                    var now = DateTime.UtcNow;
                    var n = await db.RideBids.Where(b => b.Id == bidId && b.RideId == rideId && b.Status == "open" && b.ExpiresAt > now)
                        .ExecuteUpdateAsync(s => s.SetProperty(b => b.Status, "accepted"));
                    if (n == 0) throw ApiException.Conflict("offer_unavailable", "This offer is no longer available");
                    winner = await db.RideBids.AsNoTracking().FirstAsync(b => b.Id == bidId);
                    var w = winner;
                    var assigned = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching")
                        .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "accepted").SetProperty(r => r.DriverProfileId, w.DriverProfileId).SetProperty(r => r.AcceptedAt, now)
                            .SetProperty(r => r.AgreedFare, w.Amount).SetProperty(r => r.FareLockedAt, now).SetProperty(r => r.RoundEndsAt, (DateTime?)null));
                    if (assigned == 0) throw ApiException.Conflict("offer_unavailable", "This ride is no longer searching");
                    var busy = await db.DriverProfiles.Where(d => d.Id == w.DriverProfileId && !d.IsBusy && d.IsOnline && d.VerificationStatus == "approved")
                        .ExecuteUpdateAsync(s => s.SetProperty(d => d.IsBusy, true));
                    if (busy == 0)
                    {
                        driverBusy = true;
                        throw ApiException.Conflict("driver_unavailable", "This driver has just taken another ride. Please choose another offer.");
                    }
                    await db.RideBids.Where(b => b.RideId == rideId && b.Status == "open" && b.Id != w.Id).ExecuteUpdateAsync(s => s.SetProperty(b => b.Status, "closed"));
                    await tx.CommitAsync();
                });
            }
            catch (ApiException) when (driverBusy)
            {
                // that driver can no longer serve the ride: their offer is gone
                await db.RideBids.Where(b => b.Id == bidId).ExecuteUpdateAsync(s => s.SetProperty(b => b.Status, "closed"));
                await _rt.ToUser(passengerId, "ride:bidExpired", new { tripId = rideId.ToString(), bidId = bidId.ToString() });
                throw;
            }

            _timers.Clear(BidKey(bidId));
            var t = await db.Rides.AsNoTracking().FirstAsync(r => r.Id == rideId);
            await CloseRequest(sp, t, "taken", winner!.DriverProfileId);
            await PushRideUpdate(sp, t);
            await _audit.Write(passengerId, "bid.accepted", "Ride", rideId.ToString(), new { bidId, driver = winner.DriverProfileId, amount = winner.Amount });
            await _audit.Write(null, "trip.fare_locked", "Ride", rideId.ToString(), new { agreedFare = winner.Amount, offered = ride.OfferedFare });
            var driverUser = await db.DriverProfiles.Where(d => d.Id == winner.DriverProfileId).Select(d => d.UserId).FirstAsync();
            await _notify.Notify(driverUser, "ride.offer_accepted", new("Your offer was accepted", "آپ کی پیشکش قبول ہو گئی"),
                new($"Pick up the passenger. Fare: Rs {winner.Amount}.", $"مسافر کو لیں۔ کرایہ: {winner.Amount} روپے۔"), new { tripId = rideId.ToString() });
            return t;
        }

        public async Task DeclineBid(IServiceProvider sp, int passengerId, Guid rideId, Guid bidId)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            await OwnOffersRide(db, passengerId, rideId);
            var bid = await db.RideBids.FirstOrDefaultAsync(b => b.Id == bidId && b.RideId == rideId && b.Status == "open")
                ?? throw ApiException.Conflict("offer_unavailable", "This offer is no longer available");
            bid.Status = "declined";
            await db.SaveChangesAsync();
            _timers.Clear(BidKey(bidId));
            await _audit.Write(passengerId, "bid.declined", "Ride", rideId.ToString(), new { bidId, driver = bid.DriverProfileId, amount = bid.Amount });
            await _rt.ToDriver(bid.DriverProfileId, "ride:bidDeclined", new { tripId = rideId.ToString(), bidId = bidId.ToString() });
        }

        /// <summary>The passenger changes the offer while searching; asked drivers see the new amount.</summary>
        public async Task<Ride> ChangeOffer(IServiceProvider sp, int passengerId, Guid rideId, int amount)
        {
            var db = sp.GetRequiredService<AppDbContext>();
            var ride = await OwnOffersRide(db, passengerId, rideId);
            if (ride.Status != "searching") throw ApiException.Conflict("bad_state", "The fare can only change while looking for a driver");
            if ((ride.OfferMin is int mn && amount < mn) || (ride.OfferMax is int mx && amount > mx))
                throw new ApiException(422, "offer_out_of_range", $"Offer between Rs {ride.OfferMin} and Rs {ride.OfferMax}", new() { ["min"] = $"{ride.OfferMin}", ["max"] = $"{ride.OfferMax}" });
            var counterMax = Math.Max(ride.CounterMax ?? amount, amount);
            var n = await db.Rides.Where(r => r.Id == rideId && r.Status == "searching")
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferedFare, amount).SetProperty(r => r.CounterMax, counterMax));
            if (n == 0) throw ApiException.Conflict("bad_state", "The fare can only change while looking for a driver");
            await _audit.Write(passengerId, "trip.fare_changed", "Ride", rideId.ToString(), new { from = ride.OfferedFare, to = amount });
            var drivers = await db.RideDriverMarks.Where(m => m.RideId == rideId && m.Notified && !m.Declined).Select(m => m.DriverProfileId).ToListAsync();
            foreach (var d in drivers)
                await _rt.ToDriver(d, "ride:requestUpdated", new { tripId = rideId.ToString(), offeredFare = amount, counter = new { min = amount, max = counterMax } });
            return await db.Rides.AsNoTracking().FirstAsync(r => r.Id == rideId);
        }

        // ------------------------------------------------------------------ restart

        /// <summary>After a restart: expire old offers and continue every searching ride.</summary>
        public async Task ResumeAll()
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var now = DateTime.UtcNow;
            await db.RideBids.Where(b => b.Status == "open" && b.ExpiresAt <= now).ExecuteUpdateAsync(s => s.SetProperty(b => b.Status, "expired"));
            await db.Rides.Where(r => r.Status == "searching" && r.BookingMode == "fixed")
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferedToDriverId, (int?)null).SetProperty(r => r.OfferExpiresAt, (DateTime?)null));
            var open = await db.Rides.Where(r => r.Status == "searching").Select(r => r.Id).ToListAsync();
            foreach (var id in open) await Start(id);
        }
    }

    /// <summary>Loads the road network and resumes dispatch when the API starts.</summary>
    public class RideStartup : IHostedService
    {
        private readonly IServiceScopeFactory _scopes;
        private readonly RoadNetwork _network;
        private readonly RideDispatch _dispatch;
        private readonly ILogger<RideStartup> _log;

        public RideStartup(IServiceScopeFactory scopes, RoadNetwork network, RideDispatch dispatch, ILogger<RideStartup> log)
        {
            _scopes = scopes;
            _network = network;
            _dispatch = dispatch;
            _log = log;
        }

        public async Task StartAsync(CancellationToken cancellationToken)
        {
            try
            {
                await _network.LoadAsync();
                using (var scope = _scopes.CreateScope())
                    await scope.ServiceProvider.GetRequiredService<CityService>().SeedDefaults();
                await _dispatch.ResumeAll();
                _log.LogInformation("Ride module ready: {Nodes} places, {Edges} road edges", _network.Graph.NodeCount, _network.Graph.EdgeCount);
            }
            catch (Exception e)
            {
                // the bus booking part of the API must still start if the ride tables aren't there yet
                _log.LogError(e, "Ride module could not start");
            }
        }

        public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
