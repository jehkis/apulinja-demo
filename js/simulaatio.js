/* SIMULAATIO: SOVELLUKSEN AIVOT
   Tämä tiedosto tietää ambulanssit ja tehtävät ja liikuttaa autoja.
   Se ei tiedä mitään verkosta tai kartoista, joten sitä on helppo testata erikseen. */
// Satunnainen 32 merkin tunniste. Toimii sekä selaimessa että testeissä.
const uusiTunniste = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');

// Tehtävän vaiheet numeroina, jotta niitä on helppo verrata (esim. vaihe >= MATKALLA).
export const V = { VASTAANOTETTU: 0, HALYTETTY: 1, MATKALLA: 2, LAHELLA: 3, PERILLA: 4, PAATTYNYT: 5 };

const LAHELLA_S = 150;      // "lähellä" alkaa, kun matkaa on alle 2,5 minuuttia
const LAHTO_S = 40;         // aika hälytyksestä liikkeelle lähtöön
const MUISTI_MS = 5 * 60e3; // päättynyt tehtävä unohdetaan 5 minuutin päästä

/* ETÄISYYS JA PAIKKA REITILLÄ
   etaisyys() laskee kahden pisteen välin metreinä.
   kohta() kertoo, missä auto on, kun reitistä on kuljettu tietty osuus (0 = alku, 1 = loppu). */
export function etaisyys(a, b) {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
}
export function kohta(pisteet, osuus) {
  const valit = pisteet.slice(1).map((p, i) => etaisyys(pisteet[i], p));
  let jaljella = valit.reduce((a, b) => a + b, 0) * osuus;
  for (let i = 0; i < valit.length; i++) {
    if (jaljella <= valit[i] && valit[i] > 0) {
      const k = jaljella / valit[i], a = pisteet[i], b = pisteet[i + 1];
      return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
    }
    jaljella -= valit[i];
  }
  return { ...pisteet.at(-1) };
}

/* VARAREITTI
   Käytetään, kun Googlen reittiä ei ole saatavilla: ensin itä-länsi, sitten pohjois-etelä. */
export function varareitti(a, b) {
  const pisteet = [a, { lat: a.lat, lng: b.lng }, b].map(({ lat, lng }) => ({ lat, lng }));
  const matka = etaisyys(pisteet[0], pisteet[1]) + etaisyys(pisteet[1], pisteet[2]);
  return { pisteet, kesto: Math.max(60, matka / (50 / 3.6)), lahde: 'arvio' };
}

export class Simulaatio {
  constructor({ haeReitti = async (a, b) => varareitti(a, b) } = {}) {
    this.haeReitti = haeReitti;
    this.automaatti = true;     // automaattinen päivystäjä hälyttää lähimmän yksikön itse
    this.kartta = 'lahella';    // milloin soittaja näkee auton: lahella | matkalla | ei
    this.tehtavat = new Map();
    this.numero = 0;
    this.yksikot = ['Yksikkö A', 'Yksikkö B', 'Yksikkö C', 'Yksikkö D'].map((nimi, i) => ({ id: i + 1, nimi, lat: 0, lng: 0, tehtava: null }));
    this.sijoita({ lat: 60.2055, lng: 24.6559 });
  }

  /* YKSIKÖIDEN PAIKAT
     Ambulanssit asetetaan muutaman kilometrin päähän soittajasta, jotta demo toimii missä vain.
     Paikat ovat keksittyjä, eivät oikeita asemia. */
  sijoita(k) {
    const km = [[2.2, -1.5], [-1.8, 2.6], [3.5, 3], [-3, -2.8]];
    this.yksikot.forEach((y, i) => { y.lat = k.lat + km[i][0] / 111; y.lng = k.lng + km[i][1] / (111 * Math.cos(k.lat * Math.PI / 180)); });
  }

  aktiiviset() { return [...this.tehtavat.values()].filter(t => t.vaihe < V.PAATTYNYT); }
  kirjaa(t, teksti) { t.loki.unshift({ aika: Date.now(), teksti }); t.loki.length = Math.min(t.loki.length, 50); }

  /* UUSI HÄTÄILMOITUS
     Tunniste on pitkä satunnainen merkkijono. Se toimii avaimena:
     vain se, jolla on tunniste, pääsee näkemään tehtävän. */
  luo({ lat, lng, syy, lisatieto = '', tiedot = null }) {
    if (!this.aktiiviset().length) this.sijoita({ lat, lng });
    const t = { tunniste: uusiTunniste(), numero: ++this.numero, kohde: { lat, lng }, syy, lisatieto, tiedot,
      vaihe: V.VASTAANOTETTU, yksikko: null, reitti: null, osuus: 0, jaljella: 0, odotus: 25, viesti: '', pahentunut: 0,
      estetty: false, haetaan: false, loki: [], loppui: 0 };
    this.tehtavat.set(t.tunniste, t);
    this.kirjaa(t, 'Hätäilmoitus vastaanotettu');
    return t;
  }

