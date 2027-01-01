/* KARTTA
   Muu koodi kertoo, mitä kartalla on (merkit, reitti, rajaus), ja tämä tiedosto piirtää sen.
   Piirtäjiä on kolme: Google Maps (jos avain on), MapLibre + OpenStreetMap (oletus)
   ja yksinkertainen varakartta, jos netti tai grafiikka ei toimi. */
import { GOOGLE_AVAIN, GOOGLE_KARTTATUNNUS } from './asetukset.js';

/* MERKIT
   Merkki on tavallinen HTML-elementti, jonka ulkonäkö tulee tyyli.css-tiedostosta (luokat .merkki). */
function teeMerkki(m) {
  const e = document.createElement('div'); e.className = 'merkki ' + m.tyyppi; e.title = m.teksti;
  if (m.tyyppi !== 'oma') e.innerHTML = `<svg aria-hidden="true"><use href="#i-${m.tyyppi === 'auto' ? 'auto' : 'koti'}"/></svg>`;
  if (m.nimi) { const n = document.createElement('span'); n.textContent = m.nimi; e.append(n); }
  return e;
}

/* GOOGLEN LATAUS: vain kerran, vaikka karttoja on kaksi. Väärä avain vaihtaa kaikki kartat varalle. */
let lataus; const googleKartat = new Set();
export function lataaGoogle() {
  window.gm_authFailure = () => [...googleKartat].forEach(k => k.seuraava());
  return lataus ??= new Promise((ok, ei) => {
    window.__karttaValmis = ok; const s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({ key: GOOGLE_AVAIN, loading: 'async', callback: '__karttaValmis', v: 'weekly', language: 'fi', region: 'FI' });
    s.onerror = () => ei(new Error('Google Maps ei latautunut')); document.head.append(s);
  });
}

/* YHTEINEN MERKKIEN HOITO
   Siirtää olemassa olevia merkkejä eikä luo niitä uudelleen joka kerta. */
function merkkienHoitaja(luo, siirra, poista) {
  const omat = new Map();
  return merkit => {
    for (const [id, m] of merkit) omat.has(id) ? siirra(omat.get(id), m) : omat.set(id, luo(m));
    for (const [id, o] of omat) if (!merkit.has(id)) { poista(o); omat.delete(id); }
  };
}

