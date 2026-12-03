const { test } = require('node:test');
const assert = require('node:assert/strict');
const { handleScore, textScore, normalizeHandle, pickLangName } = require('./searchRank');

test('aniq mos yuqori, faqat oxiriga qo‘shimcha, ichidagi o‘xshashlik yo‘q', () => {
  assert.equal(handleScore('shoxruz', 'shoxruz'), 1000);
  assert.ok(handleScore('shoxruz', 'shoxruz') > handleScore('shoxruz', 'shoxruz1'));
  assert.ok(handleScore('shoxruz', 'shoxruz1') > handleScore('shoxruz', 'shoxruzmusic'));
  assert.ok(handleScore('shoxruz', 'shoxruz_12') > 0);
  assert.equal(handleScore('alicho', 'alimchi'), 0);
  assert.equal(handleScore('alicho', 'xxalicho'), 0);
  assert.ok(handleScore('alicho', 'alicho12') > 0);
  assert.ok(handleScore('alicho', 'alicho_alim') > 0);
  assert.ok(textScore('alicho', 'Alicho Bek') > 0);
  assert.equal(textScore('alicho', 'Bek Alicho'), 0);
  assert.equal(normalizeHandle('@Ali_01'), 'ali_01');
  assert.equal(pickLangName({ uz: 'Anvar', ru: 'Анвар' }, 'ru'), 'Анвар');
});
