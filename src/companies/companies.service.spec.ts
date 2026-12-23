import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { CompaniesService } from './companies.service';

/** O texto exato que o super admin lê (literal: o teste prende a frase). */
const MSG_GESTOR =
  'Este e-mail já está em uso na plataforma. Um gestor precisa de um e-mail que nenhuma outra conta use.';
import { LevelsService } from '../people/levels.service';
import {
  type ContaNoDuble,
  findFirstSobre,
  restaurarChaveDoEmailACadaTeste,
  wheresDasChamadas,
} from '../../test/utils/spec-086-contas-no-duble';

/**
 * SPEC-085/AC-002 — **o bcrypt passa por um espião que ainda hasheia de
 * verdade.** "O bcrypt nem roda" com e-mail ocupado só se prova olhando o
 * `hash`; sem o espião, mover o hash para antes da pré-conferência ficou
 * verde na 1ª rodada da validação (M08). O `compare` do AC-001 continua real.
 */
jest.mock('bcrypt', () => {
  const real = jest.requireActual<typeof import('bcrypt')>('bcrypt');
  return {
    ...real,
    hash: jest.fn((dado: string, custo: number) => real.hash(dado, custo)),
  };
});

// TEST-002 (SPEC-002): unit tests de MOD-002 com PrismaService mockado —
// $transaction simulado chamando o callback direto com um objeto `tx`
// próprio, o suficiente para provar que create/create do admin só
// acontecem dentro da transação (nunca fora dela).

interface TxMock {
  // `findUnique` entrou em SPEC-009:TASK-000: a criação de empresa agora
  // gera `slug` único e consulta colisão dentro da própria transação.
  empresa: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
  // SPEC-086 — a trava do e-mail (`$queryRaw`) e a conferência sob ela
  // (`findFirst`), as duas primeiras instruções da transação.
  usuario: { create: jest.Mock; findFirst: jest.Mock };
  $queryRaw: jest.Mock;
  // SPEC-010: empresa nova nasce com o horário padrão dos 7 dias.
  horarioFuncionamento: { createMany: jest.Mock };
  // SPEC-075/D7: empresa nova nasce com os três níveis padrão.
  nivel: { createMany: jest.Mock };
  // SPEC-020/TASK-008: editar a empresa sincroniza o catálogo de esportes,
  // e a sincronização precisa saber o que já existe e o que está em uso.
  esporteDeQuadra: {
    findMany: jest.Mock;
    create: jest.Mock;
    deleteMany: jest.Mock;
  };
  quadra: { findMany: jest.Mock };
}

/**
 * SPEC-020/TASK-008 — **toda empresa que sai do serviço passa por
 * `comEsportes`**, que lê a relação `esportesQuadra`.
 *
 * O serviço NÃO tolera a relação ausente, de propósito: tolerar esconderia
 * exatamente o defeito de esquecer o `include` numa consulta nova, e o
 * sintoma apareceria em produção como `esportes: []` — uma lista vazia que
 * parece dado, não erro.
 */
const SEM_CATALOGO = { esportesQuadra: [] as { nome: string }[] };

