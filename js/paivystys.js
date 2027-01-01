/* PÄIVYSTÄJÄN NÄKYMÄ
   Näyttää kaikki yksiköt ja tehtävät ja antaa komentoja simulaatiolle. */
import { luoKartta } from './kartta.js';
const $ = id => document.getElementById(id);
const VAIHEET = ['Odottaa', 'Hälytetty', 'Matkalla', 'Lähellä', 'Perillä', 'Päättynyt'];
// Käyttäjän kirjoittama teksti suojataan ennen kuin se laitetaan sivulle.
const suojaa = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function kaynnistaPaivystys(sim) {
  const kartta = luoKartta($('pkartta'), { keskus: { lat: 60.2055, lng: 24.6559 }, tumma: true, vari: '#6b9bff' });
  let valittu = null, nakyma = '';
  const oma = () => sim.tehtavat.get(valittu);
  // Paneeli on leveallä näytöllä vasemmalla ja kapealla alhaalla.
  const reunat = () => { const p = $('ohjain'), levea = p.offsetWidth < $('pkartta').clientWidth - 40; return { yla: 60, oikea: 60, vasen: levea ? p.offsetWidth + 70 : 50, ala: levea ? 70 : p.offsetHeight + 40, peitto: levea ? 0 : p.offsetHeight }; };
  new ResizeObserver(() => $('pkartta').style.setProperty('--peitto', reunat().peitto + 'px')).observe($('ohjain'));
  const edelliset = {}, html = (id, h) => { if (edelliset[id] !== h) $(id).innerHTML = edelliset[id] = h; };

  /* PÄIVITYS: lukee simulaation tilan ja piirtää sen */
  function paivita() {
    const d = sim.paivystajalle(), auki = d.tehtavat.filter(t => t.vaihe < 5), vapaat = d.yksikot.filter(y => y.vapaa);
    if (!auki.some(t => t.tunniste === valittu)) valittu = auki[0]?.tunniste ?? null;
    const t = auki.find(x => x.tunniste === valittu);
    $('vapaana').textContent = `${vapaat.length}/${d.yksikot.length} yksikköä vapaana`;
    html('tehtavat', auki.map(x => `<button data-id="${x.tunniste}" aria-pressed="${x === t}" class="${x.pahentunut && x.vaihe < 4 ? 'halytys' : ''}"><span>${suojaa(x.syy)}</span><span>${VAIHEET[x.vaihe]}${x.vaihe > 0 && x.vaihe < 4 ? ` ${x.jaljella} min` : ''}</span></button>`).join('') || '<p class="himmea">Ei avoimia tehtäviä. Hälytä apua soittajan näkymästä.</p>');

    $('valittu').hidden = !t;
    if (t) {
      const o = t.tiedot, kesken = t.vaihe < 4;
      $('otsikko').textContent = `Tehtävä ${t.numero}: ${t.syy}`;
      $('kuvaus').textContent = [o?.nimi, o?.ovikoodi && `Ovikoodi ${o.ovikoodi}`, o?.allergiat, t.yksikko ? `${t.yksikko}. Reitti: ${t.reittiLahde}` : 'Odottaa yksikköä'].filter(Boolean).join('. ');
      $('hali').hidden = !(t.pahentunut && kesken);
      html('yksikko', '<option value="">Lähin vapaa</option>' + vapaat.map(y => `<option value="${y.id}">${y.nimi}</option>`).join(''));
      $('halyta').textContent = t.yksikko ? 'Vaihda' : 'Hälytä'; $('halyta').disabled = !kesken || !vapaat.length;
      $('viive').disabled = t.vaihe !== 1 && t.vaihe !== 2; $('esta').textContent = t.estetty ? 'Salli seuranta' : 'Estä seuranta'; $('esta').disabled = !kesken;
      html('loki', t.loki.map(l => `<li><time>${new Date(l.aika).toLocaleTimeString('fi-FI')}</time>${suojaa(l.teksti)}</li>`).join(''));
    }

    // Kartta: autot, avoimet kohteet ja valitun tehtävän reitti
    d.yksikot.forEach(y => kartta.merkki('y' + y.id, { lat: y.lat, lng: y.lng, tyyppi: 'auto', teksti: y.nimi, nimi: y.nimi.at(-1) }));
    d.tehtavat.forEach(x => x.vaihe < 5 ? kartta.merkki(x.tunniste, { ...x.kohde, tyyppi: 'kohde', teksti: 'Tehtävä ' + x.numero }) : kartta.poista(x.tunniste));
    const uusi = `${valittu}|${t?.yksikko}|${t?.reitti?.length}`;
    if (uusi !== nakyma) { nakyma = uusi; kartta.reitti(t?.reitti); kartta.rajaa([...d.yksikot, ...(t ? [t.kohde] : [])].map(({ lat, lng }) => ({ lat, lng })), reunat); }
  }

  /* NAPIT JA ASETUKSET */
  $('tehtavat').onclick = e => { const b = e.target.closest('[data-id]'); if (b) valittu = b.dataset.id; };
  $('halyta').onclick = () => oma() && sim.halyta(oma(), Number($('yksikko').value) || undefined);
  $('viive').onclick = () => oma() && sim.viive(oma(), 3);
  $('esta').onclick = () => { const t = oma(); if (t) { t.estetty = !t.estetty; sim.kirjaa(t, t.estetty ? 'Seuranta estetty' : 'Seuranta sallittu'); } };
  $('paata').onclick = () => oma() && sim.paata(oma());
  $('viestilomake').onsubmit = e => { e.preventDefault(); const t = oma(), v = $('viestikentta').value.trim(); if (t && v && t.vaihe < 4) { t.viesti = v; sim.kirjaa(t, 'Viesti: ' + v); $('viestikentta').value = ''; } };
  $('auto').onchange = e => sim.automaatti = e.target.checked;
  $('karttavalinta').onchange = e => sim.kartta = e.target.value;
  $('nopeus').onchange = e => sim.nopeus = Number(e.target.value);
  return paivita;
}
