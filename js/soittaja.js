/* SOITTAJAN SOVELLUS
   Kolme vaihetta: valitse paikka, kerro mitä tapahtui ja seuraa apua.
   HUOM: tämä tiedosto lukee tehtävää vain sim.soittajalle()-funktion kautta,
   joten se ei saa auton sijaintia ennen kuin sen saa näyttää. */
import { luoKartta } from './kartta.js';
const $ = id => document.getElementById(id);

const SYYT = [['Hengitysvaikeus', 'hengitys'], ['Rintakipu', 'rinta'], ['Kaatuminen tai vamma', 'vamma'], ['Tajuttomuus', 'tajuton'], ['Muu syy', 'muu']];
const VALMISTELUT = ['Ulko-ovi auki', 'Ulkovalo päälle', 'Lemmikit pois', 'Lääkelista esiin'];
// Jokaisesta vaiheesta: pieni otsikko, iso teksti ja ohje.
const TEKSTIT = [
  ['Ilmoitus vastaanotettu', 'Apua järjestetään', 'Pysy oikeassa puhelussa linjalla, kunnes saat luvan lopettaa.'],
  ['Ambulanssi on hälytetty', '', 'Yksikkö valmistautuu lähtöön.'],
  ['Ambulanssi on matkalla', '', 'Jatka saamiasi ohjeita. Älä keskeytä elvytystä.'],
  ['Ambulanssi on lähellä', 'Ihan kohta perillä', 'Jos paikalla on toinen ihminen, pyydä häntä opastamaan.'],
  ['Ambulanssi on perillä', 'Apu on täällä', 'Ota ensihoitajat vastaan. Seuranta on päättynyt.'],
  ['Harjoitus päättyi', 'Tehtävä on suljettu', 'Voit aloittaa uuden harjoituksen.']
];

