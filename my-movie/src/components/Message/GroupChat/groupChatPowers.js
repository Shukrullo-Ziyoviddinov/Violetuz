/**
 * Guruh ruxsatlari — egasi / admin / oddiy a’zo.
 *
 * Shu fayl guruhdagi kim nima qila olishini belgilaydi (UI ko‘rinishi).
 * Modal va ro‘yxatlar shu yerda hisoblangan flaglarga qarab chiziladi;
 * if (owner) ni komponentlarga tarqatilmaydi.
 *
 * Rollar (yuqoridan pastga): owner > admin > member.
 * Adminlarni egasi tayinlaydi; oddiy admin ham — egasi unga
 * appointAdmins huquqini yoqqan bo‘lsa. adminIds / adminTitle guruh
 * hujjatidan keladi. O‘ziga (self) hech qanday a’zo amali yo‘q.
 *
 * Bu fayl himoya emas: kick/admin API serverda ham shu qoida bilan
 * tekshiriladi. JSX va so‘rov yo‘q — rol, ruxsat va huquq ro‘yxati.
 */

export const GROUP_ROLE = {
  owner: 'owner',
  admin: 'admin',
  member: 'member',
};

export const DEFAULT_ADMIN_TITLE = 'Admin lavozimi';
export const ADMIN_TITLE_MAX = 40;

/** Egasi adminni tayinlaganda yoqiladigan huquqlar. */
export const GROUP_ADMIN_RIGHTS = [
  {
    id: 'deleteMessages',
    uz: 'Xabarlarni o‘chirish',
    ru: 'Удалять сообщения',
    subUz: 'Boshqalarning xabarlarini',
    subRu: 'Чужие сообщения',
    defaultOn: true,
  },
  {
    id: 'kickMembers',
    uz: 'A’zolarni chiqarish',
    ru: 'Исключать участников',
    subUz: 'Guruhdan chiqarish',
    subRu: 'Исключить из группы',
    defaultOn: true,
  },
  {
    id: 'blockMembers',
    uz: 'A’zolarni bloklash',
    ru: 'Блокировать участников',
    subUz: 'Guruhda ko‘rinmasin',
    subRu: 'Скрыть в группе',
    defaultOn: true,
  },
  {
    id: 'restrictMembers',
    uz: 'Yozishni cheklash',
    ru: 'Запретить писать',
    subUz: '1 soat · 1 kun · doimiy',
    subRu: '1 час · 1 день · навсегда',
    defaultOn: true,
  },
  {
    id: 'manageSession',
    uz: 'Seansni boshqarish',
    ru: 'Управлять сеансом',
    subUz: 'Host bo‘lish, pauza, film tanlash',
    subRu: 'Хост, пауза, выбор фильма',
    defaultOn: true,
  },
  {
    id: 'pinMessage',
    uz: 'Xabarni qadash',
    ru: 'Закреплять сообщение',
    subUz: 'Tepaga mahkamlash',
    subRu: 'Закрепить сверху',
    defaultOn: false,
  },
  {
    id: 'appointAdmins',
    uz: 'Adminlarni tayinlash',
    ru: 'Назначать админов',
    subUz: 'Boshqa admin qo‘shish',
    subRu: 'Добавить другого админа',
    defaultOn: false,
  },
  {
    id: 'manageAdmins',
    uz: 'Adminlarni boshqarish',
    ru: 'Управлять админами',
    subUz: 'Huquqi yo‘q adminlarni tahrirlash',
    subRu: 'Править админов без этого права',
    defaultOn: false,
    ownerOnly: true,
  },
];

export const adminIdsOf = (group) => {
  const fromGroup = Array.isArray(group?.adminIds) ? group.adminIds : [];
  const fromAdmins = Array.isArray(group?.admins)
    ? group.admins.map((row) => row?.userId || row?.id || row)
    : [];
  return [...fromGroup, ...fromAdmins];
};

