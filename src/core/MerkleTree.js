const { sha256 } = require('../crypto/hash');

/** @see tests/unit/core/MerkleTree.test.js */
class MerkleTree {
  constructor(leaves = []) {
    this.leaves = leaves;
    this.layers = [];
    if (leaves.length === 0) {
      this.root = null;
      return;
    }

    let currentLayer = leaves.map(leaf => sha256(leaf));
    this.layers.push(currentLayer);

    while (currentLayer.length > 1) {
      const nextLayer = [];
      // If the current layer has an odd number of elements, duplicate the last element
      if (currentLayer.length % 2 !== 0) {
        currentLayer.push(currentLayer[currentLayer.length - 1]);
      }
      for (let i = 0; i < currentLayer.length; i += 2) {
        nextLayer.push(sha256(currentLayer[i] + currentLayer[i + 1]));
      }
      currentLayer = nextLayer;
      this.layers.push(currentLayer);
    }
    this.root = this.layers[this.layers.length - 1][0];
  }

  getProof(index) {
    if (index < 0 || index >= this.leaves.length) {
      return null;
    }
    const proof = [];
    let currIndex = index;
    for (let i = 0; i < this.layers.length - 1; i++) {
      const layer = this.layers[i];
      const isRight = currIndex % 2 !== 0;
      const siblingIndex = isRight ? currIndex - 1 : currIndex + 1;
      const siblingHash = siblingIndex < layer.length ? layer[siblingIndex] : layer[currIndex];
      proof.push({
        position: isRight ? 'left' : 'right',
        hash: siblingHash
      });
      currIndex = Math.floor(currIndex / 2);
    }
    return proof;
  }

  static verify(leaf, proof, root) {
    if (!leaf || !proof || !root) return false;
    let currentHash = sha256(leaf);
    for (const node of proof) {
      if (node.position === 'left') {
        currentHash = sha256(node.hash + currentHash);
      } else {
        currentHash = sha256(currentHash + node.hash);
      }
    }
    return currentHash === root;
  }
}

module.exports = { MerkleTree };
