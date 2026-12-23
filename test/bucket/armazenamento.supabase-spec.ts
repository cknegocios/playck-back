import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { montarChave } from '../../src/storage/chave-de-midia';
import { FalhaDeStorage } from '../../src/storage/storage-provider.interface';
import {
  CACHE_CONTROL_PRIVADO,
  CACHE_CONTROL_PUBLICO,
  carregarSupabaseStorageConfig,
} from '../../src/storage/storage.config';
import { SupabaseStorageProvider } from '../../src/storage/supabase-storage.provider';

/**
 * SPEC-091/E — as provas do FIT-006 contra o Supabase Storage de verdade, na
 * versão LOCAL. Escreve e apaga: qualquer outro endereço é recusado já no
 * carregamento, antes do primeiro teste.
 */
const config = carregarSupabaseStorageConfig({
  get: (nome: string) => process.env[nome],
} as ConfigService);
if (new URL(config.url).hostname !== '127.0.0.1') {
  throw new Error('Esta suíte só roda contra o Supabase local.');
}
const provider = new SupabaseStorageProvider(config);

const EMPRESA = 'f17006f1-7006-4f17-8006-f17006f17006';
const imagem = readFileSync(
  join(__dirname, '..', 'fixtures', 'webp', 'valido-vp8-lossy.webp'),
);

function chave(tipo: 'quadra' | 'perfil', corpo: Buffer = imagem): string {
  return montarChave({
    companyId: EMPRESA,
    tipo,
    recursoId: 'c3d4e5f6-33ef-4333-8333-3f3e3d3c3b3a',
    sha256: createHash('sha256').update(corpo).digest('hex'),
  })!;
}

function subir(tipo: 'quadra' | 'perfil'): Promise<void> {
  return provider.gravar({
    key: chave(tipo),
    corpo: imagem,
    contentType: 'image/webp',
    visibilidade: tipo === 'quadra' ? 'publico' : 'privado',
  });
}

jest.setTimeout(60_000);

describe('SPEC-091/E — Supabase Storage', () => {
  beforeAll(() => Promise.all([subir('quadra'), subir('perfil')]));
  afterAll(() =>
    Promise.all([
      provider.apagar(chave('quadra')),
      provider.apagar(chave('perfil')),
    ]),
  );

  it('o público abre sem credencial, byte a byte, com o cache pedido', async () => {
    const r = await fetch(provider.urlPublica(chave('quadra')));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/webp');
    expect(r.headers.get('cache-control')).toContain('max-age=3600');
    expect(Buffer.from(await r.arrayBuffer()).equals(imagem)).toBe(true);
  });

  it('o privado não abre por nenhum endereço sem assinatura', async () => {
    const key = chave('perfil');
    const assinada = await provider.urlAssinada(key);
    const tentativas = [
      provider.urlPublica(key),
      provider
        .urlPublica(key)
        .replace(config.bucketPublico, config.bucketPrivado),
      assinada.split('?')[0],
    ];
    for (const url of tentativas) {
      expect((await fetch(url)).status).toBeGreaterThanOrEqual(400);
    }
    const r = await fetch(assinada);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe(CACHE_CONTROL_PRIVADO);
  });

  it('a assinatura expira, e não serve para outro arquivo', async () => {
    const curta = await provider.urlAssinada(chave('perfil'), 3);
    expect((await fetch(curta)).status).toBe(200);
    const outra = curta.replace('/perfil/', '/professor/');
    // 403 é assinatura recusada; 404 seria só arquivo que não existe.
    expect((await fetch(outra)).status).toBe(403);
    await new Promise((r) => setTimeout(r, 5_000));
    expect((await fetch(curta)).status).toBeGreaterThanOrEqual(400);
  });

  it('metadados, reenvio e medição', async () => {
    const antes = await provider.medirUso(10);
    await subir('quadra');
    expect(await provider.medirUso(10)).toEqual(antes);
    expect(antes).toMatchObject({ completo: true });
    expect(antes.objetos).toBeGreaterThanOrEqual(2);
    expect(await provider.metadados(chave('quadra'))).toMatchObject({
      tamanhoBytes: imagem.length,
      contentType: 'image/webp',
      cacheControl: CACHE_CONTROL_PUBLICO,
    });
    expect((await provider.medirUso(1)).completo).toBe(false);
  });

  it('apagar some com o objeto, e repetir não é erro', async () => {
    const corpo = Buffer.from('outro conteúdo');
    const key = chave('perfil', corpo);
    await provider.gravar({
      key,
      corpo,
      contentType: 'image/webp',
      visibilidade: 'privado',
    });
    await provider.apagar(key);
    expect(await provider.metadados(key)).toBeNull();
    await expect(provider.apagar(key)).resolves.toBeUndefined();
  });

  it('recusa o que poria arquivo no lugar errado, e traduz a falha', async () => {
    const corpo = imagem;
    const contentType = 'image/webp';
    await expect(
      provider.gravar({
        key: chave('perfil'),
        corpo,
        contentType,
        visibilidade: 'publico',
      }),
    ).rejects.toBeInstanceOf(FalhaDeStorage);
    await expect(provider.apagar('empresas/x')).rejects.toBeInstanceOf(
      FalhaDeStorage,
    );
    await expect(provider.urlAssinada(chave('perfil'), 901)).rejects.toThrow(
      /AC-010/,
    );
    const semBucket = new SupabaseStorageProvider({
      ...config,
      bucketPublico: 'nao-existe',
    });
    await expect(
      semBucket.gravar({
        key: chave('quadra'),
        corpo,
        contentType,
        visibilidade: 'publico',
      }),
    ).rejects.toThrow(/HTTP 4/);
    await expect(semBucket.apagar(chave('quadra'))).rejects.toThrow(
      /NoSuchBucket/,
    );
  });
});
