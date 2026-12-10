/**
 * Guruh ruxsatlari — egasi / admin / oddiy a’zo.
 *
 * Shu fayl guruhdagi kim nima qila olishini belgilaydi (UI ko‘rinishi).
 * Modal va ro‘yxatlar shu yerda hisoblangan flaglarga qarab chiziladi;
 * if (owner) ni komponentlarga tarqatilmaydi.
 *
 * Rollar (yuqoridan pastga): owner > admin > member.
 * Adminlarni faqat egasi tayinlaydi. adminIds / adminTitle guruh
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

/** Huquq tugmalari — saqlash keyingi qadam. */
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
  const merged = {};
  rows.forEach((row) => {
    if (idOf(row?.userId || row?.id) !== id) return;
    const rights = row?.rights;
    if (!rights || typeof rights !== 'object' || Array.isArray(rights)) return;
    Object.keys(rights).forEach((key) => {
      if (rights[key] === true) merged[key] = true;
    });
  });
  return merged;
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

export const groupMemberPowers = ({
  meId,
  targetId,
  ownerId,
  adminIds = [],
}) => {
  const me = idOf(meId);
  const target = idOf(targetId);
  const self = Boolean(me) && Boolean(target) && me === target;
  const meRole = groupRoleOf({ userId: me, ownerId, adminIds });
  const targetRole = groupRoleOf({ userId: target, ownerId, adminIds });
  const staff = isGroupStaff(meRole);
  const below = RANK[meRole] > RANK[targetRole];

  return {
    viewProfile: !self,
    message: !self,
    promoteAdmin: !self && meRole === GROUP_ROLE.owner && targetRole === GROUP_ROLE.member,
    manageAdmin: !self && meRole === GROUP_ROLE.owner && targetRole === GROUP_ROLE.admin,
    restrict: !self && staff && below,
    kick: !self && staff && below,
    block: !self && staff,
  };
};
