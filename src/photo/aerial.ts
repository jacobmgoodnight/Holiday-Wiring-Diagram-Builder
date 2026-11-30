/**
 * Measuring from above (pure): roof edges and garden beds traced on a public aerial photo.
 * The lengths are the same maths as the Goodnight Glow CRM's (its packages/shared aerial.ts), so
 * a house measured in either app gets the same feet.
 *
 * From straight above, a level edge (eaves, a ridge) shows its true length. A sloped edge (a
 * gable's rake) shows only its horizontal run, so it is scaled up by the roof pitch:
 * true = run × √(1 + (rise/12)²); 6/12 adds about 12%. A bed is a closed outline: the distance
 * all the way around, and the area inside.
 *
 * The photos: the State of Indiana's (6-inch, CC0) for houses in Indiana, USGS The National Map
 * (public domain, about 1 m a pixel) elsewhere. Both allow measuring on them and keeping the
 * results; Google's terms do not (no tracing their imagery), so Google is not used.
 *
 * These are estimates (a planning aid): imagery is never perfectly straight down.
 */
import type { AerialMeasures, AerialRun } from '../model/types';

export type LatLng = readonly [lat: number, lng: number];

/** Mean Earth radius (IUGG), metres. Over a house, the sphere is within a fraction of a percent. */
const EARTH_RADIUS_M = 6_371_008.8;
export const FEET_PER_METRE = 3.280_839_895;

/** Great-circle distance between two points, metres (haversine). */
export function distanceMetres(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** How much longer a sloped edge is than what you see from above, for a pitch of rise/12. */
export const pitchFactor = (rise: number) => Math.sqrt(1 + (rise / 12) ** 2);

/** The length along the points, metres along the ground. */
export function plannedMetres(points: readonly LatLng[]): number {
  let m = 0;
  for (let i = 1; i < points.length; i++) m += distanceMetres(points[i - 1], points[i]);
  return m;
}

type RunShape = Pick<AerialRun, 'kind' | 'pitch' | 'points'>;

export const isOutline = (run: Pick<AerialRun, 'kind'>) => run.kind === 'outline';

/** A run's estimated true length in feet, rounded; for a bed, the distance all the way around. */
export function runFeet(run: RunShape): number {
  if (isOutline(run)) return Math.round(plannedMetres(run.points.length > 2 ? [...run.points, run.points[0]] : run.points) * FEET_PER_METRE);
  const factor = run.kind === 'sloped' && run.pitch ? pitchFactor(run.pitch) : 1;
  return Math.round(plannedMetres(run.points) * FEET_PER_METRE * factor);
}

/** The area inside a bed outline, square feet, rounded (a flat east/north grid around its middle). */
export function outlineSqFt(points: readonly LatLng[]): number {
  if (points.length < 3) return 0;
  const rad = Math.PI / 180;
  const lat0 = points.reduce((s, p) => s + p[0], 0) / points.length;
  const lng0 = points.reduce((s, p) => s + p[1], 0) / points.length;
  const xy = points.map((p) => [(p[1] - lng0) * rad * EARTH_RADIUS_M * Math.cos(lat0 * rad), (p[0] - lat0) * rad * EARTH_RADIUS_M] as const);
  let twice = 0;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i];
    const b = xy[(i + 1) % xy.length];
    twice += a[0] * b[1] - b[0] * a[1];
  }
  return Math.round((Math.abs(twice) / 2) * FEET_PER_METRE ** 2);
}

/** Roof edges only (level and sloped): the feet of lights along the house. */
export const totalFeet = (runs: readonly RunShape[]) => runs.reduce((s, r) => s + (isOutline(r) ? 0 : runFeet(r)), 0);
/** Garden beds: the distance around all of them. */
export const bedFeet = (runs: readonly RunShape[]) => runs.reduce((s, r) => s + (isOutline(r) ? runFeet(r) : 0), 0);

/** "48 ft" for an edge; "129 ft around" for a bed. */
export const feetText = (r: RunShape) => `${runFeet(r)} ft${isOutline(r) ? ' around' : ''}`;

/** The runs worth giving a photo its scale: roof edges (a bed's outline is not one straight thing). */
export function knownFromAbove(aerial: AerialMeasures | undefined): { name: string; ft: number; note?: string }[] {
  return (aerial?.runs ?? [])
    .filter((r) => !isOutline(r) && runFeet(r) > 0)
    .map((r) => ({ name: r.name, ft: runFeet(r), note: r.kind === 'sloped' ? `sloped, ${r.pitch}/12, from above` : 'level, from above' }));
}

export const newRunId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---- The map: Web Mercator, 256-pixel tiles.

