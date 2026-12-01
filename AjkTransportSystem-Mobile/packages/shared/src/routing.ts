import type { RideCategory, RouteOptimize, Terrain, VerificationStatus } from './enums';
import type { Bilingual, LatLng } from './types';

// ------------------------------------------------------------- road graph

export type PlaceKind =
  | 'city'
  | 'town'
  | 'local'
  | 'junction'
  | 'hospital'
  | 'education'
  | 'tourist'
  | 'adda';

/** A graph node: a town, chowk, adda, hospital... */
export interface PlaceNode extends LatLng {
  id: string;
  name: Bilingual;
  district: string;
  kind: PlaceKind;
}

/** A graph edge: a piece of road between two places. */
export interface RoadSegment {
  id: string;
  from: string;
  to: string;
  road: string;
  terrain: Terrain;
  /** road length; when omitted it is estimated from the coordinates */
  distanceKm?: number;
  /** average speed override for this segment */
  avgSpeedKmh?: number;
  oneWay?: boolean;
  status?: 'open' | 'closed';
  closedReason?: string;
}

// ------------------------------------------------------------- routing results

export interface RouteLeg {
  from: string;
  to: string;
  road: string;
  terrain: Terrain;
  km: number;
  minutes: number;
  /** measured = entered by admin, estimated = from coordinates, access = pickup/drop-off link */
  source: 'measured' | 'estimated' | 'access';
}

export interface DijkstraStats {
  /** nodes taken off the heap and finalised */
  visited: number;
  /** successful distance improvements */
  relaxed: number;
  /** edges examined */
  edgesScanned: number;
  heapPushes: number;
  ms: number;
}

export type TraceStep =
  | { kind: 'visit'; node: string; dist: number }
  | { kind: 'relax'; from: string; to: string; dist: number };

export interface RoutePlan {
  optimize: RouteOptimize;
  distanceKm: number;
  durationMin: number;
  /** share of the distance on hill/mountain roads, 0..1 */
  hillShare: number;
  /** true if any segment length is estimated rather than measured */
  approximate: boolean;
  /** graph nodes on the path, in order (excludes the pickup/drop-off points) */
  via: { id: string; name: Bilingual }[];
  roads: string[];
  legs: RouteLeg[];
  path: LatLng[];
  stats: DijkstraStats & { graphNodes: number; graphEdges: number };
  trace?: TraceStep[];
}

// ------------------------------------------------------------- driver matching

export interface DriverSnapshot {
  id: string;
  name?: string;
  category: RideCategory;
  verificationStatus: VerificationStatus;
  isActive: boolean;
  isOnline: boolean;
  isBusy: boolean;
  location: LatLng;
  /** epoch ms of the last GPS ping */
  lastLocationAt: number;
  rating: number;
  /** epoch ms; undefined = has not done a trip this session */
  lastTripEndedAt?: number;
}

export type ExclusionReason =
  | 'not_verified'
  | 'inactive'
  | 'offline'
  | 'busy'
  | 'wrong_category'
  | 'stale_gps'
  | 'declined'
  | 'out_of_range'
  | 'no_road';

export interface ScoredDriver {
  driverId: string;
  name?: string;
  airKm: number;
  roadKm: number;
  roadEtaMin: number;
  rating: number;
  idleMin: number;
  /** score parts, so the Dispatch Lab can show why a driver ranked where it did */
  parts: { eta: number; ratingPenalty: number; idleBonus: number };
  score: number;
}

export interface MatchResult {
  ringKm: number | null;
  ranked: ScoredDriver[];
  /** in range but beyond the top N that get a road ETA; offered later if needed */
  reserve: { driverId: string; airKm: number }[];
  excluded: { driverId: string; reason: ExclusionReason }[];
  ms: number;
}
