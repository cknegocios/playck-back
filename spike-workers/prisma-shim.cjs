// Em Workers, socket aberto numa requisição não pode ser usado por outra: o
// PrismaClient é um só, e a conexão vem do contexto da requisição.
const real = require('../node_modules/@prisma/client/default.js');
const { AsyncLocalStorage } = require('node:async_hooks');
const { criarCliente, classeSobre, fabricaDaRequisicao } = require('./cliente-com-adaptador.cjs');
const contexto = (globalThis.__spikeContexto ??= new AsyncLocalStorage());
module.exports = { ...real, PrismaClient: classeSobre((o) => criarCliente(real, fabricaDaRequisicao(contexto), o)) };
