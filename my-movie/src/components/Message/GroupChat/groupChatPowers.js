/**
 * Guruh ruxsatlari — egasi / admin / oddiy a’zo.
 *
 * Shu fayl guruhdagi kim nima qila olishini belgilaydi (UI ko‘rinishi).
 * Modal va ro‘yxatlar shu yerda hisoblangan flaglarga qarab chiziladi;
 * if (owner) ni komponentlarga tarqatilmaydi.
 *
 * Rollar (yuqoridan pastga): owner > admin > member.
 * Hozir serverda faqat ownerId bor; adminIds keyin keladi, bo‘sh bo‘lsa
 * staff faqat egasi. O‘ziga (self) hech qanday a’zo amali yo‘q.
 *
 * Bu fayl himoya emas: kick/admin API serverda ham shu qoida bilan
 * tekshiriladi. JSX, matn, so‘rov yo‘q — faqat rol va ruxsat.
 */

export const GROUP_ROLE = {
  owner: 'owner',
  admin: 'admin',
  member: 'member',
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
    promoteAdmin: !self && staff && targetRole === GROUP_ROLE.member,
    restrict: !self && staff && below,
    kick: !self && staff && below,
    block: !self && staff,
  };
};
