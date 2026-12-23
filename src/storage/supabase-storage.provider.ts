import { createHash } from 'node:crypto';
import { AwsClient } from 'aws4fetch';
import { parsearChave } from './chave-de-midia';
import {
  CACHE_CONTROL_PRIVADO,
  CACHE_CONTROL_PUBLICO,
  TETO_EXPIRACAO_URL_ASSINADA_SEGUNDOS,
  type SupabaseStorageConfig,
} from './storage.config';
import {
  FalhaDeStorage,
  type MetadadosDoObjeto,
  type ObjetoParaGravar,
  type OperacaoDeStorage,
  type StorageProvider,
  type UsoDoBucket,
  type Visibilidade,
} from './storage-provider.interface';

const PRAZO_MS = 20_000;

/**
 * SPEC-091/E — a mesma porta, no Supabase Storage.
 *
 * O Supabase fala S3, mas não tem permissão por arquivo: quem é público e quem
 * é privado é o **bucket**. Por isso são dois, e o bucket sai da própria chave
 * (o tipo da mídia decide a visibilidade), nunca de quem chama.
 */
export class SupabaseStorageProvider implements StorageProvider {
  private readonly aws: AwsClient;

  constructor(private readonly config: SupabaseStorageConfig) {
    this.aws = new AwsClient({
      accessKeyId: config.key,
      secretAccessKey: config.secret,
      region: config.region,
      service: 's3',
      retries: 2,
    });
  }

  async gravar(objeto: ObjetoParaGravar): Promise<void> {
    const { key, visibilidade } = objeto;
    if (this.visibilidadeDaChave('gravar', key) !== visibilidade) {
      throw new FalhaDeStorage(
        'gravar',
        key,
        new Error('visibilidade diferente da que a chave declara'),
      );
    }
    const corpo = new Uint8Array(objeto.corpo);
    const resposta = await this.pedir('gravar', key, this.enderecoDe(key), {
      method: 'PUT',
      body: corpo,
      headers: {
        'content-type': objeto.contentType,
        'cache-control':
          visibilidade === 'publico'
            ? CACHE_CONTROL_PUBLICO
            : CACHE_CONTROL_PRIVADO,
        'x-amz-content-sha256': createHash('sha256')
          .update(corpo)
          .digest('hex'),
      },
    });
    await this.exigirSucesso('gravar', key, resposta);
  }

  async apagar(key: string): Promise<void> {
    const endereco = this.enderecoDe(key, 'apagar');
    const resposta = await this.pedir('apagar', key, endereco, {
      method: 'DELETE',
    });
    // Apagar o que já não existe é trabalho feito, não erro. Mas só o objeto:
    // `NoSuchBucket` também é 404, e aceitá-lo limparia a fila sem apagar nada.
    await this.exigirSucesso('apagar', key, resposta, true, 'NoSuchKey');
  }

  async metadados(key: string): Promise<MetadadosDoObjeto | null> {
    const endereco = this.enderecoDe(key, 'metadados');
    const resposta = await this.pedir('metadados', key, endereco, {
      method: 'HEAD',
    });
    if (resposta.status === 404) {
      return null;
    }
    await this.exigirSucesso('metadados', key, resposta);
    return {
      tamanhoBytes: Number(resposta.headers.get('content-length') ?? 0),
      contentType: resposta.headers.get('content-type'),
      cacheControl: resposta.headers.get('cache-control'),
      etag: resposta.headers.get('etag'),
    };
  }

  urlPublica(key: string): string {
    const { url, bucketPublico } = this.config;
    return `${url}/storage/v1/object/public/${bucketPublico}/${codificar(key)}`;
  }