export const adminTitleOf = (person, group) => {
  const id = idOf(person?.id);
  if (id) {
    const rows = Array.isArray(group?.admins) ? group.admins : [];
    const hit = [...rows].reverse().find((row) => idOf(row?.userId || row?.id) === id);
    const fromGroup = String(hit?.title || '').trim();
    if (fromGroup) return fromGroup;
  }
  return String(person?.adminTitle || '').trim();
};

const RANK = {
  [GROUP_ROLE.owner]: 3,
  [GROUP_ROLE.admin]: 2,
  [GROUP_ROLE.member]: 1,
};

const idOf = (value) => String(value || '').trim().toLowerCase();

const asIdSet = (list) => {
  const set = new Set();
  (Array.isArray(list) ? list : []).forEach((row) => {
    const id = idOf(row);
    if (id) set.add(id);
  });
  return set;
};

export const groupRoleOf = ({ userId, ownerId, adminIds = [] }) => {
  const id = idOf(userId);
  if (!id) return GROUP_ROLE.member;
  if (id === idOf(ownerId)) return GROUP_ROLE.owner;
  if (asIdSet(adminIds).has(id)) return GROUP_ROLE.admin;
  return GROUP_ROLE.member;
};

export const isGroupStaff = (role) =>
  role === GROUP_ROLE.owner || role === GROUP_ROLE.admin;

export const adminRightsOf = (group, userId) => {
  const id = idOf(userId);
  if (!id) return {};
  const rows = Array.isArray(group?.admins) ? group.admins : [];
  const hit = [...rows].reverse().find((row) => idOf(row?.userId || row?.id) === id);
  if (!hit) return {};
  const rights = hit.rights;
  if (!rights || typeof rights !== 'object' || Array.isArray(rights)) {
    const fallback = {};
    GROUP_ADMIN_RIGHTS.forEach((row) => {
      if (row.defaultOn === true) fallback[row.id] = true;
    });
    return fallback;
  }
  const next = {};
  GROUP_ADMIN_RIGHTS.forEach((row) => {
    if (rights[row.id] === true) next[row.id] = true;
    else if (rights[row.id] !== false && row.defaultOn === true) {
      next[row.id] = true;
    }
  });
  return next;
};

/** Ega yoki appointAdmins / manageAdmins: huquq oynasini ochish. manageAdmins faqat ega beradi. */
export const canGrantAdminRights = ({ group, meId } = {}) => {
  const me = idOf(meId);
  if (!me) return false;
  if (groupRoleOf({
    userId: me,
    ownerId: group?.ownerId,
    adminIds: adminIdsOf(group),
  }) === GROUP_ROLE.owner) return true;
  const mine = adminRightsOf(group, me);
  return mine.appointAdmins === true || mine.manageAdmins === true;
};

export const grantableAdminRights = ({ group, meId, draft = {} } = {}) => {
  const allowed = canGrantAdminRights({ group, meId });
  const owner = groupRoleOf({
    userId: meId,
    ownerId: group?.ownerId,
    adminIds: adminIdsOf(group),
  }) === GROUP_ROLE.owner;
  const next = {};
  GROUP_ADMIN_RIGHTS.forEach((row) => {
    if (row.ownerOnly && !owner) {
      next[row.id] = false;
      return;
    }
    next[row.id] = allowed && draft[row.id] === true;
  });
  return next;
};

export const grantableAdminRightRows = ({ group, meId } = {}) => {
  if (!canGrantAdminRights({ group, meId })) return [];
  const owner = groupRoleOf({
    userId: meId,
    ownerId: group?.ownerId,
    adminIds: adminIdsOf(group),
  }) === GROUP_ROLE.owner;
  return owner ? GROUP_ADMIN_RIGHTS : GROUP_ADMIN_RIGHTS.filter((row) => row.ownerOnly !== true);
};

export const applyGroupAdmins = (group, payload) => {
  if (!group?.id || String(group.id) !== String(payload?.groupId || '')) return group;
  const adminIds = Array.isArray(payload?.adminIds) ? payload.adminIds : group.adminIds;
  const admins = Array.isArray(payload?.admins) ? payload.admins : group.admins;
  return { ...group, adminIds, admins };
};

