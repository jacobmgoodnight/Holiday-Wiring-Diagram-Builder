import { describe, expect, it } from 'vitest';
import { buildDisplay } from '../outline/build';
import { syncFromModel } from '../outline/sync';
import { copyForNextYear } from '../model/season';
import type { AerialRun } from '../model/types';
import {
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
      { name: 'Front roofline', ft: 98, note: 'level, from above' },
      { name: 'Gable', ft: 37, note: 'sloped, 6/12, from above' },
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

  it('keeps what was measured through outline edits and into next year', () => {
    const d = buildDisplay('O01 Porch\n  L01 C9 roofline run\n', { id: 'x' }).display;
    const withRuns = { ...d, aerial: { center: [LAT, -86] as [number, number], zoom: 20, runs: [eave] } };
    const synced = syncFromModel(withRuns);
    const prev = { display: synced.result.display, text: synced.text, lineNodeIds: synced.result.lineNodeIds };
    const edited = buildDisplay(`${synced.text}  L02 Wreath\n`, { id: 'x', previous: prev }).display;
    expect(edited.aerial?.runs).toEqual([eave]);
    expect(copyForNextYear(edited, 'y').aerial?.runs).toEqual([eave]);
  });
});
