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
export function knownFromAbove(aerial: AerialMeasures | undefined): { name: string; ft: number; note?: string; via?: string }[] {
  return (aerial?.runs ?? [])
    .filter((r) => !isOutline(r) && runFeet(r) > 0)
    .map((r) => ({ name: r.name, ft: runFeet(r), note: r.kind === 'sloped' ? `sloped, ${r.pitch}/12, from above` : 'level, from above', via: 'from above' }));
}

/** Google Maps, satellite view, at the house when it has been found (Maps URLs: no key needed). */
export function googleMapsUrl(center?: LatLng): string {
  const base = 'https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite';
  return center ? `${base}&center=${center[0].toFixed(6)},${center[1].toFixed(6)}&zoom=20` : base;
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

const INDIANA = 'https://di-ingov.img.arcgis.com/arcgis/rest/services/DynamicWebMercator';
export const USGS_IMAGERY = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer';
export const ESRI_IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
export const ESRI_METADATA = 'https://metadata.maptiles.arcgis.com/arcgis/rest/services';

/**
 * The photo sets. in: the State of Indiana's newest statewide photos (each third of the state is
 * flown every 3 years, so a spot's photo can be up to 3 years old). in24: the 2024 photos some
 * Indiana counties had flown between the State's (3-inch, where they exist). esri: Esri World
 * Imagery (satellite and aerial, often the newest in growing suburbs; Plug & Glow only). us: USGS
 * (coarse, older).
 */
export type AerialSource = 'in' | 'in24' | 'esri' | 'us';

/**
 * Each set's zooms (the highest it has its own pixels for), names and credit line. `block`: how
 * many tiles across one request covers. Indiana's server draws every picture on request (it has
 * no ready-made tiles), so it gets one 1024-pixel picture per 4 × 4 tiles: a few requests a screen
 * instead of dozens, which is quicker for you and kinder to the State's server.
 */
export const SOURCES: Record<AerialSource, { min: number; max: number; native: number; block: number; name: string; detail: string; credit: string; service?: string }> = {
  in: {
    min: 10,
    max: 21,
    native: 21,
    block: 4,
    name: 'Indiana',
    detail: '3 to 6 inch',
    credit: 'Imagery: Indiana Geographic Information Office (CC0)',
    service: 'Indiana_Current_Imagery',
  },
  in24: {
    min: 10,
    max: 21,
    native: 21,
    block: 4,
    name: 'Indiana counties 2024',
    detail: '3 inch',
    credit: 'Imagery: Indiana Geographic Information Office, county collection 2024 (CC0)',
    service: 'Indiana_County_Collect_2024_Imagery',
  },
  esri: { min: 3, max: 21, native: 19, block: 1, name: 'Esri', detail: 'about 1 ft', credit: 'Imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community' },
  us: { min: 3, max: 18, native: 16, block: 1, name: 'USGS', detail: 'rough', credit: 'Imagery: USDA, USGS The National Map' },
};

/**
 * The zoom to look at a house in a set: close, but no closer than its pictures are sharp (Esri's
 * satellite photos are about a foot a pixel, so one step out from Indiana's 3 to 6 inch).
 */
export const houseZoom = (s: AerialSource) => Math.min(SOURCES[s].max, Math.max(SOURCES[s].native, 18), 20);

/** The sets a host offers, in the order they are listed. */
export const sourceList = (esri: boolean): AerialSource[] => (esri ? ['esri', 'in', 'in24', 'us'] : ['in', 'in24', 'us']);

/**
 * One request's picture, for tile (z, x, y) of the set's own grid: a USGS or Esri tile, or for
 * Indiana a 1024-pixel picture of that tile's area (z is then 2 below the zoom it is shown at).
 */
export function tileUrl(source: AerialSource, z: number, x: number, y: number): string {
  if (source === 'us') return `${USGS_IMAGERY}/tile/${z}/${y}/${x}`;
  if (source === 'esri') return `${ESRI_IMAGERY}/tile/${z}/${y}/${x}`;
  const bbox = tileBounds(z, x, y).join(',');
  return `${INDIANA}/${SOURCES[source].service}/ImageServer/exportImage?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=1024,1024&format=jpg&f=image`;
}

// ---- A view from above as a photo (D90): for the largest properties only.

/** Sets whose photos may be kept as a photo in a plan: the State's (CC0) and USGS (public domain). Esri's may only be traced. */
export const canKeep = (s: AerialSource) => s !== 'esri';

/** The largest side of a photo made from above, pixels (the same as a photo added from the camera). */
export const SNAPSHOT_MAX = 2048;

/** At most this many requests for one photo from above (Indiana: one picture per 4 × 4 tiles). */
export const SNAPSHOT_MAX_TILES = 100;

export interface SnapshotPlan {
  /** The photo's size, pixels. */
  width: number;
  height: number;
  /** Feet of ground per photo pixel, across its middle (over a property, Web Mercator's scale hardly changes). */
  feetPerPx: number;
  /** The pictures to draw, in photo pixels. */
  tiles: { url: string; left: number; top: number; size: number }[];
}

/**
 * The view a map shows (`w` × `h` screen pixels at `zoom`, around `center`) as a photo from above:
 * as sharp as the set's own pixels allow, no smaller than on screen and at most SNAPSHOT_MAX on
 * its longer side; which pictures to draw where, and its scale. Undefined when it would take too
 * many pictures (zoomed far out) or the map has no size yet.
 */
export function snapshotPlan(source: AerialSource, center: LatLng, zoom: number, w: number, h: number): SnapshotPlan | undefined {
  if (w < 1 || h < 1) return undefined;
  const spec = SOURCES[source];
  const f = Math.min(SNAPSHOT_MAX / Math.max(w, h), Math.max(1, 2 ** (spec.native - zoom)));
  const width = Math.round(w * f);
  const height = Math.round(h * f);
  const z = zoom + Math.log2(f);
  const off = Math.log2(spec.block);
  const tz = Math.max(spec.min, Math.min(spec.native, Math.round(z))) - off;
  const k = 2 ** (z - tz);
  const ct = project(center, tz);
  const n = 2 ** tz;
  const x0 = Math.floor((ct[0] - width / 2 / k) / TILE);
  const x1 = Math.floor((ct[0] + width / 2 / k) / TILE);
  const y0 = Math.max(0, Math.floor((ct[1] - height / 2 / k) / TILE));
  const y1 = Math.min(n - 1, Math.floor((ct[1] + height / 2 / k) / TILE));
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > SNAPSHOT_MAX_TILES) return undefined;
  const tiles: SnapshotPlan['tiles'] = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      tiles.push({ url: tileUrl(source, tz, ((x % n) + n) % n, y), left: (x * TILE - ct[0]) * k + width / 2, top: (y * TILE - ct[1]) * k + height / 2, size: TILE * k });
  // The scale: the ground across the photo's middle, by the same distance maths as the runs
  // measured on the map, so a length drawn on the photo matches one measured there.
  const cz = project(center, z);
  const across = distanceMetres(unproject([cz[0] - width / 2, cz[1]], z), unproject([cz[0] + width / 2, cz[1]], z));
  return { width, height, feetPerPx: (across * FEET_PER_METRE) / width, tiles };
}

