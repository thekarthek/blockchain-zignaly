const fs = require('fs/promises');
const { Blockchain } = require('../core/Blockchain');

/** @see tests/storage/persistence.test.js */
async function saveChain(filePath, blockchain) {
  const data = JSON.stringify(blockchain.toJSON());
  await fs.writeFile(filePath, data, 'utf8');
}

async function loadChain(filePath, minerAddress) {
  const data = await fs.readFile(filePath, 'utf8');
  const parsed = JSON.parse(data);
  return Blockchain.fromJSON(parsed, minerAddress);
}

module.exports = { saveChain, loadChain };