export const TILE = 256;

/** A point's position in world pixels at a zoom (256 × 2^zoom pixels around the world). */
export function project(p: LatLng, zoom: number): [number, number] {
  const size = TILE * 2 ** zoom;
  const s = Math.sin((Math.max(-85.05, Math.min(85.05, p[0])) * Math.PI) / 180);
  return [((p[1] + 180) / 360) * size, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size];
}

/** The point at a world-pixel position at a zoom. */
export function unproject(xy: readonly [number, number], zoom: number): [number, number] {
  const size = TILE * 2 ** zoom;
  const lng = (xy[0] / size) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * xy[1]) / size;
  return [(180 / Math.PI) * Math.atan(Math.sinh(n)), lng];
}

/** Ground metres per screen pixel at a latitude and zoom. */
export const metresPerPixel = (lat: number, zoom: number) => (156_543.033_92 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

const ORIGIN_SHIFT = 20_037_508.342_789_244;

/** A tile's bounds in EPSG:3857 metres: [xmin, ymin, xmax, ymax]. */
export function tileBounds(z: number, x: number, y: number): [number, number, number, number] {
  const size = (2 * ORIGIN_SHIFT) / 2 ** z;
  return [x * size - ORIGIN_SHIFT, ORIGIN_SHIFT - (y + 1) * size, (x + 1) * size - ORIGIN_SHIFT, ORIGIN_SHIFT - y * size];
}

export const INDIANA_IMAGERY = 'https://di-ingov.img.arcgis.com/arcgis/rest/services/DynamicWebMercator/Indiana_Current_Imagery/ImageServer';
export const USGS_IMAGERY = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer';

export type AerialSource = 'in' | 'us';

/**
 * Each source's zooms (the highest it has its own pixels for), name and credit line. `block`:
 * how many tiles across one request covers. Indiana's server draws every picture on request (it
 * has no ready-made tiles), so it gets one 1024-pixel picture per 4 × 4 tiles: a few requests a
 * screen instead of dozens, which is quicker for you and kinder to the State's server.
 */
export const SOURCES: Record<AerialSource, { min: number; max: number; native: number; block: number; name: string; credit: string }> = {
  in: { min: 10, max: 21, native: 21, block: 4, name: 'Indiana (6-inch)', credit: 'Imagery: Indiana Geographic Information Office (CC0)' },
  us: { min: 3, max: 18, native: 16, block: 1, name: 'USGS', credit: 'Imagery: USDA, USGS The National Map' },
};

/**
 * One request's picture, for tile (z, x, y) of the source's own grid: a USGS tile, or for
 * Indiana a 1024-pixel picture of that tile's area (z is then 2 below the zoom it is shown at).
 */
export function tileUrl(source: AerialSource, z: number, x: number, y: number): string {
  if (source === 'us') return `${USGS_IMAGERY}/tile/${z}/${y}/${x}`;
  const bbox = tileBounds(z, x, y).join(',');
  return `${INDIANA_IMAGERY}/exportImage?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=1024,1024&format=jpg&f=image`;
}

/** Inside Indiana's box (a little of its neighbours too: switch to USGS there if it is blank). */
export const inIndiana = (p: LatLng) => p[0] >= 37.77 && p[0] <= 41.77 && p[1] >= -88.1 && p[1] <= -84.78;

/** The source for a spot: Indiana's photos there, USGS elsewhere. */
export const sourceFor = (p: LatLng): AerialSource => (inIndiana(p) ? 'in' : 'us');

/** Where the map starts with nothing to go on: the middle of Indiana. */
export const START: { center: [number, number]; zoom: number } = { center: [39.9, -86.2], zoom: 10 };

// ---- Finding the house from its address: the US Census Bureau's public geocoder.

export const CENSUS_GEOCODER = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress';

/** The Census geocoder's answer → the first match, or null. */
export function parseCensus(body: unknown): { lat: number; lng: number; state?: string; matched?: string } | null {
  const m = (body as { result?: { addressMatches?: { coordinates?: { x?: unknown; y?: unknown }; addressComponents?: { state?: unknown }; matchedAddress?: unknown }[] } })?.result
    ?.addressMatches?.[0];
  const x = m?.coordinates?.x;
  const y = m?.coordinates?.y;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (Math.abs(y) > 90 || Math.abs(x) > 180) return null;
  return {
    lat: y,
    lng: x,
    ...(typeof m?.addressComponents?.state === 'string' ? { state: m.addressComponents.state } : {}),
    ...(typeof m?.matchedAddress === 'string' ? { matched: m.matchedAddress } : {}),
  };
}
