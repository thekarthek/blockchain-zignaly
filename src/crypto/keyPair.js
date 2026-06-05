const crypto = require('crypto');
const { sha256 } = require('./hash');

/** @see tests/unit/crypto/keyPair.test.js */
function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'secp256k1',
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });
  return { publicKey, privateKey };
}

function signData(privateKey, data) {
  const sign = crypto.createSign('SHA256');
  sign.update(data);
  sign.end();
  return sign.sign(privateKey, 'hex');
}

function verifySignature(publicKey, data, signature) {
  try {
    const verify = crypto.createVerify('SHA256');
    verify.update(data);
    verify.end();
    return verify.verify(publicKey, signature, 'hex');
  } catch (e) {
    return false;
  }
}

function publicKeyFingerprint(publicKey) {
  return sha256(publicKey).substring(0, 16);
}

module.exports = { generateKeyPair, signData, verifySignature, publicKeyFingerprint };
