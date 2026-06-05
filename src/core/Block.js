const { sha256, meetsDifficulty } = require('../crypto/hash');
const { MerkleTree } = require('./MerkleTree');

/** @see tests/unit/core/Block*.test.js */
class Block {
  constructor(
    index,
    timestamp,
    transactions,
    previousHash,
    nonce = 0,
    difficulty = 2,
    hash = null
  ) {
    this.index = index;
    this.timestamp = timestamp;
    this.transactions = transactions;
    this.previousHash = previousHash;
    this.nonce = nonce;
    this.difficulty = difficulty;
    this.merkleRoot = this.computeMerkleRoot();
    this.hash = hash || this.calculateHash();
  }

  computeMerkleRoot() {
    if (!this.transactions || this.transactions.length === 0) {
      return null;
    }
    const leaves = this.transactions.map(tx => tx.id);
    const tree = new MerkleTree(leaves);
    return tree.root;
  }

  calculateHash() {
    return sha256(
      `${this.index}${this.timestamp}${this.previousHash}${this.nonce}${this.difficulty}${this.merkleRoot}`
    );
  }

  mine() {
    this.merkleRoot = this.computeMerkleRoot();
    this.hash = this.calculateHash();
    while (!meetsDifficulty(this.hash, this.difficulty)) {
      this.nonce++;
      this.hash = this.calculateHash();
    }
  }

  isValid(previousBlock) {
    if (this.merkleRoot !== this.computeMerkleRoot()) {
      return false;
    }
    if (this.hash !== this.calculateHash()) {
      return false;
    }
    if (!meetsDifficulty(this.hash, this.difficulty)) {
      return false;
    }
    if (previousBlock) {
      if (this.index !== previousBlock.index + 1) {
        return false;
      }
      if (this.previousHash !== previousBlock.hash) {
        return false;
      }
    }
    return true;
  }

  toJSON() {
    return {
      index: this.index,
      timestamp: this.timestamp,
      transactions: this.transactions.map(tx => tx.toJSON()),
      previousHash: this.previousHash,
      nonce: this.nonce,
      difficulty: this.difficulty,
      merkleRoot: this.merkleRoot,
      hash: this.hash,
    };
  }

  static fromJSON(data) {
    const { Transaction } = require('./Transaction');
    const txs = data.transactions.map(txData => Transaction.fromJSON(txData));
    const block = new Block(
      data.index,
      data.timestamp,
      txs,
      data.previousHash,
      data.nonce,
      data.difficulty,
      data.hash
    );
    block.merkleRoot = data.merkleRoot;
    return block;
  }
}

function createGenesisBlock(coinbaseTx, difficulty = 2) {
  return new Block(0, 1718000000000, [coinbaseTx], '0', 0, difficulty);
}


module.exports = { Block, createGenesisBlock };