export const groupCanWipeMessage = ({
  meId,
  senderId,
  ownerId,
  group,
}) => {
  const me = idOf(meId);
  const sender = idOf(senderId);
  if (!me) return false;
  if (sender && me === sender) return true;
  if (me === idOf(ownerId || group?.ownerId)) return true;
  return adminRightsOf(group, me).deleteMessages === true;
};

export const pinAccessOf = (group) => (
  String(group?.pinAccess || 'admins').trim().toLowerCase() === 'all' ? 'all' : 'admins'
);

export const groupCanPinMessage = ({ meId, ownerId, group }) => {
  const me = idOf(meId);
  if (!me) return false;
  if (pinAccessOf(group) === 'all') return true;
  if (me === idOf(ownerId || group?.ownerId)) return true;
  return adminRightsOf(group, me).pinMessage === true;
};

export const writeUntilActive = (raw) => {
  const until = String(raw || '').trim();
  if (!until) return '';
  if (until === 'forever') return 'forever';
  const at = Date.parse(until);
  if (!Number.isFinite(at) || at <= Date.now()) return '';
  return until;
};

export const writeUntilOf = (person, group, selfId = '') => {
  const id = idOf(person?.id || person);
  const fromPerson = writeUntilActive(person?.writeUntil);
  if (fromPerson) return fromPerson;
  const rows = Array.isArray(group?.writeBans) ? group.writeBans : [];
  if (id) {
    const hit = [...rows].reverse().find((row) => idOf(row?.userId || row?.id) === id);
    const fromRow = writeUntilActive(hit?.until);
    if (fromRow) return fromRow;
  }
  if (id && id === idOf(selfId || '')) {
    return writeUntilActive(group?.writeRestrictedUntil);
  }
  return '';
};

const WRITE_DURATION_IDS = new Set(['30m', '1h', '4h', '8h', '1d', '1w', '1mo', 'forever']);

const durationIdOk = (raw) => {
  const id = String(raw || '').trim();
  return WRITE_DURATION_IDS.has(id) ? id : '';
};

export const writeDurationOf = (person, group, selfId = '') => {
  if (!writeUntilOf(person, group, selfId)) return '';
  const fromPerson = durationIdOk(person?.writeDuration);
  if (fromPerson) return fromPerson;
  const id = idOf(person?.id || person);
  const rows = Array.isArray(group?.writeBans) ? group.writeBans : [];
  if (id) {
    const hit = [...rows].reverse().find((row) => idOf(row?.userId || row?.id) === id);
    const fromRow = durationIdOk(hit?.duration);
    if (fromRow) return fromRow;
    if (writeUntilActive(hit?.until) === 'forever') return 'forever';
  }
  return '';
};

export const writeAccessOf = (group) => {
  const value = String(group?.writeAccess || 'all').trim().toLowerCase();
  if (value === 'admins' || value === 'none') return value;
  return 'all';
};

export const groupCanWrite = ({ meId, group } = {}) => {
  const me = idOf(meId);
  if (!me) return false;
  const role = groupRoleOf({
    userId: me,
    ownerId: group?.ownerId,
    adminIds: adminIdsOf(group),
  });
  if (role === GROUP_ROLE.owner) return true;
  const access = writeAccessOf(group);
  if (access === 'all') return true;
  if (access === 'none') return false;
  return role === GROUP_ROLE.admin;
};

export const allowMediaOf = (group) => group?.allowMedia !== false;

export const groupCanSendMedia = ({ meId, group } = {}) => {
  if (allowMediaOf(group)) return true;
  const me = idOf(meId);
  return Boolean(me && me === idOf(group?.ownerId));
};