function buildPrismaMock() {
  const tx: TxMock = {
    // Padrão: nenhum slug colidindo. Um teste específico sobrescreve para
    // provar o caminho de colisão.
    empresa: {
      create: jest.fn(),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue(SEM_CATALOGO),
    },
    usuario: {
      create: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
    // SPEC-010: empresa nova nasce com o horário padrão dos 7 dias, na
    // mesma transação.
    horarioFuncionamento: {
      createMany: jest.fn().mockResolvedValue({ count: 7 }),
    },
    nivel: { createMany: jest.fn().mockResolvedValue({ count: 3 }) },
    // SPEC-020/TASK-008 — o padrão é "empresa sem catálogo nenhum": quem
    // testa remoção ou uso sobrescreve. Deixar o padrão vazio faz o caminho
    // de adicionar ser o exercitado por omissão, que é o mais comum.
    esporteDeQuadra: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    quadra: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const prisma = {
    empresa: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    usuario: {
      // SPEC-016: a busca do gestor amarra id + empresa + papel no WHERE.
      findFirst: jest.fn(),
      findMany: jest.fn(),
      // SPEC-085: o gestor adicional. Desde a SPEC-086 o insert é feito
      // dentro de uma transação (a da trava do e-mail); o dublê de `tx`
      // delega a este, para os testes da 085 continuarem olhando aqui.
      create: jest.fn(),
    },
    $transaction: jest.fn((callback: (tx: TxMock) => unknown) => callback(tx)),
  };
  return { prisma: prisma as unknown as PrismaService, tx };
}

describe('CompaniesService', () => {
  let prisma: PrismaService;
  let tx: ReturnType<typeof buildPrismaMock>['tx'];
  let service: CompaniesService;
  // SPEC-016/INV-031: MOD-002 não escreve senha nem sessão — delega a
  // MOD-001. O mock existe para provar a delegação, não o efeito.
  let auth: { gerarSenhaTemporariaParaUsuario: jest.Mock };

  beforeEach(() => {
    const built = buildPrismaMock();
    prisma = built.prisma;
    tx = built.tx;
    auth = {
      gerarSenhaTemporariaParaUsuario: jest.fn().mockResolvedValue({
        senhaTemporaria: 'pck-ABC234',
        expiraEm: new Date('2026-09-01T00:00:00.000Z'),
      }),
    };
    service = new CompaniesService(
      prisma,
      auth as unknown as ConstructorParameters<typeof CompaniesService>[1],
      // SPEC-018/TASK-006 — o resolvedor de logo. Aqui ele é o caso "sem
      // upload": devolve a `logo_url` como está, que é o comportamento da
      // AC-013 e o único que estas suítes exercitam.
      {
        resolver: (empresa: { logoUrl: string | null }) => ({
          logoUrl: empresa.logoUrl,
        }),
      } as unknown as ConstructorParameters<typeof CompaniesService>[2],
      // SPEC-075/D7 — o LevelsService de verdade: ele só delega ao `tx`.
      new LevelsService(prisma),
    );
  });

  describe('list', () => {
    it('retorna dado paginado (REQ-001)', async () => {
      (prisma.empresa.findMany as jest.Mock).mockResolvedValue([
        { id: 'e1', ...SEM_CATALOGO },
      ]);
      (prisma.empresa.count as jest.Mock).mockResolvedValue(1);

      const result = await service.list({ page: 2, pageSize: 10 });

      expect(prisma.empresa.findMany).toHaveBeenCalledWith({
        skip: 10,
        take: 10,
        orderBy: { createdAt: 'desc' },
        // SPEC-020/TASK-008 — a consulta traz o catálogo junto. Fixar a forma
        // aqui é o que impede alguém remover o `include` e a resposta virar
        // `esportes: []` sem nenhum teste reclamar — uma lista vazia parece
        // dado, não erro.
        include: {
          esportesQuadra: { select: { nome: true }, orderBy: { ordem: 'asc' } },
        },
      });
      expect(result).toEqual({
        // SPEC-020/TASK-008 — `esportes` sai do catálogo, e a relação
        // `esportesQuadra` NÃO aparece: mandá-la junto criaria duas fontes
        // para a mesma pergunta, que é o que a INV-057 desfaz.
        data: [{ id: 'e1', esportes: [] }],
        page: 2,
        pageSize: 10,
        total: 1,
      });
    });
  });

  describe('create', () => {
    const dto = {
      nome: 'Smart Tennis',
      esportes: ['tenis'],
      adminInicial: {
        nome: 'Admin',
        email: 'admin@x.com',
        senha: 'senha-forte',
      },
    };

    // SPEC-009:TASK-000 — o slug vira parte do link público de
    // auto-cadastro (`/cadastro/<slug>`), então precisa ser derivado do
    // nome e único.
    it('deriva slug do nome, sem acento nem símbolo (SPEC-009)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);
      tx.empresa.create.mockResolvedValue({ id: 'e1', ...SEM_CATALOGO });
      tx.usuario.create.mockResolvedValue({ id: 'u1' });

      await service.create({ ...dto, nome: 'Tênis Clube & Cia.' });

      expect(tx.empresa.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ slug: 'tenis-clube-cia' }),
        }),
      );
    });

    it('desempata slug quando dois nomes geram o mesmo (SPEC-009)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);
      // Primeira consulta acha colisão; a seguinte (com sufixo) não.
      tx.empresa.findUnique
        .mockResolvedValueOnce({ id: 'outra-empresa' })
        .mockResolvedValue(null);
      tx.empresa.create.mockResolvedValue({ id: 'e1', ...SEM_CATALOGO });
      tx.usuario.create.mockResolvedValue({ id: 'u1' });

      await service.create({ ...dto, nome: 'Tenis Clube' });

      const primeiraChamada = tx.empresa.create.mock.calls[0] as [
        { data: { slug: string } },
      ];
      const slugUsado = primeiraChamada[0].data.slug;
      expect(slugUsado).not.toBe('tenis-clube');
      expect(slugUsado).toMatch(/^tenis-clube-[a-z0-9]{4}$/);
    });

    it('rejeita nome duplicado com 409 e nunca abre transação (AC-002)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'existing',
      });

      await expect(service.create(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejeita email do admin já cadastrado com 422 e nunca abre transação (AC-001)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue({
        id: 'existing',
      });

      await expect(service.create(dto)).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('cria empresa + admin numa transação e não expõe senhaHash (REQ-002, NFR-002)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);
      // DEF-015 — o dublê passou a trazer a relação porque a consulta real
      // passou a trazê-la. `comEsportes` **não tolera a relação ausente** de
      // propósito (ver o topo deste arquivo): tolerar esconderia o `include`
      // esquecido, e o sintoma em produção seria `esportes: []` — lista
      // vazia parece dado, não erro.
      tx.empresa.create.mockResolvedValue({
        id: 'e1',
        nome: dto.nome,
        status: 'ativa',
        ...SEM_CATALOGO,
      });
      tx.usuario.create.mockResolvedValue({
        id: 'u1',
        nome: 'Admin',
        email: 'admin@x.com',
        senhaHash: 'hash-nunca-deveria-aparecer',
        role: 'company_admin',
        companyId: 'e1',
      });

      const result = await service.create(dto);

      expect(tx.empresa.create).toHaveBeenCalledTimes(1);
      expect(tx.usuario.create).toHaveBeenCalledTimes(1);
      // SPEC-075/D7 — os três níveis padrão, da empresa que acabou de nascer,
      // pelo MESMO `tx`. A ordem (níveis antes do admin) é provada no banco,
      // pela sonda da AC-013(b).
      expect(tx.nivel.createMany).toHaveBeenCalledWith({
        data: [
          { companyId: 'e1', nome: 'Iniciante', ordem: 1 },
          { companyId: 'e1', nome: 'Intermediário', ordem: 2 },
          { companyId: 'e1', nome: 'Avançado', ordem: 3 },
        ],
      });
      expect(result.empresa).toEqual({
        id: 'e1',
        nome: dto.nome,
        status: 'ativa',
        esportes: [],
        // `comLogo` sempre acrescenta `logoUrl`, mesmo quando não há logo.
        logoUrl: undefined,
      });
      expect(result.adminUsuario).toEqual({
        id: 'u1',
        nome: 'Admin',
        email: 'admin@x.com',
        role: 'company_admin',
        companyId: 'e1',
      });
      expect(JSON.stringify(result)).not.toContain(
        'hash-nunca-deveria-aparecer',
      );
    });

    it('se a criação do admin falhar dentro da transação, a chamada inteira rejeita (rollback, NFR-002)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);
      tx.empresa.create.mockResolvedValue({ id: 'e1', nome: dto.nome });
      tx.usuario.create.mockRejectedValue(new Error('falha simulada'));

      await expect(service.create(dto)).rejects.toThrow('falha simulada');
    });
  });

  describe('findOne', () => {
    it('lança 404 quando não existe', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.findOne('inexistente')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('retorna a empresa quando existe', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        ...SEM_CATALOGO,
      });

      await expect(service.findOne('e1')).resolves.toEqual({
        id: 'e1',
        // Catálogo vazio vira lista vazia — e a relação NÃO vaza na resposta.
        esportes: [],
      });
    });
  });

  describe('update', () => {
    it('propaga 404 se a empresa não existe', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.update('e1', { nome: 'Novo nome' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejeita renomear para um nome já usado por outra empresa (INV-005)', async () => {
      (prisma.empresa.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'e1', ...SEM_CATALOGO }) // findOne
        .mockResolvedValueOnce({ id: 'e2' }); // checagem de nome duplicado

      await expect(
        service.update('e1', { nome: 'Nome de Outra Empresa' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('atualiza campos parciais (REQ-004)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValueOnce({
        id: 'e1',
        nome: 'Antigo',
        ...SEM_CATALOGO,
      });
      tx.empresa.update.mockResolvedValue({
        id: 'e1',
        nome: 'Antigo',
        logoUrl: 'https://x.com/logo.png',
        ...SEM_CATALOGO,
      });

      const result = await service.update('e1', {
        logoUrl: 'https://x.com/logo.png',
      });

      // SPEC-020/TASK-008 — a escrita passou para DENTRO da transação, porque
      // sincronizar o catálogo e gravar a coluna precisam acontecer juntos ou
      // não acontecer.
      expect(tx.empresa.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: {
          nome: undefined,
          logoUrl: 'https://x.com/logo.png',
          esportes: undefined,
        },
        include: {
          esportesQuadra: { select: { nome: true }, orderBy: { ordem: 'asc' } },
        },
      });
      // `esportes` ausente no dto NÃO mexe no catálogo: editar só a logo não
      // pode apagar a lista de esportes do clube.
      expect(tx.esporteDeQuadra.deleteMany).not.toHaveBeenCalled();
      expect(tx.esporteDeQuadra.create).not.toHaveBeenCalled();
      expect(result.logoUrl).toBe('https://x.com/logo.png');
    });

    it.each([
      ['null limpa a coluna', null, null],
      [
        'o nosso próprio endereço não é gravado',
        'https://cdn.x/empresas/00000000-0000-4000-8000-000000000000/logo/00000000-0000-4000-8000-000000000000/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp',
        undefined,
      ],
    ])('SPEC-091/E: logoUrl — %s', async (_, enviado, gravado) => {
      const empresa = { id: 'e1', nome: 'X', logoUrl: null, ...SEM_CATALOGO };
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValueOnce(empresa);
      tx.empresa.update.mockResolvedValue(empresa);

      await service.update('e1', { logoUrl: enviado as unknown as string });

      const [[{ data }]] = tx.empresa.update.mock.calls as [
        [{ data: { logoUrl?: string | null } }],
      ];
      expect(data.logoUrl).toBe(gravado);
    });
  });

  /**
   * SPEC-020/TASK-008 — o campo "Esportes" do SAdmin passa a semear e
   * sincronizar o **catálogo**, não só uma coluna que ninguém consulta.
   *
   * Antes disto, um clube nascia com `empresas.esportes` preenchido e o
   * catálogo vazio: o gestor tinha de cadastrar tudo de novo em
   * `/quadras/catalogos`, e o campo do SAdmin parecia funcionar sem fazer
   * nada. Duas listas que não se falam é o que a INV-057 condena.
   */
  /**
   * INV-037 — a chave crua de mídia nunca chega ao cliente.
   *
   * **Estes testes nasceram de uma sabotagem que PASSOU.** Ao provar a
   * TASK-008 eu troquei o retorno de `update` pela linha crua do Prisma, e
   * nenhum teste reclamou — e era esse exatamente o estado do código: `list`
   * e `findOne` removiam `logoKey`, `update` e `updateStatus` devolviam a
   * linha inteira.
   *
   * Invariante cumprida em dois lugares e esquecida no terceiro é a forma
   * mais comum de ela morrer, e a única defesa é o teste perguntar pelo
   * **ausente**, não pelo presente.
   */
  describe('INV-037 — logoKey não sai na resposta', () => {
    /**
     * **DEF-015 (SPEC-021/TASK-005) — `create` era o caminho que faltava.**
     *
     * Este bloco cobria `update` e `updateStatus` e não cobria a criação, que
     * devolvia `empresaCriada` cru: com `logoKey` **e sem `esportes`**.
     *
     * O `esportes` é o mais interessante dos dois, porque é a forma exata do
     * DEF-012 esperando alguém: o tipo do SAdmin declara
     * `esportes: string[]` e a lista faz `empresa.esportes.join(", ")`. Não
     * quebrou até hoje só porque `create-company-form.tsx` **descarta o
     * resultado** e navega. No dia em que alguém mostrar a empresa recém
     * criada, `undefined.join()` é tela branca.
     *
     * Achado pela amarra desta spec, não por uma pessoa: anotar o retorno com
     * `EmpresaCriadaResponseDto` fez o `tsc` dizer *"Property 'esportes' is
     * missing"*. É o segundo vazamento que o contrato encontra no mesmo
     * ciclo — o outro foi o DEF-014, em `teachers.update`.
     */
    it('DEF-015: create não devolve logoKey e DEVOLVE esportes', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);
      tx.empresa.create.mockResolvedValue({
        id: 'e1',
        nome: 'Clube',
        slug: 'clube',
        logoKey: 'e1/empresa/logo.webp',
        logoUrl: null,
        status: 'ativa',
        permiteAutoCadastro: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        esportesQuadra: [{ nome: 'Tênis' }, { nome: 'Padel' }],
      });
      tx.usuario.create.mockResolvedValue({ id: 'u1' });

      const result = await service.create({
        nome: 'Clube',
        esportes: ['Tênis', 'Padel'],
        adminInicial: {
          nome: 'Admin',
          email: 'admin@clube.demo',
          senha: 'senha-forte',
        },
      });

      expect(result.empresa).not.toHaveProperty('logoKey');
      // A relação também não sai: ela é detalhe de como a lista foi obtida.
      expect(result.empresa).not.toHaveProperty('esportesQuadra');
      expect(result.empresa.esportes).toEqual(['Tênis', 'Padel']);
    });

    it('update não devolve logoKey', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        ...SEM_CATALOGO,
      });
      tx.empresa.update.mockResolvedValue({
        id: 'e1',
        logoKey: 'c1/empresa/logo.webp',
        logoUrl: null,
        ...SEM_CATALOGO,
      });

      const result = await service.update('e1', { nome: 'Novo' });

      expect(result).not.toHaveProperty('logoKey');
    });

    it('updateStatus não devolve logoKey', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'ativa',
        ...SEM_CATALOGO,
      });
      (prisma.empresa.update as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'inativa',
        logoKey: 'c1/empresa/logo.webp',
        logoUrl: null,
        ...SEM_CATALOGO,
      });

      const result = await service.updateStatus('e1', { status: 'inativa' });

      expect(result).not.toHaveProperty('logoKey');
    });

    it('findOne e list também não — a invariante vale nos quatro', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        logoKey: 'c1/empresa/logo.webp',
        logoUrl: null,
        ...SEM_CATALOGO,
      });
      (prisma.empresa.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'e1',
          logoKey: 'c1/empresa/logo.webp',
          logoUrl: null,
          ...SEM_CATALOGO,
        },
      ]);
      (prisma.empresa.count as jest.Mock).mockResolvedValue(1);

      expect(await service.findOne('e1')).not.toHaveProperty('logoKey');
      const lista = await service.list({});
      expect(lista.data[0]).not.toHaveProperty('logoKey');
    });
  });

  describe('catálogo de esportes (SPEC-020/TASK-008)', () => {
    const dtoBase = {
      nome: 'Clube Novo',
      adminInicial: {
        nome: 'Admin',
        email: 'admin@x.com',
        senha: 'senha-forte',
      },
    };

    function prontoParaCriar() {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);
      tx.empresa.create.mockResolvedValue({ id: 'e1', ...SEM_CATALOGO });
      tx.usuario.create.mockResolvedValue({ id: 'u1' });
    }

    function esportesCriadosNaEmpresa(): { nome: string; ordem: number }[] {
      const chamada = tx.empresa.create.mock.calls[0] as [
        {
          data: {
            esportesQuadra: { create: { nome: string; ordem: number }[] };
          };
        },
      ];
      return chamada[0].data.esportesQuadra.create;
    }

    it('criar empresa semeia o catálogo com os esportes digitados', async () => {
      prontoParaCriar();

      await service.create({ ...dtoBase, esportes: ['Tênis', 'Padel'] });

      expect(esportesCriadosNaEmpresa()).toEqual([
        { nome: 'Tênis', ordem: 0 },
        { nome: 'Padel', ordem: 1 },
      ]);
    });

    // **Este teste inverteu na TASK-004.** Entre a 008 e a 004 ele afirmava
    // o contrário: que a coluna `empresas.esportes` CONTINUAVA sendo escrita,
    // porque a escrita dupla era o que permitia as duas fases conviverem.
    // A contract derrubou a coluna, e o teste passou a provar a ausência.
    it('a coluna antiga NÃO é mais escrita — ela não existe (TASK-004)', async () => {
      prontoParaCriar();

      await service.create({ ...dtoBase, esportes: ['Tênis'] });

      const chamada = tx.empresa.create.mock.calls[0] as [
        { data: Record<string, unknown> },
      ];
      // Perguntar pelo AUSENTE é o ponto: se alguém reintroduzir a escrita,
      // o Prisma falharia em produção com "Unknown argument `esportes`" — um
      // erro que só aparece contra banco real, e este teste não usa banco.
      expect(chamada[0].data).not.toHaveProperty('esportes');
    });

    it('"Tenis, tenis " vira UMA opção, e vence a primeira grafia', async () => {
      // Não é zelo: o catálogo tem UNIQUE por nome sem distinguir maiúscula, e
      // o duplicado derrubaria a transação inteira — que leva junto o admin
      // inicial e os 7 horários. O clube não nasceria por causa de uma vírgula.
      prontoParaCriar();

      await service.create({
        ...dtoBase,
        esportes: ['Tenis', 'tenis ', '  ', 'Padel'],
      });

      expect(esportesCriadosNaEmpresa()).toEqual([
        { nome: 'Tenis', ordem: 0 },
        { nome: 'Padel', ordem: 1 },
      ]);
    });

    it('editar acrescenta o esporte novo sem tocar nos que já existem', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        ...SEM_CATALOGO,
      });
      tx.esporteDeQuadra.findMany.mockResolvedValue([
        { id: 's1', nome: 'Tênis' },
      ]);

      await service.update('e1', { esportes: ['Tênis', 'Padel'] });

      expect(tx.esporteDeQuadra.create).toHaveBeenCalledTimes(1);
      expect(tx.esporteDeQuadra.create).toHaveBeenCalledWith({
        data: { companyId: 'e1', nome: 'Padel', ordem: 1 },
      });
      expect(tx.esporteDeQuadra.deleteMany).not.toHaveBeenCalled();
    });

    it('editar apaga o esporte que saiu da lista, se ninguém usa', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        ...SEM_CATALOGO,
      });
      tx.esporteDeQuadra.findMany.mockResolvedValue([
        { id: 's1', nome: 'Tênis' },
        { id: 's2', nome: 'Padel' },
      ]);
      tx.quadra.findMany.mockResolvedValue([]);

      await service.update('e1', { esportes: ['Tênis'] });

      expect(tx.esporteDeQuadra.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['s2'] } },
      });
    });

    it('INV-055 — editar NÃO apaga esporte em uso: 422 e nada removido', async () => {
      // A rota `DELETE /court-sports/:id` já recusa isto. Se editar a empresa
      // apagasse em silêncio, existiriam dois caminhos para a mesma ação com
      // regras diferentes — e o sem guarda seria o mais fácil de alcançar.
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        ...SEM_CATALOGO,
      });
      tx.esporteDeQuadra.findMany.mockResolvedValue([
        { id: 's1', nome: 'Tênis' },
        { id: 's2', nome: 'Padel' },
      ]);
      tx.quadra.findMany.mockResolvedValue([{ esporteId: 's2' }]);

      await expect(
        service.update('e1', { esportes: ['Tênis'] }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);

      expect(tx.esporteDeQuadra.deleteMany).not.toHaveBeenCalled();
      expect(tx.empresa.update).not.toHaveBeenCalled();
    });

    it('o 422 NOMEIA o esporte que impede, não só o código', async () => {
      // Sem o nome, o super admin vê "esporte em uso" com quatro esportes na
      // tela e não sabe qual devolver ao campo.
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        ...SEM_CATALOGO,
      });
      tx.esporteDeQuadra.findMany.mockResolvedValue([
        { id: 's1', nome: 'Tênis' },
        { id: 's2', nome: 'Padel' },
        { id: 's3', nome: 'Beach Tennis' },
      ]);
      tx.quadra.findMany.mockResolvedValue([{ esporteId: 's3' }]);

      await expect(
        service.update('e1', { esportes: ['Tênis'] }),
      ).rejects.toMatchObject({
        response: {
          code: 'ESPORTE_EM_USO',
          esportes: ['Beach Tennis'],
        },
      });
    });
  });

  describe('updateStatus', () => {
    it('propaga 404 se a empresa não existe', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.updateStatus('e1', { status: 'inativa' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('inativa a empresa (REQ-005)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'ativa',
        ...SEM_CATALOGO,
      });
      (prisma.empresa.update as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'inativa',
        ...SEM_CATALOGO,
      });

      const result = await service.updateStatus('e1', { status: 'inativa' });

      expect(prisma.empresa.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: { status: 'inativa' },
        include: {
          esportesQuadra: { select: { nome: true }, orderBy: { ordem: 'asc' } },
        },
      });
      expect(result.status).toBe('inativa');
    });
  });
  describe('criarAdmin (SPEC-085)', () => {
    const DTO = {
      nome: 'Segunda Gestora',
      email: 'segunda@clube.demo',
      senha: 'senha-forte-1',
      telefone: '11999990000',
    };

    beforeEach(() => {
      (bcrypt.hash as jest.Mock).mockClear();
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'ativa',
        ...SEM_CATALOGO,
      });
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);
      tx.usuario.create.mockImplementation((args: unknown): unknown =>
        (prisma.usuario.create as jest.Mock)(args),
      );
      (prisma.usuario.create as jest.Mock).mockImplementation(
        ({ data }: { data: { email: string; nome: string } }) =>
          Promise.resolve({
            id: 'u2',
            nome: data.nome,
            email: data.email,
            status: 'ativo',
            senhaTemporaria: false,
          }),
      );
    });

    it('AC-001: grava company_admin da empresa da URL com o hash da senha, e a resposta não tem senha', async () => {
      const res = await service.criarAdmin('e1', DTO);

      const chamadas = (prisma.usuario.create as jest.Mock).mock
        .calls as unknown as [
        [{ data: Record<string, unknown>; select: Record<string, boolean> }],
      ];
      const { data, select } = chamadas[0][0];
      expect(data).toMatchObject({
        email: DTO.email,
        nome: DTO.nome,
        telefone: DTO.telefone,
        role: 'company_admin',
        companyId: 'e1',
      });
      expect(await bcrypt.compare(DTO.senha, data.senhaHash as string)).toBe(
        true,
      );
      // Controle positivo do espião do AC-002: aqui ele TEM de ver o hash,
      // com o custo de sempre. Sem isto, um espião desligado deixaria o
      // `not.toHaveBeenCalled` de lá verde por construção.
      expect(bcrypt.hash).toHaveBeenCalledTimes(1);
      expect(bcrypt.hash).toHaveBeenCalledWith(DTO.senha, 12);
      expect(select).not.toHaveProperty('senhaHash');
      expect(res).toEqual({
        id: 'u2',
        nome: DTO.nome,
        email: DTO.email,
        status: 'ativo',
        senhaTemporaria: false,
      });
    });

    it('AC-002: e-mail existente responde 409 EMAIL_EM_USO e não cria nada', async () => {
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue({ id: 'x' });

      const erro = await service.criarAdmin('e1', DTO).catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(ConflictException);
      expect((erro as ConflictException).getResponse()).toEqual({
        statusCode: 409,
        code: 'EMAIL_EM_USO',
        message: MSG_GESTOR,
      });
      expect(prisma.usuario.create).not.toHaveBeenCalled();
      expect(bcrypt.hash).not.toHaveBeenCalled();
    });

    it('AC-003: P2002 em usuarios.email na corrida vira 409 EMAIL_EM_USO, não 500', async () => {
      (prisma.usuario.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { modelName: 'Usuario', target: ['email'] },
        }),
      );

      const erro = await service.criarAdmin('e1', DTO).catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(ConflictException);
      // A frase do gestor também na corrida, e não a de aluno/professor que o
      // tradutor compartilhado devolve.
      expect((erro as ConflictException).getResponse()).toEqual({
        statusCode: 409,
        code: 'EMAIL_EM_USO',
        message: MSG_GESTOR,
      });
    });

    it('AC-003: outro erro do create sobe sem tradução', async () => {
      const outro = new Error('conexão caiu');
      (prisma.usuario.create as jest.Mock).mockRejectedValue(outro);

      await expect(service.criarAdmin('e1', DTO)).rejects.toBe(outro);
    });

    it('AC-004: empresa inexistente responde 404 e nada é criado', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.criarAdmin('e1', DTO)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.usuario.create).not.toHaveBeenCalled();
    });
  });

  // SPEC-016 — a fronteira é o ponto: MOD-002 valida escopo, MOD-001
  // escreve. Estes testes provam a delegação e o 404 que não confirma
  // existência.
  describe('gerarSenhaTemporariaDeAdmin (SPEC-016)', () => {
    beforeEach(() => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'ativa',
        ...SEM_CATALOGO,
      });
    });

    it('delega a escrita a MOD-001 com a política de conta inativa', async () => {
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue({
        id: 'u1',
        nome: 'Gestor',
        email: 'gestor@clube.demo',
      });

      const res = await service.gerarSenhaTemporariaDeAdmin('e1', 'u1');

      expect(auth.gerarSenhaTemporariaParaUsuario).toHaveBeenCalledWith({
        usuarioId: 'u1',
        contaInativa: 'rejeitar',
      });
      expect(res.senhaTemporaria).toBe('pck-ABC234');
      expect(res.empresaInativa).toBe(false);
    });

    it('empresa inativa gera, mas avisa (AC-007)', async () => {
      (prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'inativa',
        ...SEM_CATALOGO,
      });
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue({
        id: 'u1',
        nome: 'Gestor',
        email: 'gestor@clube.demo',
      });

      const res = await service.gerarSenhaTemporariaDeAdmin('e1', 'u1');

      expect(res.empresaInativa).toBe(true);
    });

    it('usuário que não é gestor daquela empresa devolve 404, e nada é gerado', async () => {
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.gerarSenhaTemporariaDeAdmin('e1', 'u1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(auth.gerarSenhaTemporariaParaUsuario).not.toHaveBeenCalled();
    });

    it('o WHERE amarra empresa e papel — não basta o id existir', async () => {
      (prisma.usuario.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.gerarSenhaTemporariaDeAdmin('e1', 'u1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'u1', companyId: 'e1', role: 'company_admin' },
        }),
      );
    });
  });
});

