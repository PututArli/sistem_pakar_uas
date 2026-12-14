import assert from 'node:assert/strict';
import {
  RULE_BASE,
  RULES,
  trapMF,
  triMF,
  fuzzifyInputs,
  evaluateMamdani,
  validateInputs,
  generateRecommendations,
  FINE_CENTROID_SAMPLES,
  DENSE_CENTROID_SAMPLES,
  COARSE_CENTROID_SAMPLES
} from '../src/fuzzyEngine.js';

assert.equal(RULE_BASE.length, 27, 'Harus terdapat tepat 27 aturan pada basis aturan.');
assert.equal(RULES, RULE_BASE);

const combos = new Set(RULE_BASE.map((r) => `${r.temp}|${r.noise}|${r.light}`));
assert.equal(combos.size, 27, 'Seluruh 27 kombinasi himpunan input harus unik dan lengkap.');

assert.equal(RULE_BASE.filter((r) => r.output === 'Sangat Ideal').length, 5, 'Harus ada 5 aturan Sangat Ideal.');
assert.equal(RULE_BASE.filter((r) => r.output === 'Cukup Nyaman').length, 10, 'Harus ada 10 aturan Cukup Nyaman.');
assert.equal(RULE_BASE.filter((r) => r.output === 'Tidak Nyaman').length, 12, 'Harus ada 12 aturan Tidak Nyaman.');

// Verifikasi fungsi murni trapMF dan triMF
assert.equal(trapMF(20, 16, 16, 20, 24), 1);
assert.equal(trapMF(22, 16, 16, 20, 24), 0.5);
assert.equal(triMF(24, 20, 24, 28), 1);
assert.equal(triMF(25, 20, 24, 28), 0.75);
assert.equal(fuzzifyInputs(25, 60, 300).light.Cukup, 1);

// Kasus Uji 1: Spot WFC A (x = 25, y = 60, z = 300) pada resolusi default delta w = 0,1 (1.001 titik)
const spotA = evaluateMamdani(25, 60, 300);
assert.equal(spotA.centroid.samples.length, 1001);
assert.equal(spotA.fuzzification.temp.Nyaman, 0.75);
assert.equal(spotA.fuzzification.temp.Panas, 0.25);
assert.equal(spotA.fuzzification.noise.Tenang, 0.25);
assert.equal(spotA.fuzzification.noise.Sedang, 0.75);
assert.equal(spotA.fuzzification.light.Cukup, 1);

assert.deepEqual(
  spotA.activeRules.map((r) => ({ id: r.id, alpha: r.alpha })),
  [
    { id: 'R11', alpha: 0.25 },
    { id: 'R14', alpha: 0.75 },
    { id: 'R20', alpha: 0.25 },
    { id: 'R23', alpha: 0.25 }
  ]
);
assert.equal(spotA.aggregation['Tidak Nyaman'], 0);
assert.equal(spotA.aggregation['Cukup Nyaman'], 0.25);
assert.equal(spotA.aggregation['Sangat Ideal'], 0.75);
assert.equal(spotA.centroid.zStar.toFixed(2), '72.77', 'Spot WFC A (delta w = 0,1) harus 72,77');
assert.ok(Math.abs(spotA.centroid.zStar - 72.74) / 72.74 < 0.001, 'Galat Spot WFC A terhadap integral manual harus < 0,1%');
assert.equal(spotA.classification.label, 'Sangat Ideal untuk Fokus');

// Kasus Uji 2: Spot WFC B (x = 27, y = 75, z = 225)
const spotB = evaluateMamdani(27, 75, 225);
assert.equal(spotB.fuzzification.temp.Nyaman, 0.25);
assert.equal(spotB.fuzzification.temp.Panas, 0.75);
assert.equal(spotB.fuzzification.noise.Sedang, 0.5);
assert.equal(spotB.fuzzification.noise.Bising, 0.5);
assert.equal(spotB.fuzzification.light.Redup, 0.5);
assert.equal(spotB.fuzzification.light.Cukup, 0.5);
assert.equal(spotB.aggregation['Tidak Nyaman'], 0.5);
assert.equal(spotB.aggregation['Cukup Nyaman'], 0.5);
assert.equal(spotB.aggregation['Sangat Ideal'], 0.25);
assert.equal(spotB.centroid.zStar.toFixed(2), '43.19', 'Spot WFC B (delta w = 0,1) harus 43,19');
assert.ok(Math.abs(spotB.centroid.zStar - 43.20) / 43.20 < 0.001, 'Galat Spot WFC B terhadap integral manual harus < 0,1%');
assert.equal(spotB.classification.shortLabel, 'Cukup Nyaman');

