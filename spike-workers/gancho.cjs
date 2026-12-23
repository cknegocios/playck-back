// Só no runner: processo filho (seed, CLIs) também usa o conector novo.
const Module = require('node:module');
const { join } = require('node:path');
const original = Module._resolveFilename;
Module._resolveFilename = function (pedido, ...resto) {
  if (pedido === '@prisma/client') return join(__dirname, 'prisma-shim-jest.cjs');
  return original.call(this, pedido, ...resto);
};
