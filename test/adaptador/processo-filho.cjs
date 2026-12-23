// SPEC-091 — `node --require`: o seed e as CLIs que os testes abrem em outro
// processo também usam o conector do Worker.
const Module = require('node:module');
const { join } = require('node:path');
const resolver = Module._resolveFilename;
Module._resolveFilename = function (pedido, ...resto) {
  return pedido === '@prisma/client'
    ? join(__dirname, 'prisma-client-com-conector.cjs')
    : resolver.call(this, pedido, ...resto);
};
