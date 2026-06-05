const ws = require('ws');
const { Block } = require('../core/Block');
const { Transaction } = require('../core/Transaction');

const MESSAGE_TYPES = {
  CHAIN: 'CHAIN',
  TRANSACTION: 'TRANSACTION'
};

/** @see tests/network/p2p.test.js */
class P2PServer {
  constructor(blockchain, port) {
    this.blockchain = blockchain;
    this.port = port;
    this.sockets = [];
    this.server = null;
  }

  listen() {
    this.server = new ws.WebSocketServer({ port: this.port });
    this.server.on('connection', (socket) => {
      this.connectSocket(socket);
    });
    this.server.on('close', () => {
      for (const socket of this.sockets) {
        try {
          socket.terminate();
        } catch (e) {
          // Ignore
        }
      }
      this.sockets = [];
    });
    return this;
  }

  connectSocket(socket) {
    this.sockets.push(socket);

    this.sendChain(socket);

    socket.on('message', (message) => {
      this.handleMessage(socket, message);
    });

    socket.on('close', () => {
      this.sockets = this.sockets.filter(s => s !== socket);
    });

    socket.on('error', (err) => {
      // Ignore or log socket error
    });
  }

  connectToPeer(host, port) {
    const socket = new ws.WebSocket(`ws://${host}:${port}`);
    socket.on('open', () => {
      this.connectSocket(socket);
    });
    socket.on('error', (err) => {
      // Ignore or log connection error
    });
  }

  handleMessage(socket, data) {
    try {
      const parsed = JSON.parse(data);
      switch (parsed.type) {
        case MESSAGE_TYPES.CHAIN: {
          const remoteChain = parsed.chain.map(bData => Block.fromJSON(bData));
          this.blockchain.replaceChain(remoteChain);
          break;
        }
        case MESSAGE_TYPES.TRANSACTION: {
          const tx = Transaction.fromJSON(parsed.transaction);
          try {
            this.blockchain.addTransaction(tx);
            this.broadcastTransaction(tx);
          } catch (err) {
            // Transaction could be duplicate or invalid
          }
          break;
        }
      }
    } catch (err) {
      console.error('P2P Message parsing error:', err);
    }
  }

  broadcast(data) {
    const message = JSON.stringify(data);
    for (const socket of this.sockets) {
      if (socket.readyState === ws.WebSocket.OPEN) {
        socket.send(message);
      }
    }
  }

  broadcastTransaction(transaction) {
    this.broadcast({
      type: MESSAGE_TYPES.TRANSACTION,
      transaction: transaction.toJSON()
    });
  }

  broadcastChain() {
    this.broadcast({
      type: MESSAGE_TYPES.CHAIN,
      chain: this.blockchain.chain.map(b => b.toJSON())
    });
  }

  sendChain(socket) {
    if (socket.readyState === ws.WebSocket.OPEN) {
      socket.send(JSON.stringify({
        type: MESSAGE_TYPES.CHAIN,
        chain: this.blockchain.chain.map(b => b.toJSON())
      }));
    }
  }
}


module.exports = { P2PServer };
