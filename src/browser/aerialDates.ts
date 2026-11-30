/**
 * The date of each photo set's picture at a spot, asked in the browser: the State of Indiana's
 * catalogs (their photo names carry the year) and Esri's date service. Each answer is optional:
 * a set that doesn't cover the spot, or doesn't answer in time, is simply left out.
 */
import {
  type AerialSource,
  ESRI_METADATA,
  type LatLng,
  type PhotoDate,
  esriDate,
  esriIdentifyUrl,
  esriMetadataService,
  indianaCatalogUrl,
  indianaYear,
} from '../photo/aerial';

async function json(url: string, ms = 12_000): Promise<unknown> {
  const ctl = new AbortController();
  const t = window.setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    window.clearTimeout(t);
  }
}

let esriService: Promise<string | undefined> | undefined;

/** The dates found, by set (USGS has none to give). */
export async function photoDates(p: LatLng, sources: AerialSource[]): Promise<Partial<Record<AerialSource, PhotoDate>>> {
  const ask = async (s: AerialSource): Promise<[AerialSource, PhotoDate | undefined]> => {
    try {
      if (s === 'in' || s === 'in24') {
        const year = indianaYear(await json(indianaCatalogUrl(s, p)));
        return [s, year ? { date: String(year), by: 'State of Indiana' } : undefined];
      }
      if (s === 'esri') {
        esriService ??= json(`${ESRI_METADATA}?f=json`).then(esriMetadataService, () => undefined);
        const service = await esriService;
        if (!service) esriService = undefined; // ask again next time
        if (!service) return [s, undefined];
        // Esri's date service is sometimes slow or errs: ask twice.
        const once = () => json(esriIdentifyUrl(service, p)).then(esriDate);
        return [s, (await once().catch(() => undefined)) ?? (await once())];
      }
    } catch {
      // not answering: leave it out
    }
    return [s, undefined];
  };
  return Object.fromEntries((await Promise.all(sources.map(ask))).filter(([, d]) => d)) as Partial<Record<AerialSource, PhotoDate>>;
}