// Verifikasi 10 skenario uji PPT Slide 15 (T1 sampai T10)
const pptScenarios = [
  ['T1', 34, 90, 100, '19.42', 'Tidak Nyaman'],
  ['T2', 24, 40, 450, '80.58', 'Sangat Ideal'],
  ['T3', 25, 60, 300, '72.77', 'Sangat Ideal'],
  ['T4', 27, 75, 225, '43.19', 'Cukup Nyaman'],
  ['T5', 24, 65, 150, '50.00', 'Cukup Nyaman'],
  ['T6', 18, 35, 300, '80.58', 'Sangat Ideal'],
  ['T7', 19, 85, 120, '19.42', 'Tidak Nyaman'],
  ['T8', 22, 65, 300, '65.56', 'Cukup Nyaman'],
  ['T9', 30, 75, 300, '34.44', 'Tidak Nyaman'],
  ['T10', 24, 65, 420, '56.77', 'Cukup Nyaman']
];

for (const [code, x, y, z, expectedScore, expectedCat] of pptScenarios) {
  const res = evaluateMamdani(x, y, z, FINE_CENTROID_SAMPLES);
  assert.equal(res.centroid.zStar.toFixed(2), expectedScore, `Skenario ${code} harus menghasilkan ${expectedScore}`);
  assert.equal(res.classification.shortLabel, expectedCat, `Kategori ${code} harus ${expectedCat}`);
}

// Verifikasi mode opsional 10 titik diskrit tetap akurat (Spot WFC A = 75,00)
const spotA10 = evaluateMamdani(25, 60, 300, COARSE_CENTROID_SAMPLES);
assert.ok(Math.abs(spotA10.centroid.zStar - 75.0) < 1e-9, 'Mode 10 titik Spot WFC A harus 75,00');

// Verifikasi rekomendasi ergonomi K3
assert.equal(spotA.recommendations.length, 3);
assert.deepEqual(spotA.recommendations.map((r) => r.statusKey), ['ideal', 'cukup', 'ideal']);
assert.deepEqual(generateRecommendations(30, 80, 100).map((r) => r.statusKey), ['tidak', 'tidak', 'tidak']);

// Uji batas ekstrem pada ketiga mode resolusi
for (const [x, y, z] of [[16, 30, 0], [16, 100, 600], [36, 30, 0], [36, 100, 600], [24, 65, 300]]) {
  for (const pts of [FINE_CENTROID_SAMPLES, DENSE_CENTROID_SAMPLES, COARSE_CENTROID_SAMPLES]) {
    const res = evaluateMamdani(x, y, z, pts);
    assert.ok(res.centroid.denominator > 0);
    assert.ok(res.centroid.zStar >= 0 && res.centroid.zStar <= 100);
  }
}

// Uji validasi input di luar semesta pembicaraan
assert.equal(validateInputs(15, 60, 300).valid, false);
assert.equal(validateInputs(37, 60, 300).valid, false);
assert.equal(validateInputs(25, 29, 300).valid, false);
assert.equal(validateInputs(25, 101, 300).valid, false);
assert.equal(validateInputs(25, 60, -1).valid, false);
assert.equal(validateInputs(25, 60, 601).valid, false);
assert.equal(validateInputs('abc', 60, 300).valid, false);

console.log('PASS: Seluruh pengujian mesin Fuzzy Mamdani K3 (27 aturan, 10 skenario PPT T1-T10, Spot WFC A = 72.77, Spot WFC B = 43.19, galat < 0.1%, dan validasi) berhasil.');
