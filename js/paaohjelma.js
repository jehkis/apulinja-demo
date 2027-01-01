/* PÄÄOHJELMA
   Käynnistää simulaation ja kertoo soittajan ja päivystäjän näkymille, mitä on tapahtunut.
   Kaikki pyörii selaimessa, joten palvelinta ei tarvita. */
import { Simulaatio } from './simulaatio.js';
import { haeReitti } from './reitti.js';
import { kaynnistaSoittaja } from './soittaja.js';
import { kaynnistaPaivystys } from './paivystys.js';

const sim = new Simulaatio({ haeReitti });
sim.nopeus = 10; // kuinka monta kertaa oikeaa aikaa nopeammin mennään

/* NÄKYMÄT
   Kumpikin palauttaa funktion, joka päivittää ruudun. */
const paivitaSoittaja = kaynnistaSoittaja(sim), paivitaPaivystys = kaynnistaPaivystys(sim);

/* KELLO
   10 kertaa sekunnissa: liikuta autoja ja päivitä molemmat näkymät. */
let viime = performance.now();
setInterval(() => {
  const nyt = performance.now();
  sim.askel(Math.min(2, (nyt - viime) / 1000) * sim.nopeus); viime = nyt;
  paivitaSoittaja(); paivitaPaivystys();
}, 100);

/* NÄKYMÄN VAIHTO KAPEALLA NÄYTÖLLÄ */
document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
  document.body.dataset.nakyma = b.dataset.n;
  document.querySelectorAll('[data-n]').forEach(x => x.setAttribute('aria-pressed', x === b));
});