export const applyGroupSettings = (group, payload) => {
  if (!group?.id || idOf(group.id) !== idOf(payload?.groupId)) return group;
  let next = group;
  if (payload.writeAccess != null) {
    next = { ...next, writeAccess: writeAccessOf(payload) };
  }
  if (payload.allowMedia !== undefined) {
    next = { ...next, allowMedia: payload.allowMedia !== false };
  }
  if (payload.pinAccess != null) {
    next = { ...next, pinAccess: pinAccessOf(payload) };
  }
  if (payload.name != null) next = { ...next, name: String(payload.name || '').trim() };
  if (payload.description != null) next = { ...next, description: String(payload.description || '') };
  if (payload.avatar !== undefined) next = { ...next, avatar: String(payload.avatar || '') };
  if (payload.visibility === 'public' || payload.visibility === 'secret') {
    next = { ...next, visibility: payload.visibility };
  }
  if (payload.username !== undefined) next = { ...next, username: String(payload.username || '') };
  if (payload.secretToken !== undefined) next = { ...next, secretToken: String(payload.secretToken || '') };
  return next;
};

export const applyGroupWriteAccess = (group, payload) => applyGroupSettings(group, payload);

export const applyGroupWriteBan = (group, payload, selfId = '') => {
  if (!group?.id || String(group.id) !== String(payload?.groupId || '')) return group;
  const uid = idOf(payload?.userId);
  if (!uid) return group;
  const until = payload?.off === true ? '' : writeUntilActive(payload?.until);
  const duration = until ? (durationIdOk(payload?.duration) || (until === 'forever' ? 'forever' : '')) : '';
  const members = (Array.isArray(group.members) ? group.members : []).map((person) => {
    if (idOf(person?.id) !== uid) return person;
    if (!until) {
      const next = { ...person };
      delete next.writeUntil;
      delete next.writeDuration;
      return next;
    }
    return { ...person, writeUntil: until, ...(duration ? { writeDuration: duration } : {}) };
  });
  const bans = (Array.isArray(group.writeBans) ? group.writeBans : []).filter(
    (row) => idOf(row?.userId || row?.id) !== uid
  );
  if (until) bans.push({ userId: uid, until, ...(duration ? { duration } : {}) });
  const mine = idOf(selfId) === uid;
  return {
    ...group,
    members,
    writeBans: bans,
    writeRestrictedUntil: mine ? until : writeUntilActive(group.writeRestrictedUntil),
  };
};

export const groupMemberPowers = ({
  meId,
  targetId,
  ownerId,
  adminIds = [],
  group,
}) => {
  const me = idOf(meId);
  const target = idOf(targetId);
  const self = Boolean(me) && Boolean(target) && me === target;
  const meRole = groupRoleOf({ userId: me, ownerId, adminIds });
  const targetRole = groupRoleOf({ userId: target, ownerId, adminIds });
  const staff = isGroupStaff(meRole);
  const below = RANK[meRole] > RANK[targetRole];
  const rights = adminRightsOf(group, me);
  const canRestrict = meRole === GROUP_ROLE.owner
    || (meRole === GROUP_ROLE.admin && rights.restrictMembers === true);
  const canKick = meRole === GROUP_ROLE.owner
    || (meRole === GROUP_ROLE.admin && rights.kickMembers === true);
  const canBlock = meRole === GROUP_ROLE.owner
    || (meRole === GROUP_ROLE.admin && rights.blockMembers === true);
  const canAppoint = meRole === GROUP_ROLE.owner
    || (meRole === GROUP_ROLE.admin && rights.appointAdmins === true);
  const targetManagesAdmins = adminRightsOf(group, target).manageAdmins === true;
  const canManage = meRole === GROUP_ROLE.owner
    || (meRole === GROUP_ROLE.admin
      && rights.manageAdmins === true
      && targetRole === GROUP_ROLE.admin
      && !targetManagesAdmins);

  return {
    viewProfile: !self,
    message: !self,
    promoteAdmin: !self && canAppoint && targetRole === GROUP_ROLE.member,
    manageAdmin: !self && canManage && targetRole === GROUP_ROLE.admin,
    restrict: !self && canRestrict && below,
    kick: !self && ((canKick && below) || (canManage && targetRole === GROUP_ROLE.admin)),
    block: !self && canBlock && (below || (canManage && targetRole === GROUP_ROLE.admin)),
  };
};
