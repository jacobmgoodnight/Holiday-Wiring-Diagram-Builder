import { describe, expect, it } from 'vitest';
import { buildDisplay } from '../outline/build';
import { syncFromModel } from '../outline/sync';
import { copyForNextYear } from '../model/season';
import type { AerialRun } from '../model/types';
import {
  canKeep,
  metresPerPixel,
  snapshotPlan,
  SNAPSHOT_MAX,
  dateText,
  esriDate,
  esriIdentifyUrl,
  esriMetadataService,
  indianaCatalogUrl,
  indianaYear,
  newestSource,
  pickSource,
  houseZoom,
  googleMapsUrl,
  sourceList,
  bedFeet,
  distanceMetres,
  knownFromAbove,
  outlineSqFt,
  parseCensus,
  pitchFactor,
  project,
  runFeet,
  sourceFor,
  tileBounds,
  tileUrl,
  totalFeet,
  unproject,
} from './aerial';

// About 10 m east-west and north-south near 40° N.
const LAT = 40;
const dLat = 10 / 111_195; // 10 m of latitude
const dLng = 10 / (111_195 * Math.cos((LAT * Math.PI) / 180)); // 10 m of longitude here

const eave: AerialRun = { id: 'a', name: 'Front roofline', kind: 'level', points: [[LAT, -86], [LAT, -86 + 3 * dLng]] }; // 30 m
const rake: AerialRun = { id: 'b', name: 'Gable', kind: 'sloped', pitch: 6, points: [[LAT, -86], [LAT + dLat, -86]] }; // 10 m from above
const bed: AerialRun = {
  id: 'c',
  name: 'Front bed',
  kind: 'outline',
  points: [[LAT, -86], [LAT, -86 + dLng], [LAT + dLat, -86 + dLng], [LAT + dLat, -86]],
};

