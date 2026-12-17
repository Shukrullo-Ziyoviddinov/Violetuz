'use strict';

const { badRequest } = require('../../../utils/errors');

const resolveClipShare = async () => {
  throw badRequest('Hozircha yuborilmaydi');
};

module.exports = {
  resolveClipShare,
};
