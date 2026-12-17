'use strict';

const { badRequest } = require('../../../utils/errors');

const resolveTrillerShare = async () => {
  throw badRequest('Hozircha yuborilmaydi');
};

module.exports = {
  resolveTrillerShare,
};