/**
 * SPEC-086/E7 e E8 — as entradas de GESTOR pelo FILTRO que passam ao Prisma
 * (AC-004). E-mail de gestor é único na plataforma (I5): com a chave ligada
 * ou desligada, o filtro é só o e-mail, e qualquer conta com ele — inclusive
 * um aluno de OUTRA empresa, que a chave ligada libera para E1 a E6 — recusa
 * com a resposta de hoje. O dublê avalia o filtro sobre as contas: um filtro
 * com empresa (o de aluno/professor, trocado por engano) acharia nada e
 * deixaria passar.
 */
describe('CompaniesService — o e-mail do gestor (SPEC-086/E7, E8)', () => {
  const chave = restaurarChaveDoEmailACadaTeste();
  const EMAIL = 'spec086-e7@x.com';
  const conta = (
    role: ContaNoDuble['role'],
    companyId: string | null,
  ): ContaNoDuble => ({ id: `c-${role}`, email: EMAIL, companyId, role });

  const casos: [string, ContaNoDuble[], boolean][] = [
    ['aluno de OUTRA empresa', [conta('aluno', 'outra')], false],
    ['professor de OUTRA empresa', [conta('professor', 'outra')], false],
    ['aluno da própria empresa', [conta('aluno', 'e1')], false],
    ['gestor de outra empresa', [conta('company_admin', 'outra')], false],
    ['super admin', [conta('super_admin', null)], false],
    ['nenhuma conta', [], true],
  ];
  const cenarios = (['ligada', 'desligada'] as const).flatMap((estado) =>
    casos.map(
      ([nome, contas, aceita]) =>
        [`chave ${estado}, ${nome}`, estado, contas, aceita] as const,
    ),
  );

  function montar(estado: 'ligada' | 'desligada', contas: ContaNoDuble[]) {
    if (estado === 'ligada') chave.ligar();
    else chave.desligar();
    const { prisma, tx } = buildPrismaMock();
    const service = new CompaniesService(
      prisma,
      {} as ConstructorParameters<typeof CompaniesService>[1],
      {
        resolver: (empresa: { logoUrl: string | null }) => ({
          logoUrl: empresa.logoUrl,
        }),
      } as unknown as ConstructorParameters<typeof CompaniesService>[2],
      new LevelsService(prisma),
    );
    const fora = findFirstSobre(contas);
    const dentro = findFirstSobre(contas);
    (prisma.usuario.findFirst as jest.Mock).mockImplementation(fora);
    tx.usuario.findFirst.mockImplementation(dentro);
    return { prisma, tx, service, fora, dentro };
  }

  it.each(cenarios)(
    'E7 (empresa nova): %s',
    async (_nome, estado, contas, aceita) => {
      const m = montar(estado, contas);
      (m.prisma.empresa.findUnique as jest.Mock).mockResolvedValue(null);
      m.tx.empresa.create.mockResolvedValue({
        id: 'e-nova',
        nome: 'Clube',
        ...SEM_CATALOGO,
      });
      m.tx.usuario.create.mockResolvedValue({
        id: 'u-novo',
        nome: 'Admin',
        email: EMAIL,
        role: 'company_admin',
        companyId: 'e-nova',
      });

      const r = await m.service
        .create({
          nome: 'Clube',
          esportes: ['tenis'],
          adminInicial: { nome: 'Admin', email: EMAIL, senha: 'senha-forte' },
        })
        .catch((e: Error) => e);

      const wheres = wheresDasChamadas(m.fora, m.dentro);
      expect(wheres.length).toBeGreaterThan(0);
      for (const w of wheres) expect(w).toEqual({ email: EMAIL });
      if (aceita) {
        expect(r).not.toBeInstanceOf(Error);
        expect(m.dentro).toHaveBeenCalledTimes(1);
        expect(m.tx.usuario.create).toHaveBeenCalledTimes(1);
      } else {
        expect(r).toBeInstanceOf(UnprocessableEntityException);
        expect((r as Error).message).toBe(MSG_GESTOR);
        expect(m.tx.empresa.create).not.toHaveBeenCalled();
        expect(m.tx.usuario.create).not.toHaveBeenCalled();
      }
    },
  );

  it.each(cenarios)(
    'E8 (gestor adicional): %s',
    async (_nome, estado, contas, aceita) => {
      const m = montar(estado, contas);
      (m.prisma.empresa.findUnique as jest.Mock).mockResolvedValue({
        id: 'e1',
        status: 'ativa',
        ...SEM_CATALOGO,
      });
      m.tx.usuario.create.mockResolvedValue({
        id: 'u-novo',
        nome: 'Gestora',
        email: EMAIL,
        status: 'ativo',
        senhaTemporaria: false,
      });

      const r = await m.service
        .criarAdmin('e1', {
          nome: 'Gestora',
          email: EMAIL,
          senha: 'senha-forte-1',
        })
        .catch((e: Error) => e);

      const wheres = wheresDasChamadas(m.fora, m.dentro);
      expect(wheres.length).toBeGreaterThan(0);
      for (const w of wheres) expect(w).toEqual({ email: EMAIL });
      if (aceita) {
        expect(r).not.toBeInstanceOf(Error);
        expect(m.dentro).toHaveBeenCalledTimes(1);
        expect(m.tx.usuario.create).toHaveBeenCalledTimes(1);
      } else {
        expect(r).toBeInstanceOf(ConflictException);
        expect((r as ConflictException).getResponse()).toEqual({
          statusCode: 409,
          code: 'EMAIL_EM_USO',
          message: MSG_GESTOR,
        });
        expect(m.tx.usuario.create).not.toHaveBeenCalled();
      }
    },
  );
});
