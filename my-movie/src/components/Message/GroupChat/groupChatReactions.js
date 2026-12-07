const sameId = (left, right) =>
  String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

const reactionTypesOf = (reactions = []) => {
  const map = new Map();
  (Array.isArray(reactions) ? reactions : []).forEach((row) => {
    const emoji = String(row?.emoji || '').trim();
    if (!emoji || !row?.userId) return;
    const cur = map.get(emoji) || {
      emoji,
      emojiId: '',
      count: 0,
      users: [],
      at: row.at || null,
    };
    cur.count += 1;
    cur.users.push(row);
    if (row.emojiId && !cur.emojiId) cur.emojiId = String(row.emojiId);
    if (new Date(row.at || 0) > new Date(cur.at || 0)) cur.at = row.at;
    map.set(emoji, cur);
  });
  return [...map.values()].sort((left, right) => (
    right.count - left.count
    || new Date(right.at || 0) - new Date(left.at || 0)
  ));
};

export { sameId, reactionTypesOf };
