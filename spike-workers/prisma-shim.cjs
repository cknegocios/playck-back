// Um PrismaClient por requisição: em Workers, socket aberto numa requisição não
// pode ser usado por outra. O PrismaService do Nest continua singleton; esta
// casca encaminha cada acesso ao cliente da requisição corrente.
const real = require('../node_modules/@prisma/client/default.js');
const { AsyncLocalStorage } = require('node:async_hooks');
const contexto = (globalThis.__spikeContexto ??= new AsyncLocalStorage());

class PrismaClient {
  constructor() {
    return new Proxy(this, {
      get(alvo, nome, receptor) {
        if (nome in alvo) return Reflect.get(alvo, nome, receptor);
        const cliente = contexto.getStore()?.prisma;
        if (!cliente) return undefined;
        const valor = cliente[nome];
        return typeof valor === 'function' ? valor.bind(cliente) : valor;
      },
    });
  }
}

module.exports = { ...real, PrismaClient, __PrismaReal: real.PrismaClient };