  /* YKSIKÖN HÄLYTTÄMINEN
     Valitsee annetun tai lähimmän vapaan yksikön. Yksikkö varataan ENNEN reitin hakua,
     ettei sama auto päädy kahteen tehtävään, jos hälytyksiä tulee samaan aikaan. */
  async halyta(t, yksikkoId) {
    if (t.haetaan || t.vaihe >= V.PERILLA) return false;
    const vapaat = this.yksikot.filter(y => !y.tehtava).sort((a, b) => etaisyys(a, t.kohde) - etaisyys(b, t.kohde));
    const uusi = yksikkoId ? vapaat.find(y => y.id === yksikkoId) : vapaat[0];
    if (!uusi) return false;
    const vanha = t.yksikko;
    t.haetaan = true; uusi.tehtava = t.tunniste;
    let reitti;
    try { reitti = await this.haeReitti(uusi, t.kohde); } catch { reitti = varareitti(uusi, t.kohde); }
    t.haetaan = false;
    // Tehtävä on voinut päättyä tai auto ehtiä perille reittiä haettaessa: silloin varaus puretaan.
    if (t.vaihe >= V.PERILLA) { uusi.tehtava = null; return false; }
    if (vanha) vanha.tehtava = null;
    Object.assign(t, { yksikko: uusi, reitti, osuus: 0, jaljella: reitti.kesto, odotus: LAHTO_S, vaihe: V.HALYTETTY,
      viesti: vanha ? 'Ambulanssi vaihtui toiseen. Apu on edelleen tulossa.' : '' });
    this.kirjaa(t, vanha ? `${vanha.nimi} vaihdettu, tilalle ${uusi.nimi}` : `${uusi.nimi} hälytetty`);
    return true;
  }

  viive(t, minuutit) {
    if (t.vaihe !== V.HALYTETTY && t.vaihe !== V.MATKALLA) return false;
    t.jaljella += minuutit * 60;
    t.viesti = 'Matka kestää arvioitua pidempään. Apu on edelleen tulossa.';
    this.kirjaa(t, `Viive ${minuutit} min`); return true;
  }
  pahenee(t) {
    if (t.vaihe >= V.PERILLA) return false;
    t.pahentunut++; this.kirjaa(t, 'SOITTAJA: tilanne on pahentunut'); return true;
  }
  paata(t, teksti = 'Tehtävä päätetty') {
    if (t.vaihe === V.PAATTYNYT) return false;
    if (t.yksikko) t.yksikko.tehtava = null;
    t.vaihe = V.PAATTYNYT; t.loppui = Date.now(); t.tiedot = null; // omat tiedot poistetaan heti
    this.kirjaa(t, teksti); return true;
  }

  /* AJAN KULKU
     Kutsutaan monta kertaa sekunnissa. dt = kuluneet sekunnit simulaation aikaa.
     Auto etenee niin, että se on perillä juuri kun jäljellä oleva aika loppuu. */
  askel(dt) {
    for (const t of this.tehtavat.values()) {
      if (t.vaihe === V.PAATTYNYT) { if (Date.now() - t.loppui > MUISTI_MS) this.tehtavat.delete(t.tunniste); continue; }
      if (t.vaihe === V.VASTAANOTETTU) { t.odotus -= dt; if (this.automaatti && t.odotus <= 0) this.halyta(t); continue; }
      if (t.vaihe === V.HALYTETTY) { t.odotus -= dt; if (t.odotus <= 0) { t.vaihe = V.MATKALLA; this.kirjaa(t, `${t.yksikko.nimi} matkalla`); } continue; }
      if (t.vaihe === V.PERILLA) { t.odotus -= dt; if (this.automaatti && t.odotus <= 0) this.paata(t); continue; }
      t.osuus += (1 - t.osuus) * Math.min(1, dt / Math.max(t.jaljella, dt)); t.jaljella -= dt;
      if (t.jaljella <= 0) { t.vaihe = V.PERILLA; t.osuus = 1; t.jaljella = 0; t.viesti = ''; t.odotus = 600; this.kirjaa(t, `${t.yksikko.nimi} perillä`); }
      else if (t.vaihe === V.MATKALLA && t.jaljella <= LAHELLA_S) { t.vaihe = V.LAHELLA; this.kirjaa(t, `${t.yksikko.nimi} lähellä`); }
      Object.assign(t.yksikko, kohta(t.reitti.pisteet, t.osuus));
    }
  }

  /* MITÄ SOITTAJA SAA TIETÄÄ
     Tämä on yksityisyyden kannalta tärkein kohta. Sijaintia ei vain piiloteta ruudulta,
     vaan sitä ei anneta soittajan näkymälle lainkaan ennen kuin sen saa näyttää. Yksikön nimeä ei kerrota koskaan. */
  soittajalle(t) {
    const nakyy = !t.estetty && (t.vaihe === V.LAHELLA && this.kartta !== 'ei' || t.vaihe === V.MATKALLA && this.kartta === 'matkalla');
    const min = (t.jaljella + (t.vaihe === V.HALYTETTY ? t.odotus : 0)) / 60;
    return {
      vaihe: t.vaihe, estetty: t.estetty, viesti: t.estetty ? '' : t.viesti, pahentunut: t.pahentunut, kohde: t.kohde,
      arvio: !t.estetty && (t.vaihe === V.HALYTETTY || t.vaihe === V.MATKALLA) ? [Math.max(2, Math.floor(min - 1)), Math.ceil(min + 2)] : null,
      sijainti: nakyy ? { lat: t.yksikko.lat, lng: t.yksikko.lng } : null
    };
  }

  // Päivystäjä näkee kaiken.
  paivystajalle() {
    return {
      automaatti: this.automaatti, kartta: this.kartta,
      yksikot: this.yksikot.map(y => ({ id: y.id, nimi: y.nimi, lat: y.lat, lng: y.lng, vapaa: !y.tehtava })),
      tehtavat: [...this.tehtavat.values()].reverse().map(t => ({
        tunniste: t.tunniste, numero: t.numero, kohde: t.kohde, syy: t.syy, lisatieto: t.lisatieto, tiedot: t.tiedot, vaihe: t.vaihe,
        yksikko: t.yksikko?.nimi ?? null, reitti: t.reitti?.pisteet ?? null, reittiLahde: t.reitti?.lahde ?? null,
        jaljella: Math.ceil(t.jaljella / 60), pahentunut: t.pahentunut, estetty: t.estetty, viesti: t.viesti, loki: t.loki }))
    };
  }
}