describe('measuring from above', () => {
  it('measures level edges true, scales sloped ones by the pitch, and goes around beds', () => {
    expect(distanceMetres(eave.points[0], eave.points[1])).toBeCloseTo(30, 0);
    expect(runFeet(eave)).toBe(98); // 30 m
    expect(pitchFactor(6)).toBeCloseTo(1.118, 3);
    expect(runFeet(rake)).toBe(Math.round(10 * 3.2808399 * 1.118)); // 37 ft, not 33
    expect(runFeet(bed)).toBe(131); // 40 m around
    expect(outlineSqFt(bed.points)).toBeCloseTo(1076, -1); // 100 m²
    expect(totalFeet([eave, rake, bed])).toBe(98 + 37);
    expect(bedFeet([eave, rake, bed])).toBe(131);
  });

  it('offers roof edges (not beds) as known lengths for a photo', () => {
    expect(knownFromAbove({ runs: [eave, rake, bed] })).toEqual([
      { name: 'Front roofline', ft: 98, note: 'level, from above', via: 'from above' },
      { name: 'Gable', ft: 37, note: 'sloped, 6/12, from above', via: 'from above' },
    ]);
    expect(knownFromAbove(undefined)).toEqual([]);
  });

  it('projects to the map and back, and names the tiles', () => {
    const p: [number, number] = [39.768, -86.158];
    const xy = project(p, 19);
    const back = unproject(xy, 19);
    expect(back[0]).toBeCloseTo(p[0], 9);
    expect(back[1]).toBeCloseTo(p[1], 9);
    expect(project([0, 0], 0)).toEqual([128, 128]);
    expect(tileBounds(1, 0, 0)).toEqual([-20037508.342789244, 0, 0, 20037508.342789244]);
    expect(tileUrl('us', 16, 17000, 24000)).toBe('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/16/24000/17000');
    expect(tileUrl('in', 1, 0, 0)).toContain('exportImage?bbox=-20037508.342789244,0,0,20037508.342789244&bboxSR=3857&imageSR=3857&size=1024,1024');
    expect(sourceFor([39.768, -86.158])).toBe('in'); // Indianapolis
    expect(sourceFor([38.845, -76.928])).toBe('us'); // Maryland
  });

  it('reads the first match from the Census geocoder, and nothing from anything else', () => {
    const body = {
      result: {
        addressMatches: [{ matchedAddress: '4600 SILVER HILL RD, WASHINGTON, DC, 20233', coordinates: { x: -76.928, y: 38.845 }, addressComponents: { state: 'DC' } }],
      },
    };
    expect(parseCensus(body)).toEqual({ lat: 38.845, lng: -76.928, state: 'DC', matched: '4600 SILVER HILL RD, WASHINGTON, DC, 20233' });
    expect(parseCensus({ result: { addressMatches: [] } })).toBeNull();
    expect(parseCensus({ result: { addressMatches: [{ coordinates: { x: 'a', y: 2 } }] } })).toBeNull();
    expect(parseCensus(null)).toBeNull();
  });

  it('reads how old each photo of a spot is, and picks the newest', () => {
    const names = (...n: string[]) => ({ features: n.map((Name) => ({ attributes: { Name } })) });
    expect(indianaYear(names('in2022_02971650_06'))).toBe(2022);
    expect(indianaYear(names('in2025_27621705_3in', 'in2022_02751705_06'))).toBe(2025);
    expect(indianaYear(names('IN2024_02761705_03', 'County_Collect_2024_SPE_03in'))).toBe(2024);
    expect(indianaYear(names())).toBeUndefined();
    expect(indianaCatalogUrl('in24', [39.8, -85.9])).toContain('Indiana_County_Collect_2024_Imagery/ImageServer/query?where=Category%3D1&geometry=');
    expect(
      esriMetadataService({
        services: [{ name: 'World_Imagery_Metadata_2025_r20' }, { name: 'World_Imagery_Metadata_2026_r11' }, { name: 'World_Imagery_Metadata_2026_r05' }, { name: 'Other' }],
      }),
    ).toBe('World_Imagery_Metadata_2026_r11');
    expect(esriIdentifyUrl('M', [39.8, -85.9])).toContain('/M/MapServer/identify?geometry=-85.9,39.8&');
    const vantor = esriDate({ results: [{ attributes: { SRC_DATE: '20250729', NICE_DESC: 'Vantor' } }] });
    expect(vantor).toEqual({ date: '2025-07-29', by: 'Vantor' });
    expect(dateText(vantor)).toBe('July 2025');
    expect(dateText({ date: '2022' })).toBe('2022');
    expect(esriDate({ results: [] })).toBeUndefined();
    const order = sourceList(true);
    expect(order).toEqual(['esri', 'in', 'in24', 'us']);
    expect(sourceList(false)).toEqual(['in', 'in24', 'us']);
    // A 2022 State photo and a 2025 satellite photo: the satellite one.
    expect(newestSource({ in: { date: '2022' }, esri: vantor }, order)).toBe('esri');
    // The same year: the sharper photo (the State's 3-inch).
    expect(newestSource({ in: { date: '2025' }, esri: { date: '2025-02-01' } }, order)).toBe('in');
    expect(newestSource({ in: { date: '2022' }, in24: { date: '2024' } }, sourceList(false))).toBe('in24');
    expect(newestSource({}, order)).toBeUndefined();
    // Esri's date couldn't be read: Esri when the State's photo is old, the State's when it is recent.
    expect(pickSource({ in: { date: '2022' } }, order, 2026)).toBe('esri');
    expect(pickSource({ in: { date: '2025' } }, order, 2026)).toBe('in');
    expect(pickSource({}, order, 2026)).toBe('esri');
    expect(pickSource({ in: { date: '2022' } }, sourceList(false), 2026)).toBe('in');
    expect([houseZoom('in'), houseZoom('in24'), houseZoom('esri'), houseZoom('us')]).toEqual([20, 20, 19, 18]);
    expect(googleMapsUrl()).toBe('https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite');
    expect(googleMapsUrl([39.8, -85.9])).toBe('https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite&center=39.800000,-85.900000&zoom=20');
  });

  it('keeps what was measured through outline edits and into next year', () => {
    const d = buildDisplay('O01 Porch\n  L01 C9 roofline run\n', { id: 'x' }).display;
    const withRuns = { ...d, aerial: { center: [LAT, -86] as [number, number], zoom: 20, runs: [eave] }, lengths: [{ name: 'Front eave', ft: 42 }] };
    const synced = syncFromModel(withRuns);
    const prev = { display: synced.result.display, text: synced.text, lineNodeIds: synced.result.lineNodeIds };
    const edited = buildDisplay(`${synced.text}  L02 Wreath\n`, { id: 'x', previous: prev }).display;
    expect(edited.aerial?.runs).toEqual([eave]);
    expect(edited.lengths).toEqual([{ name: 'Front eave', ft: 42 }]);
    expect(copyForNextYear(edited, 'y').aerial?.runs).toEqual([eave]);
    expect(copyForNextYear(edited, 'y').lengths).toEqual([{ name: 'Front eave', ft: 42 }]);
  });
});

