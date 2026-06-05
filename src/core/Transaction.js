const { hashObject } = require('../crypto/hash');
const { signData, verifySignature, publicKeyFingerprint } = require('../crypto/keyPair');
const { COINBASE_TX_ID } = require('../config');

/** @see tests/unit/core/Transaction*.test.js */
class Transaction {
  constructor(inputs = [], outputs = [], timestamp = Date.now()) {
    this.inputs = inputs;
    this.outputs = outputs;
    this.timestamp = timestamp;
    this.signatures = {};
    this.id = this.calculateId();
  }

  static coinbase(recipientAddress, amount, timestamp = null) {
    let ts = timestamp;
    if (ts === null) {
      ts = Date.now();
      if (ts <= Transaction.lastCoinbaseTimestamp) {
        ts = Transaction.lastCoinbaseTimestamp + 1;
      }
      Transaction.lastCoinbaseTimestamp = ts;
    }
    const inputs = [{ txId: COINBASE_TX_ID, outputIndex: 0, signature: null }];
    const outputs = [{ address: recipientAddress, amount }];
    const tx = new Transaction(inputs, outputs, ts);
    tx.id = tx.calculateId();
    return tx;
  }

  static create(senderAddress, recipientAddress, amount, utxos, changeAddress) {
    let accum = 0;
    const selected = [];
    for (const utxo of utxos) {
      if (utxo.address === senderAddress) {
        selected.push(utxo);
        accum += utxo.amount;
        if (accum >= amount) break;
      }
    }

    if (accum < amount) {
      throw new Error('Insufficient balance');
    }

    const inputs = selected.map(utxo => ({
      txId: utxo.txId,
      outputIndex: utxo.outputIndex,
      signature: null,
    }));

    const outputs = [{ address: recipientAddress, amount }];
    const change = accum - amount;
    if (change > 0) {
      outputs.push({ address: changeAddress, amount: change });
    }

    const tx = new Transaction(inputs, outputs);
    tx.id = tx.calculateId();
    return tx;
  }

  calculateId() {
    return hashObject({
      inputs: this.inputs.map(input => ({
        txId: input.txId,
        outputIndex: input.outputIndex,
      })),
      outputs: this.outputs,
      timestamp: this.timestamp,
    });
  }

  getSigningPayload(inputIndex) {
    return this.id;
  }

  sign(privateKey, publicKey) {
    if (this.isCoinbase()) {
      throw new Error('Cannot sign coinbase');
    }
    this.signatures._publicKey = publicKey;
    for (let i = 0; i < this.inputs.length; i++) {
      const payload = this.getSigningPayload(i);
      this.signatures[i] = signData(privateKey, payload);
    }
  }

  verify() {
    if (this.isCoinbase()) {
      return true;
    }
    if (!this.signatures || !this.signatures._publicKey) {
      return false;
    }
    for (let i = 0; i < this.inputs.length; i++) {
      const sig = this.signatures[i];
      if (!sig) {
        return false;
      }
      const payload = this.getSigningPayload(i);
      if (!verifySignature(this.signatures._publicKey, payload, sig)) {
        return false;
      }
    }
    return true;
  }

  isCoinbase() {
    return this.inputs.length === 1 && this.inputs[0].txId === COINBASE_TX_ID;
  }

  spendFromSnapshot(utxoSnapshot) {
    utxoSnapshot.spend(this);
  }

  toJSON() {
    return {
      id: this.id,
      inputs: this.inputs,
      outputs: this.outputs,
      timestamp: this.timestamp,
      signatures: this.signatures,
    };
  }

  static fromJSON(data) {
    const tx = new Transaction(data.inputs, data.outputs, data.timestamp);
    tx.id = data.id;
    tx.signatures = data.signatures || {};
    return tx;
  }
}

Transaction.lastCoinbaseTimestamp = 0;

module.exports = { Transaction };
