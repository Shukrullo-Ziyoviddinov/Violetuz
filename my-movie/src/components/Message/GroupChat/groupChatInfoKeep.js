const keyOf = (groupId) => String(groupId || '').trim().toLowerCase();

let keep = null;

export const rememberGroupInfoKeep = (groupId, payload = {}) => {
  const id = keyOf(groupId);
  if (!id) return;
  keep = {
    groupId: id,
    membersOpen: payload.membersOpen === true,
  };
};

export const takeGroupInfoKeep = (groupId) => {
  const id = keyOf(groupId);
  if (!keep || keep.groupId !== id) return null;
  const row = keep;
  keep = null;
  return row;
};
