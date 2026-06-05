/** @see tests/unit/core/UTXOSet.test.js */
class UTXOSet {
  constructor() {
    this.utxos = new Map();
  }

  static key(txId, outputIndex) {
    return `${txId}:${outputIndex}`;
  }

  add(tx) {
    for (let i = 0; i < tx.outputs.length; i++) {
      const output = tx.outputs[i];
      const key = UTXOSet.key(tx.id, i);
      this.utxos.set(key, {
        txId: tx.id,
        outputIndex: i,
        address: output.address,
        amount: output.amount
      });
    }
  }

  spend(tx) {
    if (tx.isCoinbase()) {
      return;
    }
    for (const input of tx.inputs) {
      const key = UTXOSet.key(input.txId, input.outputIndex);
      this.utxos.delete(key);
    }
  }

  applyTransaction(tx) {
    this.spend(tx);
    this.add(tx);
  }

  applyBlock(transactions) {
    for (const tx of transactions) {
      this.applyTransaction(tx);
    }
  }

  getBalance(address) {
    let balance = 0;
    for (const utxo of this.utxos.values()) {
      if (utxo.address === address) {
        balance += utxo.amount;
      }
    }
    return balance;
  }

  getUnspentForAddress(address) {
    const unspent = [];
    for (const utxo of this.utxos.values()) {
      if (utxo.address === address) {
        unspent.push(utxo);
      }
    }
    return unspent;
  }

  has(txId, outputIndex) {
    return this.utxos.has(UTXOSet.key(txId, outputIndex));
  }

  clone() {
    const copy = new UTXOSet();
    copy.utxos = new Map(this.utxos);
    return copy;
  }

  toJSON() {
    return Array.from(this.utxos.entries());
  }

  static fromJSON(entries) {
    const set = new UTXOSet();
    set.utxos = new Map(entries);
    return set;
  }
}

module.exports = { UTXOSet };