export function kaynnistaSoittaja(sim) {
  let paikka = { lat: 60.2055, lng: 24.6559 }, tehtava = null, rajaus = '';
  const kartta = luoKartta($('skartta'), { keskus: paikka, vari: '#1f5eff' });
  const teksti = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
  // Paneeli peittää kartan alaosan, joten rajaus jättää sille tilaa.
  const reunat = () => ({ yla: 60, vasen: 50, oikea: 80, ala: $('paneeli').offsetHeight + 40, peitto: $('paneeli').offsetHeight });
  new ResizeObserver(() => $('skartta').style.setProperty('--peitto', $('paneeli').offsetHeight + 'px')).observe($('paneeli'));

  /* SIVUN VAIHTO PANEELISSA */
  function nayta(sivu) {
    $('paneeli').querySelectorAll('[data-sivu]').forEach(e => e.hidden = e.dataset.sivu !== sivu);
    $('paneeli').scrollTop = 0; $('paneeli').querySelector(`[data-sivu=${sivu}] h1`).focus({ preventScroll: true });
    $('paikanna').hidden = sivu === 'seuranta';
  }

  /* PAIKAN VALINTA
     Sijaintia kysytään vasta, kun käyttäjä painaa nappia. Karttaa napauttamalla voi valita minkä tahansa paikan. */
  function aseta(p, t, rajaa) { paikka = p; kartta.merkki('oma', { ...p, tyyppi: 'oma', teksti: 'Valittu paikka' }); if (rajaa) kartta.rajaa([p], reunat); if (t) teksti('paikka', t); }
  kartta.klikki(p => { if (!tehtava) aseta(p, 'Paikka valittu kartalta.', false); });
  $('paikanna').onclick = () => {
    const ei = () => teksti('paikka', 'Sijaintia ei saatu. Napauta karttaa ja valitse paikka.');
    if (!navigator.geolocation) return ei();
    teksti('paikka', 'Haetaan sijaintia…');
    navigator.geolocation.getCurrentPosition(s => { if (!tehtava) aseta({ lat: s.coords.latitude, lng: s.coords.longitude }, `Oma sijaintisi, tarkkuus noin ${Math.round(s.coords.accuracy)} m.`, true); }, ei, { enableHighAccuracy: true, timeout: 8000 });
  };

  /* HÄLYTYS */
  $('syyt').innerHTML = SYYT.map(([n, k]) => `<button data-syy="${n}"><svg aria-hidden="true"><use href="#i-${k}"/></svg>${n}</button>`).join('');
  $('sirut').innerHTML = VALMISTELUT.map(v => `<button aria-pressed="false">${v}</button>`).join('');
  $('jana').innerHTML = '<i></i>'.repeat(4);
  $('jatka').onclick = () => nayta('syy'); $('takaisin').onclick = () => nayta('koti');
  $('syyt').onclick = e => {
    const b = e.target.closest('[data-syy]'); if (!b) return;
    tehtava = sim.luo({ ...paikka, syy: b.dataset.syy, tiedot: $('t-jaa').checked ? tiedot() : null }); rajaus = '';
    $('sirut').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', false));
    paivita(); nayta('seuranta');
  };
  $('sirut').onclick = e => { const b = e.target.closest('button'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); };
  $('pahenee').onclick = () => { sim.pahenee(tehtava); paivita(); };
  $('lopeta').onclick = () => { sim.paata(tehtava, 'Soittaja lopetti harjoituksen'); tehtava = null; kartta.poista('auto'); aseta(paikka, 'Napauta karttaa tai käytä omaa sijaintiasi.', false); nayta('koti'); kartta.rajaa([paikka], reunat); };

  /* SEURANTANÄKYMÄN PÄIVITYS
     Tämä ajetaan 10 kertaa sekunnissa, mutta tekstit vaihtuvat vain, kun ne oikeasti muuttuvat. */
  function paivita() {
    if (!tehtava) return;
    const d = sim.soittajalle(tehtava), ohi = d.vaihe >= 4, [tila, iso, ohje] = TEKSTIT[d.vaihe];
    teksti('tila', d.estetty && !ohi ? 'Ilmoitus käsitelty' : tila);
    const suuri = d.estetty && !ohi ? 'Apu on tulossa' : d.arvio ? `${d.arvio[0]}–${d.arvio[1]} min` : iso;
    teksti('arvio', suuri); $('arvio').classList.toggle('pitka', !d.arvio);
    teksti('ohje', d.estetty && !ohi ? 'Pidä puhelin lähelläsi.' : ohje);
    const v = ohi ? '' : d.viesti || (d.pahentunut ? 'Päivystäjä sai tiedon. Oikeassa hädässä soita heti uudelleen 112.' : '');
    teksti('viesti', v); $('viesti').hidden = !v;
    $('jana').hidden = d.estetty; [...$('jana').children].forEach((x, i) => { x.classList.toggle('on', i < d.vaihe || ohi); x.classList.toggle('nyt', i === d.vaihe && !ohi); });
    $('sirut').hidden = $('pahenee').hidden = ohi; teksti('lopeta', ohi ? 'Takaisin alkuun' : 'Lopeta'); $('lopeta').style.gridColumn = ohi ? '1/-1' : '';
    d.sijainti ? kartta.merkki('auto', { ...d.sijainti, tyyppi: 'auto', teksti: 'Ambulanssi' }) : kartta.poista('auto');
    // Rajataan kartta vain, kun vaihe tai auton näkyvyys muuttuu, jotta käyttäjä voi liikuttaa karttaa itse.
    const uusi = `${d.vaihe}|${!!d.sijainti}`;
    if (uusi !== rajaus) { rajaus = uusi; kartta.rajaa(d.sijainti ? [d.kohde, d.sijainti] : [d.kohde], reunat); }
  }

  /* OHJEET JA OMAT TIEDOT
     Tiedot tallennetaan selaimen muistiin. try/catch estää kaatumisen, jos tallennus on estetty. */
  const KENTAT = ['nimi', 'ovikoodi', 'allergiat'];
  const tiedot = () => Object.fromEntries(KENTAT.map(k => [k, $('t-' + k).value.trim()]));
  const muisti = (tee, k, x) => { try { return localStorage[tee](k, x); } catch { return null; } };
  try { const d = JSON.parse(muisti('getItem', 'apulinja-tiedot') ?? '{}'); KENTAT.forEach(k => $('t-' + k).value = d[k] ?? ''); } catch {}
  let avaaja = null;
  const sulje = () => { document.querySelectorAll('.taysi').forEach(e => e.hidden = true); avaaja?.focus(); };
  document.querySelectorAll('[data-avaa]').forEach(b => b.onclick = () => { avaaja = b; const e = $(b.dataset.avaa); e.hidden = false; e.querySelector('h1').focus(); });
  document.querySelectorAll('.sulje').forEach(b => b.onclick = sulje);
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.taysi:not([hidden])')) sulje(); });
  $('tiedot').onsubmit = e => { e.preventDefault(); muisti('setItem', 'apulinja-tiedot', JSON.stringify(tiedot())); sulje(); };
  $('poista').onclick = () => { muisti('removeItem', 'apulinja-tiedot'); KENTAT.forEach(k => $('t-' + k).value = ''); };

  aseta(paikka, null, true);
  return paivita;
}