/* PIIRTÄJÄ 1: GOOGLE MAPS */
async function googlella(el, tila) {
  await lataaGoogle();
  const { Map: GMap, Polyline } = await google.maps.importLibrary('maps'), { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
  el.style.bottom = 'var(--peitto, 0px)'; // Googlen logo ei saa jäädä paneelin alle
  const k = new GMap(el, { center: tila.keskus, zoom: 14, mapId: GOOGLE_KARTTATUNNUS, colorScheme: tila.tumma ? 'DARK' : 'LIGHT', disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy' });
  const viiva = new Polyline({ map: k, strokeColor: tila.vari, strokeWeight: 5 });
  k.addListener('click', e => tila.klikki?.({ lat: e.latLng.lat(), lng: e.latLng.lng() }));
  const hoida = merkkienHoitaja(m => new AdvancedMarkerElement({ map: k, position: { lat: m.lat, lng: m.lng }, content: teeMerkki(m), title: m.teksti }), (o, m) => o.position = { lat: m.lat, lng: m.lng }, o => o.map = null);
  return { merkit: hoida, reitti: p => viiva.setPath(p), rajaa(p, r) { const b = new google.maps.LatLngBounds(); p.forEach(x => b.extend(x)); k.fitBounds(b, { top: r.yla, bottom: r.ala - r.peitto, left: r.vasen, right: r.oikea }); if (p.length === 1) k.setZoom(15); } };
}

/* PIIRTÄJÄ 2: MAPLIBRE + OPENFREEMAP
   Ilmainen OpenStreetMap-kartta, joka ei vaadi avainta. */
function maplibrella(el, tila) {
  return new Promise((ok, ei) => {
    const k = new maplibregl.Map({ container: el, style: `https://tiles.openfreemap.org/styles/${tila.tumma ? 'dark' : 'positron'}`, center: tila.keskus, zoom: 13.5, attributionControl: false, pitchWithRotate: false, dragRotate: false });
    // OpenStreetMapin tekijämerkinnän on näyttävä, joten se on yläkulmassa eikä paneelin alla.
    k.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-left');
    const raja = setTimeout(() => ei(new Error('Kartta ei latautunut ajoissa')), 12000);
    let valmis = false;
    k.on('error', e => { if (!valmis) { clearTimeout(raja); k.remove(); ei(e.error ?? new Error('Karttavirhe')); } });
    k.on('click', e => tila.klikki?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    k.once('style.load', () => {
      valmis = true; clearTimeout(raja);
      const data = p => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: p.map(x => [x.lng, x.lat]) } });
      k.addSource('reitti', { type: 'geojson', data: data([]) });
      k.addLayer({ id: 'reitti', type: 'line', source: 'reitti', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': tila.vari, 'line-width': 5 } });
      const hoida = merkkienHoitaja(m => new maplibregl.Marker({ element: teeMerkki(m) }).setLngLat([m.lng, m.lat]).addTo(k), (o, m) => o.setLngLat([m.lng, m.lat]), o => o.remove());
      ok({ merkit: hoida, reitti: p => k.getSource('reitti').setData(data(p)), rajaa(p, r) {
        const b = new maplibregl.LngLatBounds(); p.forEach(x => b.extend([x.lng, x.lat]));
        k.fitBounds(b, { padding: { top: r.yla, bottom: r.ala, left: r.vasen, right: r.oikea }, maxZoom: 15, duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 700 });
      } });
    });
  });
}

/* PIIRTÄJÄ 3: VARAKARTTA
   Ruudukko ilman katuja. Näyttää suunnat ja etäisyydet oikein. */
function varakartta(el, tila) {
  el.innerHTML = '<div class="vara"><svg><polyline fill="none" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/></svg><p>Katukartta ei ole nyt saatavilla</p></div>';
  const pohja = el.firstChild, viiva = pohja.querySelector('polyline'); viiva.style.stroke = tila.vari;
  let n = { lat: tila.keskus.lat, lng: tila.keskus.lng, k: 9000, x: 200, y: 200 }, reitti = [], merkit = new Map();
  const cos = Math.cos(tila.keskus.lat * Math.PI / 180), X = p => n.x + (p.lng - n.lng) * cos * n.k, Y = p => n.y - (p.lat - n.lat) * n.k;
  const sijoita = (e, m) => { e.style.cssText = `position:absolute;left:${X(m)}px;top:${Y(m)}px;translate:-50% -50%`; return e; };
  const hoida = merkkienHoitaja(m => { const e = sijoita(teeMerkki(m), m); pohja.append(e); return e; }, sijoita, e => e.remove());
  const piirra = () => { viiva.setAttribute('points', reitti.map(p => X(p) + ',' + Y(p)).join(' ')); hoida(merkit); };
  pohja.onclick = e => { const r = el.getBoundingClientRect(); tila.klikki?.({ lat: n.lat - (e.clientY - r.top - n.y) / n.k, lng: n.lng + (e.clientX - r.left - n.x) / n.k / cos }); };
  return { merkit: m => { merkit = m; hoida(m); }, reitti: p => { reitti = p; piirra(); }, rajaa(p, r) {
    const la = p.map(x => x.lat), ln = p.map(x => x.lng), A = [Math.min(...la), Math.max(...la)], B = [Math.min(...ln), Math.max(...ln)], w = el.clientWidth - r.vasen - r.oikea, h = el.clientHeight - r.yla - r.ala;
    n = { lat: (A[0] + A[1]) / 2, lng: (B[0] + B[1]) / 2, x: r.vasen + w / 2, y: r.yla + h / 2, k: Math.max(500, Math.min(h / Math.max(A[1] - A[0], .008), w / Math.max((B[1] - B[0]) * cos, .008))) }; piirra();
  } };
}

/* KARTAN KÄYTTÖ
   luoKartta(elementti, { keskus, tumma, vari }) palauttaa olion, jolla karttaa ohjataan.
   Jos piirtäjä ei käynnisty, siirrytään automaattisesti seuraavaan. */
export function luoKartta(el, { keskus, tumma = false, vari }) {
  const tila = { keskus, tumma, vari, klikki: null }, merkit = new Map();
  let reitti = [], rajat = null, piirtaja = null, kierros = 0;
  const jono = [...(GOOGLE_AVAIN ? [googlella] : []), maplibrella, varakartta];
  const rajaaNyt = () => { if (piirtaja && rajat && el.clientWidth) piirtaja.rajaa(rajat.pisteet, rajat.reunat()); };
  const k = {
    async seuraava() {
      googleKartat.delete(k); piirtaja = null; const oma = ++kierros, tee = jono.shift();
      if (tee === googlella) googleKartat.add(k);
      const alusta = document.createElement('div'); alusta.className = 'alusta'; el.replaceChildren(alusta);
      try { const p = await tee(alusta, tila); if (oma !== kierros) return; piirtaja = p; p.merkit(merkit); p.reitti(reitti); rajaaNyt(); }
      catch (e) { console.warn(e.message); if (oma === kierros && jono.length) k.seuraava(); }
    },
    merkki(id, m) { merkit.set(id, m); piirtaja?.merkit(merkit); },
    poista(id) { if (merkit.delete(id)) piirtaja?.merkit(merkit); },
    reitti(p) { reitti = p ?? []; piirtaja?.reitti(reitti); },
    // reunat-funktio kertoo, paljonko tilaa paneelit peittävät kartan reunoilta.
    rajaa(pisteet, reunat) { rajat = { pisteet, reunat }; rajaaNyt(); },
    klikki(f) { tila.klikki = f; }
  };
  // Kun kartta tulee näkyviin tai sen koko muuttuu, rajataan se uudelleen.
  let ajastin; new ResizeObserver(() => { clearTimeout(ajastin); ajastin = setTimeout(rajaaNyt, 120); }).observe(el);
  k.seuraava(); return k;
}
