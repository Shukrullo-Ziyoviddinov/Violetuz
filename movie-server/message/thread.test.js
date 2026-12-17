const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pairKeyFor, cleanText, toPublicPeer, toClientMessage, inboxPreviewText, pinKind, pinText, pinPreview } = require('./thread');

test('bir xil juftlik harf katta-kichigida ham bitta suhbat kaliti', () => {
  const left = '6a6826b38e66e2b6f64b25ac';
  const right = '6A80677EAA8558E009607E22';
  assert.equal(pairKeyFor(left, right), pairKeyFor(right.toLowerCase(), left.toUpperCase()));
  assert.equal(pairKeyFor(left, left), `${left}:${left}`);
});

test('bo‘sh xabar rad etiladi va sirlar chiqmaydi', () => {
  assert.throws(() => cleanText('   '), (err) => err.status === 400);
  assert.throws(() => cleanText({ text: 'Salom' }), (err) => err.status === 400);
  assert.equal(cleanText('  Salom  '), 'Salom');

  const peer = toPublicPeer({
    _id: '6a6826b38e66e2b6f64b25ac',
    name: 'Shokhruz',
    username: 'Shokhruz',
    avatar: '',
    email: 'secret@example.com',
    passwordHash: 'secret',
  });
  const message = toClientMessage({
    _id: 'msg1',
    conversationId: 'conv1',
    senderId: '6a6826b38e66e2b6f64b25ac',
    recipientId: '6a80677eaa8558e009607e22',
    text: 'Salom',
    email: 'secret@example.com',
  });
  assert.equal(JSON.stringify({ peer, message }).includes('secret'), false);
  assert.equal(message.text, 'Salom');
  assert.equal(peer.kind, 'user');
});

test('kanal peer kartasi id sifatida slug qaytaradi', () => {
  const peer = toPublicPeer({
    _id: 'violet-play',
    id: 'violet-play',
    name: 'VioletPlay',
    username: 'violet',
    avatar: '/img/vlplay_preview_rev_1.png',
    peerKind: 'channel',
  });
  assert.equal(peer.id, 'violet-play');
  assert.equal(peer.kind, 'channel');
  assert.equal(peer.username, 'violet');
});

test('inbox preview matni oxirgi xabar turiga qarab', () => {
  assert.equal(inboxPreviewText({ text: 'Salom' }), 'Salom');
  assert.equal(inboxPreviewText({ sticker: 'hi.tgs' }), 'Stiker');
  assert.equal(inboxPreviewText({ gif: 'a.gif' }), 'GIF');
  assert.equal(inboxPreviewText({ voice: { duration: 3 } }), 'Ovozli xabar');
  assert.equal(inboxPreviewText({ photos: ['a.jpg'] }), 'Rasm');
  assert.equal(inboxPreviewText({ clips: [{ url: 'a.mp4' }] }), 'Video');
  assert.equal(inboxPreviewText({ video: { url: 'note.mp4' } }), 'Video xabar');
  assert.equal(inboxPreviewText({ groupShare: { name: 'Kino' } }), 'Kino');
  assert.equal(inboxPreviewText({ contentShare: { title: { uz: 'Dune', ru: 'Дюна' } } }), 'Dune');
  assert.equal(inboxPreviewText({}), '');
});

test('kino qadash rasm/video kabi poster va Kino turi', () => {
  const row = {
    contentShare: {
      kind: 'movie',
      title: { uz: 'Dune', ru: 'Дюна' },
      poster: { uz: 'https://cdn.example/dune.jpg', ru: '' },
    },
  };
  assert.equal(pinKind(row), 'movie');
  assert.equal(pinText(row), 'Kino');
  assert.equal(pinPreview(row), 'https://cdn.example/dune.jpg');
});