describe('a view from above as a photo (D90)', () => {
  const center: [number, number] = [39.8, -85.9];
  const covers = (p: NonNullable<ReturnType<typeof snapshotPlan>>) => {
    expect(Math.min(...p.tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.min(...p.tiles.map((t) => t.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...p.tiles.map((t) => t.left + t.size))).toBeGreaterThanOrEqual(p.width);
    expect(Math.max(...p.tiles.map((t) => t.top + t.size))).toBeGreaterThanOrEqual(p.height);
  };

  it("is as sharp as Indiana's photos allow, with their scale", () => {
    // 400 × 300 on screen at zoom 20: twice as many pixels (Indiana has its own to zoom 21).
    const p = snapshotPlan('in', center, 20, 400, 300)!;
    expect([p.width, p.height]).toEqual([800, 600]);
    expect(p.feetPerPx / (metresPerPixel(39.8, 21) * 3.280_839_895)).toBeCloseTo(1, 2); // about 2.3 inches a pixel
    // The ground across the photo is its width in feet (Web Mercator near the house).
    const z = 21;
    const mid = project(center, z);
    const across = distanceMetres(unproject([mid[0] - 400, mid[1]], z), unproject([mid[0] + 400, mid[1]], z)) * 3.280_839_895;
    expect(across / (p.width * p.feetPerPx)).toBeCloseTo(1, 6);
    // Indiana's 1024-pixel pictures, one per 4 × 4 tiles: a few requests.
    expect(p.tiles.length).toBeLessThanOrEqual(4);
    expect(p.tiles[0].size).toBe(1024);
    expect(p.tiles[0].url).toContain('/Indiana_Current_Imagery/ImageServer/exportImage?bbox=');
    covers(p);
  });

  it('is never smaller than on screen, nor bigger than a camera photo', () => {
    // USGS has its own pixels only to zoom 16: at 18 the photo is the screen's size.
    const us = snapshotPlan('us', center, 18, 390, 420)!;
    expect([us.width, us.height]).toEqual([390, 420]);
    expect(us.tiles[0].url).toMatch(/USGSImageryOnly\/MapServer\/tile\/16\//);
    covers(us);
    const big = snapshotPlan('in', center, 19, 1600, 900)!;
    expect(Math.max(big.width, big.height)).toBe(SNAPSHOT_MAX);
    covers(big);
    // A huge screen is shrunk to fit.
    const huge = snapshotPlan('in', center, 20, 4000, 2000)!;
    expect([huge.width, huge.height]).toEqual([SNAPSHOT_MAX, SNAPSHOT_MAX / 2]);
  });

  it("keeps the State's and USGS photos, not Esri's (tracing only); not before the map has a size", () => {
    expect(canKeep('in')).toBe(true);
    expect(canKeep('in24')).toBe(true);
    expect(canKeep('us')).toBe(true);
    expect(canKeep('esri')).toBe(false);
    expect(snapshotPlan('in', center, 20, 0, 300)).toBeUndefined();
  });
});

