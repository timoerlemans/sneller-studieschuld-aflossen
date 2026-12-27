import test from 'node:test';
import assert from 'node:assert/strict';
import { leesGetal } from '../site/js/lezen.js';

const bedrag = (t) => leesGetal(t, { bedrag: true });

test('bedragen: gangbare schrijfwijzen geven hetzelfde bedrag', () => {
  for (const t of ['30000', '30.000', '30 000', '€ 30.000', '30.000,-', '€ 30.000,--', '30.000,00', '30,000', '30,000.00', '30000,-']) {
    assert.equal(bedrag(t), 30000, t);
  }
  assert.equal(bedrag('1.234,56'), 1234.56);
  assert.equal(bedrag('1234.56'), 1234.56);
  assert.equal(bedrag('1.234.567'), 1234567);
  assert.equal(bedrag('12,5'), 12.5);
  assert.equal(bedrag('0,50'), 0.5);
});

test('bedragen: onduidelijke invoer wordt geweigerd', () => {
  for (const t of ['abc', '-5', '1e5', '30.0000', '30,0000', '30.00,50', '1,2,3', '30.000.0', '0,001', ',-', '€-']) {
    assert.ok(Number.isNaN(bedrag(t)), t);
  }
});

test('percentages mogen meer cijfers achter de komma hebben', () => {
  assert.equal(leesGetal('2,575'), 2.575);
  assert.equal(leesGetal('2.5%'), 2.5);
  assert.equal(leesGetal('3'), 3);
});

test('een leeg veld is geen nul', () => {
  assert.equal(leesGetal(''), null);
  assert.equal(bedrag(' € '), null);
});
