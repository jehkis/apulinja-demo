/* TESTIT
   Aja komennolla: npm test
   Nämä varmistavat tärkeimmät lupaukset, erityisesti sen, ettei sijainti vuoda liian aikaisin. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulaatio, V } from '../js/simulaatio.js';
const P = { lat: 60.2, lng: 24.65, syy: 'Muu syy' };

test('sijainti lähetetään soittajalle vasta lähellä', async () => {
  const s = new Simulaatio(), t = s.luo(P); await s.halyta(t); const nahty = new Set();
  for (let i = 0; i < 5000 && t.vaihe < V.PERILLA; i++) { s.askel(1); nahty.add(t.vaihe); assert.equal(s.soittajalle(t).sijainti !== null, t.vaihe === V.LAHELLA); }
  assert.ok(nahty.has(V.MATKALLA) && nahty.has(V.LAHELLA)); assert.equal(t.vaihe, V.PERILLA);
});
test('estetty seuranta ei kerro sijaintia eikä arviota', async () => {
  const s = new Simulaatio(), t = s.luo(P); s.kartta = 'matkalla'; await s.halyta(t); s.askel(50); t.estetty = true;
  const d = s.soittajalle(t); assert.equal(d.sijainti, null); assert.equal(d.arvio, null);
});
test('sama yksikkö ei mene kahteen tehtävään', async () => {
  const s = new Simulaatio(), a = s.luo(P), b = s.luo(P); await Promise.all([s.halyta(a), s.halyta(b)]);
  assert.notEqual(a.yksikko.id, b.yksikko.id);
});
test('vaihto vapauttaa vanhan yksikön ja päättäminen poistaa omat tiedot', async () => {
  const s = new Simulaatio(), t = s.luo({ ...P, tiedot: { nimi: 'Testi' } }); await s.halyta(t); const vanha = t.yksikko; await s.halyta(t);
  assert.equal(vanha.tehtava, null); s.paata(t); assert.equal(t.tiedot, null); assert.ok(s.yksikot.every(y => !y.tehtava));
});
