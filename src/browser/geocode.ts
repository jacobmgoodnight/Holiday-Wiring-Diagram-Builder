/**
 * Finding the house from its street address, in the browser: the US Census Bureau's public
 * geocoder (no account, no key). Only the address typed is sent.
 *
 * The geocoder doesn't let web pages read its JSON directly (no CORS), but it answers as a
 * script ("JSONP"). That script runs in a sandboxed frame with no access to this app's storage
 * (an opaque origin: no plans, photos or settings), and only the coordinates come back, checked,
 * through postMessage.
 */
import { CENSUS_GEOCODER, parseCensus } from '../photo/aerial';

export type Found = NonNullable<ReturnType<typeof parseCensus>>;

/** The first match for an address, or null when there is none; throws when the lookup is unreachable. */
export function lookUpAddress(address: string, timeoutMs = 15_000): Promise<Found | null> {
  return new Promise((resolve, reject) => {
    const url = `${CENSUS_GEOCODER}?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&format=jsonp&callback=found`;
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.display = 'none';
    frame.srcdoc =
      '<!doctype html><script>function found(d){parent.postMessage({censusLookup:d},"*")}</script>' +
      `<script src="${url.replace(/&/g, '&amp;')}" onerror="parent.postMessage({censusFailed:true},'*')"></script>`;
    let timer = 0;
    const finish = (then: () => void) => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
      frame.remove();
      then();
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow) return;
      const data = e.data as { censusLookup?: unknown; censusFailed?: boolean } | null;
      if (data?.censusFailed) finish(() => reject(new Error('The address lookup is not answering right now. Try again in a minute.')));
      else finish(() => resolve(parseCensus(data?.censusLookup)));
    };
    window.addEventListener('message', onMessage);
    timer = window.setTimeout(() => finish(() => reject(new Error('The address lookup took too long. Try again, or move the map yourself.'))), timeoutMs);
    document.body.appendChild(frame);
  });
}

/** Where this phone or computer is (stays on the device), when you are at the house. */
export function whereAmI(): Promise<[number, number]> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This browser cannot tell where you are.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.latitude, p.coords.longitude]),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED ? 'Location is turned off for this site.' : 'Could not tell where you are.')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}
