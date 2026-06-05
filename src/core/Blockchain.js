const { Mempool } = require('./Mempool');
const { UTXOSet } = require('./UTXOSet');
const { Block, createGenesisBlock } = require('./Block');
const { Transaction } = require('./Transaction');
const { meetsDifficulty } = require('../crypto/hash');
const { publicKeyFingerprint } = require('../crypto/keyPair');
const {
  MINING_REWARD,
  DIFFICULTY_ADJUSTMENT_INTERVAL,
  TARGET_BLOCK_TIME_MS
} = require('../config');

/** @see tests/unit/core/Blockchain*.test.js and tests/integration/* */
class Blockchain {
  constructor(minerAddress, difficulty = 2) {
    this.difficulty = difficulty;
    this.mempool = new Mempool();
    this.utxoSet = new UTXOSet();
    this.chain = [];
    this.createGenesisBlock(minerAddress);
  }

  createGenesisBlock(minerAddress) {
    const coinbaseTx = Transaction.coinbase(minerAddress, MINING_REWARD);
    const genesisBlock = createGenesisBlock(coinbaseTx, this.difficulty);
    genesisBlock.mine();
    this.chain.push(genesisBlock);
    this.utxoSet.applyBlock([coinbaseTx]);
  }

  getLatestBlock() {
    return this.chain[this.chain.length - 1];
  }

  getDifficultyForNextBlock() {
    const lastBlock = this.getLatestBlock();
    // If the chain height is a multiple of DIFFICULTY_ADJUSTMENT_INTERVAL, adjust difficulty
    if (this.chain.length % DIFFICULTY_ADJUSTMENT_INTERVAL === 0 && this.chain.length >= DIFFICULTY_ADJUSTMENT_INTERVAL) {
      const adjustmentBlock = this.chain[this.chain.length - DIFFICULTY_ADJUSTMENT_INTERVAL];
      const timeTaken = lastBlock.timestamp - adjustmentBlock.timestamp;
      const expectedTime = TARGET_BLOCK_TIME_MS * DIFFICULTY_ADJUSTMENT_INTERVAL;
      if (timeTaken < expectedTime / 2) {
        return lastBlock.difficulty + 1;
      } else if (timeTaken > expectedTime * 2) {
        return Math.max(1, lastBlock.difficulty - 1);
      }
    }
    return lastBlock.difficulty;
  }

  validateTransactionInContext(tx, utxoSnapshot = this.utxoSet) {
    if (tx.isCoinbase()) {
      return { valid: true };
    }
    if (!tx.verify()) {
      return { valid: false, reason: 'Invalid transaction signature' };
    }

    const signerPublicKey = tx.signatures._publicKey;
    const signerAddress = publicKeyFingerprint(signerPublicKey);

    let inputSum = 0;
    for (const input of tx.inputs) {
      const key = UTXOSet.key(input.txId, input.outputIndex);
      const utxo = utxoSnapshot.utxos.get(key);
      if (!utxo) {
        return { valid: false, reason: 'Referenced UTXO not found' };
      }
      if (utxo.address !== signerAddress) {
        return { valid: false, reason: 'Transaction input does not belong to the signer' };
      }
      inputSum += utxo.amount;
    }

    let outputSum = 0;
    for (const output of tx.outputs) {
      outputSum += output.amount;
    }

    if (outputSum > inputSum) {
      return { valid: false, reason: 'Outputs exceed inputs' };
    }

    return { valid: true };
  }

  getUtxoSnapshotIncludingMempool(excludeTxId = null) {
    const snapshot = this.utxoSet.clone();
    for (const tx of this.mempool.transactions.values()) {
      if (tx.id !== excludeTxId) {
        snapshot.applyTransaction(tx);
      }
    }
    return snapshot;
  }

  addTransaction(transaction) {
    const snapshot = this.getUtxoSnapshotIncludingMempool();
    const result = this.validateTransactionInContext(transaction, snapshot);
    if (!result.valid) {
      throw new Error(result.reason);
    }
    this.mempool.add(transaction);
  }

  minePendingTransactions(minerAddress) {
    const pendingTransactions = this.mempool.getPending();
    const coinbaseTx = Transaction.coinbase(minerAddress, MINING_REWARD);
    const blockTransactions = [coinbaseTx, ...pendingTransactions];
    const difficulty = this.getDifficultyForNextBlock();
    const nextIndex = this.chain.length;
    const prevBlock = this.getLatestBlock();
    const nextBlock = new Block(
      nextIndex,
      Date.now(),
      blockTransactions,
      prevBlock.hash,
      0,
      difficulty
    );
    nextBlock.mine();

    this.chain.push(nextBlock);
    this.utxoSet.applyBlock(blockTransactions);
    this.mempool.removeMany(pendingTransactions.map(tx => tx.id));

    return nextBlock;
  }

  isChainValid(chain = this.chain) {
    if (!chain || chain.length === 0) return false;
    const genesis = chain[0];
    if (genesis.index !== 0 || genesis.previousHash !== '0') return false;
    if (genesis.hash !== genesis.calculateHash() || !meetsDifficulty(genesis.hash, genesis.difficulty)) {
      return false;
    }

    const tempUtxo = new UTXOSet();
    for (const tx of genesis.transactions) {
      if (tx.isCoinbase()) {
        tempUtxo.applyTransaction(tx);
      } else {
        const res = this.validateTransactionInContext(tx, tempUtxo);
        if (!res.valid) return false;
        tempUtxo.applyTransaction(tx);
      }
    }

    for (let i = 1; i < chain.length; i++) {
      const current = chain[i];
      const prev = chain[i - 1];
      if (!current.isValid(prev)) return false;

      for (const tx of current.transactions) {
        if (tx.isCoinbase()) {
          tempUtxo.applyTransaction(tx);
        } else {
          const res = this.validateTransactionInContext(tx, tempUtxo);
          if (!res.valid) return false;
          tempUtxo.applyTransaction(tx);
        }
      }
    }
    return true;
  }

  getBalance(address) {
    return this.utxoSet.getBalance(address);
  }

  replaceChain(newChain) {
    if (!newChain || newChain.length <= this.chain.length) {
      return false;
    }
    if (!this.isChainValid(newChain)) {
      return false;
    }

    this.chain = newChain;
    // Rebuild UTXO set
    this.utxoSet = new UTXOSet();
    for (const block of newChain) {
      this.utxoSet.applyBlock(block.transactions);
    }

    // Clear confirmed transactions from mempool
    const confirmedTxIds = new Set();
    for (const block of newChain) {
      for (const tx of block.transactions) {
        confirmedTxIds.add(tx.id);
      }
    }
    for (const txId of this.mempool.transactions.keys()) {
      if (confirmedTxIds.has(txId)) {
        this.mempool.remove(txId);
      }
    }
    return true;
  }

  toJSON() {
    return {
      difficulty: this.difficulty,
      chain: this.chain.map(b => b.toJSON()),
      utxoSet: this.utxoSet.toJSON()
    };
  }

  static fromJSON(data, minerAddress) {
    const bc = new Blockchain(minerAddress, data.difficulty);
    bc.chain = data.chain.map(bData => Block.fromJSON(bData));
    bc.utxoSet = UTXOSet.fromJSON(data.utxoSet);
    return bc;
  }
}


module.exports = { Blockchain };
