'use strict';

const net = require('net');
const { lookup } = require('dns').promises;

const blockedV4 = (ip) => {
  const parts = ip.split('.').map((item) => Number(item));
  if (parts.length !== 4 || parts.some((item) => !Number.isInteger(item))) return true;
  if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  return false;
};

const isBlockedIp = (ip) => {
  const value = String(ip || '').trim().toLowerCase();
  if (!value) return true;
  if (value.startsWith('::ffff:')) return isBlockedIp(value.slice(7));
  if (net.isIP(value) === 4) return blockedV4(value);
  if (net.isIP(value) === 6) {
    if (value === '::1') return true;
    if (value.startsWith('fe80:')) return true;
    if (value.startsWith('fc') || value.startsWith('fd')) return true;
    return false;
  }
  return true;
};

const hostAllowed = async (hostname) => {
  const host = String(hostname || '').trim().toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost')) return false;
  if (net.isIP(host)) return !isBlockedIp(host);
  try {
    const rows = await lookup(host, { all: true, verbatim: true });
    if (!rows?.length) return false;
    return rows.every((row) => !isBlockedIp(row.address));
  } catch {
    return false;
  }
};

module.exports = {
  isBlockedIp,
  hostAllowed,
};