/** Asking an Indiana set which of its photos cover a spot (their names carry the year). */
export const indianaCatalogUrl = (source: AerialSource, p: LatLng) =>
  `${INDIANA}/${SOURCES[source].service}/ImageServer/query?where=Category%3D1&geometry=${encodeURIComponent(
    JSON.stringify({ x: p[1], y: p[0], spatialReference: { wkid: 4326 } }),
  )}&geometryType=esriGeometryPoint&spatialRel=esriSpatialRelIntersects&outFields=Name&returnGeometry=false&f=json`;

/** The newest year among an Indiana catalog's photo names ("in2022_02971650_06", "IN2024_…"). */
export function indianaYear(body: unknown): number | undefined {
  const names = ((body as { features?: { attributes?: { Name?: unknown } }[] })?.features ?? []).map((f) => f.attributes?.Name);
  const years = names.flatMap((n) => (typeof n === 'string' ? [...n.matchAll(/(?:^|[^0-9])(20[0-9]{2})(?:[^0-9]|$)/g)].map((m) => Number(m[1])) : []));
  return years.length ? Math.max(...years) : undefined;
}

/** The newest of Esri's date services ("World_Imagery_Metadata_2026_r11"), from its list. */
export function esriMetadataService(body: unknown): string | undefined {
  const names = ((body as { services?: { name?: unknown }[] })?.services ?? []).map((s) => s.name).filter((n): n is string => typeof n === 'string');
  const ok = names
    .map((n) => ({ n, m: /^World_Imagery_Metadata_(\d{4})_r(\d+)$/.exec(n) }))
    .filter((x) => x.m)
    .sort((a, b) => Number(b.m![1]) - Number(a.m![1]) || Number(b.m![2]) - Number(a.m![2]));
  return ok[0]?.n;
}

