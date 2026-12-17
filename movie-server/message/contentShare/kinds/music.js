'use strict';

const { badRequest } = require('../../../utils/errors');

const resolveMusicShare = async () => {
  throw badRequest('Hozircha yuborilmaydi');
};

module.exports = {
  resolveMusicShare,
};
