/* AJOREITTI
   Hakee oikean ajoreitin ambulanssilta soittajalle.
   Google-avaimen kanssa käytetään Googlea, muuten OpenStreetMapin reittipalvelua (FOSSGIS / OSRM).
   Jos kumpikaan ei vastaa, käytetään yksinkertaista varareittiä, jotta demo ei koskaan jää jumiin. */
import { varareitti } from './simulaatio.js';
import { GOOGLE_AVAIN } from './asetukset.js';
import { lataaGoogle } from './kartta.js';

async function googlelta(a, b) {
  await lataaGoogle();
  const { Route } = await google.maps.importLibrary('routes');
  const { routes } = await Route.computeRoutes({ origin: { lat: a.lat, lng: a.lng }, destination: { lat: b.lat, lng: b.lng }, travelMode: 'DRIVING', fields: ['path', 'durationMillis'] });
  return { pisteet: routes[0].path.map(p => ({ lat: p.lat, lng: p.lng })), kesto: routes[0].durationMillis / 1000, lahde: 'Google' };
}

/* OPENSTREETMAP-REITTI
   Palvelu on vapaaehtoisten ylläpitämä ja sallii yhden haun sekunnissa.
   Siksi haut laitetaan jonoon ja niiden välissä odotetaan hetki. Paikka pyöristetään noin 10 metriin. */
let jono = Promise.resolve();
function osmlta(a, b) {
  const haku = jono.then(async () => {
    const p = x => `${x.lng.toFixed(4)},${x.lat.toFixed(4)}`;
    const v = await fetch(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${p(a)};${p(b)}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(6000) });
    if (!v.ok) throw new Error('HTTP ' + v.status);
    const r = (await v.json()).routes[0];
    return { pisteet: r.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })), kesto: r.duration, lahde: 'FOSSGIS / OSRM' };
  });
  jono = haku.catch(() => {}).then(() => new Promise(ok => setTimeout(ok, 1100)));
  return haku;
}

export async function haeReitti(a, b) {
  try {
    const r = await (GOOGLE_AVAIN ? googlelta(a, b) : osmlta(a, b));
    if (r.pisteet.length < 2 || !Number.isFinite(r.kesto)) throw new Error('tyhjä reitti');
    return { ...r, kesto: Math.max(60, r.kesto) };
  } catch (e) { console.warn('Reittihaku ei onnistunut, käytetään varareittiä:', e.message); return varareitti(a, b); }
}