/** Asking Esri's date service about a spot (its finest layer with a photo there answers first). */
export const esriIdentifyUrl = (service: string, p: LatLng) => {
  const d = 0.005;
  return `${ESRI_METADATA}/${service}/MapServer/identify?geometry=${p[1]},${p[0]}&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=0&mapExtent=${p[1] - d},${p[0] - d},${p[1] + d},${p[0] + d}&imageDisplay=800,800,96&returnGeometry=false&f=json`;
};

/** A photo's date at a spot: "2025-07" (or a year), and what took it. */
export interface PhotoDate {
  /** "2025-07-29" style, or just a year ("2022"). */
  date: string;
  /** Who flew it, when known ("Vantor", "IGIO"). */
  by?: string;
}

/** Esri's answer → the date of its photo there. */
export function esriDate(body: unknown): PhotoDate | undefined {
  const a = (body as { results?: { attributes?: Record<string, unknown> }[] })?.results?.[0]?.attributes;
  const raw = typeof a?.SRC_DATE === 'string' || typeof a?.SRC_DATE === 'number' ? String(a.SRC_DATE) : '';
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
  if (!m) return undefined;
  const by = typeof a?.NICE_DESC === 'string' && a.NICE_DESC ? a.NICE_DESC : undefined;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, ...(by ? { by } : {}) };
}

/** "July 2025", or "2022". */
export function dateText(d: PhotoDate | undefined): string {
  if (!d) return '';
  const [y, m] = d.date.split('-');
  if (!m) return y;
  return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m) - 1]} ${y}`;
}

/** The newest set with a photo of the spot (by date; the finer set when they tie). */
export function newestSource(dates: Partial<Record<AerialSource, PhotoDate>>, order: AerialSource[]): AerialSource | undefined {
  let best: AerialSource | undefined;
  for (const s of order) {
    const d = dates[s];
    if (!d) continue;
    if (!best || d.date.slice(0, 4) > dates[best]!.date.slice(0, 4) || (d.date.slice(0, 4) === dates[best]!.date.slice(0, 4) && SOURCES[s].native > SOURCES[best].native)) best = s;
  }
  return best;
}

/** A photo this many years old (or older) may be missing newer houses. */
export const OLD_YEARS = 2;

/**
 * The set to show the house on: the newest dated photo; Esri when its date couldn't be read but
 * the State's photo is old (Esri's is usually at least as new: it reuses the State's where that
 * is the newest).
 */
export function pickSource(dates: Partial<Record<AerialSource, PhotoDate>>, order: AerialSource[], year: number): AerialSource | undefined {
  const best = newestSource(dates, order);
  if (order.includes('esri') && !dates.esri && (!best || year - Number(dates[best]!.date.slice(0, 4)) >= OLD_YEARS)) return 'esri';
  return best;
}

/** Inside Indiana's box (a little of its neighbours too). */
export const inIndiana = (p: LatLng) => p[0] >= 37.77 && p[0] <= 41.77 && p[1] >= -88.1 && p[1] <= -84.78;

/** The set to start with before the dates are in: Indiana's photos there, USGS elsewhere. */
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