  async urlAssinada(
    key: string,
    expiraEmSegundos: number = TETO_EXPIRACAO_URL_ASSINADA_SEGUNDOS,
  ): Promise<string> {
    if (
      !Number.isInteger(expiraEmSegundos) ||
      expiraEmSegundos <= 0 ||
      expiraEmSegundos > TETO_EXPIRACAO_URL_ASSINADA_SEGUNDOS
    ) {
      throw new FalhaDeStorage(
        'assinar',
        key,
        new Error(
          `expiração de ${expiraEmSegundos}s fora do teto de ` +
            `${TETO_EXPIRACAO_URL_ASSINADA_SEGUNDOS}s (AC-010)`,
        ),
      );
    }
    const endereco = new URL(this.enderecoDe(key, 'assinar'));
    endereco.searchParams.set('X-Amz-Expires', String(expiraEmSegundos));
    try {
      // O retorno é credencial de leitura: não logar, não persistir.
      const pedido = await this.aws.sign(endereco.toString(), {
        method: 'GET',
        aws: { signQuery: true },
      });
      return pedido.url;
    } catch (causa) {
      throw new FalhaDeStorage('assinar', key, causa);
    }
  }

  async medirUso(maximoDePaginas: number): Promise<UsoDoBucket> {
    const uso = { objetos: 0, bytes: 0, completo: true };
    let paginas = 0;
    for (const bucket of [
      this.config.bucketPublico,
      this.config.bucketPrivado,
    ]) {
      const rotulo = `(bucket ${bucket})`;
      let token: string | undefined;
      do {
        if (paginas >= maximoDePaginas) {
          return { ...uso, completo: false };
        }
        const endereco = new URL(`${this.config.url}/storage/v1/s3/${bucket}`);
        endereco.searchParams.set('list-type', '2');
        if (token) {
          endereco.searchParams.set('continuation-token', token);
        }
        const resposta = await this.pedir(
          'metadados',
          rotulo,
          endereco.toString(),
          { method: 'GET' },
        );
        await this.exigirSucesso('metadados', rotulo, resposta, false);
        const xml = await resposta.text();
        for (const [, bytes] of xml.matchAll(/<Size>(\d+)<\/Size>/g)) {
          uso.objetos++;
          uso.bytes += Number(bytes);
        }
        token = /<NextContinuationToken>([^<]+)</
          .exec(xml)?.[1]
          .replaceAll('&amp;', '&');
        paginas++;
      } while (token);
    }
    return uso;
  }

  private visibilidadeDaChave(
    operacao: OperacaoDeStorage,
    key: string,
  ): Visibilidade {
    const lida = parsearChave(key);
    if (!lida.valida) {
      throw new FalhaDeStorage(operacao, key, new Error(lida.motivo));
    }
    return lida.chave.visibilidade;
  }

  private enderecoDe(
    key: string,
    operacao: OperacaoDeStorage = 'gravar',
  ): string {
    const { url, bucketPublico, bucketPrivado } = this.config;
    const bucket =
      this.visibilidadeDaChave(operacao, key) === 'publico'
        ? bucketPublico
        : bucketPrivado;
    return `${url}/storage/v1/s3/${bucket}/${codificar(key)}`;
  }

  private async pedir(
    operacao: OperacaoDeStorage,
    key: string,
    endereco: string,
    pedido: RequestInit,
  ): Promise<Response> {
    try {
      return await this.aws.fetch(endereco, {
        ...pedido,
        signal: AbortSignal.timeout(PRAZO_MS),
      });
    } catch (causa) {
      throw new FalhaDeStorage(operacao, key, causa);
    }
  }

  /** `descartar: false` quando quem chama ainda vai ler o corpo. */
  private async exigirSucesso(
    operacao: OperacaoDeStorage,
    key: string,
    resposta: Response,
    descartar = true,
    codigoAceito?: string,
  ): Promise<void> {
    if (resposta.ok) {
      if (descartar) {
        await resposta.body?.cancel();
      }
      return;
    }
    // Só o código do erro: o corpo inteiro repete o endereço do pedido.
    const corpo = await resposta.text().catch(() => '');
    const codigo = /<Code>([^<]{1,80})</.exec(corpo)?.[1] ?? 'sem código';
    if (codigo === codigoAceito) {
      return;
    }
    throw new FalhaDeStorage(
      operacao,
      key,
      new Error(`HTTP ${resposta.status} (${codigo})`),
    );
  }
}

function codificar(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}
