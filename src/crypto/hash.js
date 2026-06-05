const crypto = require('crypto');

/** @see tests/unit/crypto/hash.test.js */
function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hashObject(obj) {
  return sha256(JSON.stringify(obj));
}

function meetsDifficulty(hash, difficulty) {
  if (difficulty <= 0) return true;
  return hash.startsWith('0'.repeat(difficulty));
}

module.exports = { sha256, hashObject, meetsDifficulty };
