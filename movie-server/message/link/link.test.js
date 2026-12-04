'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { firstUrl, inspectLink, toClientLink } = require('./parse');
const { isBlockedIp } = require('./ssrf');
const { parseHtml } = require('./fetchPreview');

test('matndan birinchi havola olinadi', () => {
  assert.equal(firstUrl('salom'), '');
  assert.equal(firstUrl('qara https://example.com/a), ok'), 'https://example.com/a');
});

test('rasm url image deb belgilanadi', () => {
  const shot = inspectLink('https://cdn.example.com/pic.webp?x=1');
  assert.equal(shot.kind, 'image');
  assert.equal(shot.image, shot.url);
});

test('ilova ichki yo‘l app deb belgilanadi', () => {
  const shot = inspectLink('https://violet.uz/user/abc', { origins: ['https://violet.uz'] });
  assert.equal(shot.kind, 'app');
  assert.equal(shot.path, '/user/abc');
});

test('client link faqat ruxsat etilgan maydonlar', () => {
  const link = toClientLink({
    url: 'https://example.com',
    kind: 'link',
    title: 'Hello',
    site: 'Example',
    image: 'https://example.com/og.png',
    secret: 'no',
  });
  assert.equal(link.secret, undefined);
  assert.equal(link.title, 'Hello');
  assert.equal(toClientLink(null), null);
});

test('ichki IP bloklanadi', () => {
  assert.equal(isBlockedIp('127.0.0.1'), true);
  assert.equal(isBlockedIp('10.1.2.3'), true);
  assert.equal(isBlockedIp('192.168.0.1'), true);
  assert.equal(isBlockedIp('8.8.8.8'), false);
  assert.equal(isBlockedIp('::1'), true);
});

test('html dan og maydonlari o‘qiladi', () => {
  const html = `
    <html><head>
      <meta property="og:title" content="Film" />
      <meta property="og:image" content="/cover.jpg" />
      <meta property="og:site_name" content="Kino" />
      <title>Ignore</title>
    </head></html>
  `;
  const shot = parseHtml('https://kino.uz/a', html);
  assert.equal(shot.title, 'Film');
  assert.equal(shot.site, 'Kino');
  assert.equal(shot.image, 'https://kino.uz/cover.jpg');
});
