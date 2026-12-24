import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AceitesModule } from './aceites/aceites.module';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { ClassesModule } from './classes/classes.module';
import { CompaniesModule } from './companies/companies.module';
import { CourtsModule } from './courts/courts.module';
import { CreditosModule } from './creditos/creditos.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PaymentConfigModule } from './payment-config/payment-config.module';
import { PeopleModule } from './people/people.module';
import { MatriculasModule } from './matriculas/matriculas.module';
import { ContagemDoWorker } from './common/throttle/contagem-do-worker';
import { conectorRegistrado } from './prisma/adaptador/conector-registrado';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { ThrottlerPorUsuario } from './storage/limite-de-upload';
import { StorageModule } from './storage/storage.module';
import { EmailModule } from './email/email.module';
import { PresencaAutomaticaModule } from './presenca-automatica/presenca-automatica.module';
import { PushModule } from './push/push.module';
import { FilaDeEsperaModule } from './fila-de-espera/fila-de-espera.module';
import { PreReservaModule } from './pre-reserva/pre-reserva.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
        // SPEC-091/D8 — só em Workers; em Node, a memória de sempre.
        storage: conectorRegistrado()
          ? new ContagemDoWorker(prisma)
          : undefined,
      }),
    }),
    // O `ThrottlerPorUsuario` confere o Bearer token ele mesmo, porque
    // `APP_GUARD` roda ANTES do `JwtAuthGuard` de rota — ver o cabeçalho
    // de `limite-de-upload.ts`. Registro próprio, sem segredo fixado: o
    // segredo vai explícito em cada `verifyAsync`.
    JwtModule.register({}),
    PrismaModule,
    AuthModule,
    CommonModule,
    AceitesModule,
    CompaniesModule,
    PeopleModule,
    // SPEC-037 — MOD-012: planos e matriculas.
    MatriculasModule,
    CourtsModule,
    ClassesModule,
    DashboardModule,
    PaymentConfigModule,
    // SPEC-033 (MOD-011) — a carteira. Registrado sem controller nesta task:
    // o serviço existe para quem consome crédito (reserva, cancelamento) e
    // para a rota administrativa da TASK-004, que ainda não existe.
    CreditosModule,
    // SPEC-017 (MOD-008) — fundação de mídia. Registrado sem consumidor de
    // propósito: é o que faz a validação das seis variáveis do Spaces
    // rodar no boot. Nenhuma rota depende dele até a SPEC-018.
    StorageModule,
    // SPEC-083 (MOD-015) — o e-mail. Registrado antes de ter consumidor pelo
    // mesmo motivo do storage: é o que faz a configuração ser validada no
    // boot, e o deploy sem `EMAIL_RESPONDER_PARA` falhar em vez de subir
    // (AC-030).
    EmailModule,
    // SPEC-057/TASK-001 — o fechamento automático da chamada.
    PresencaAutomaticaModule,
    // SPEC-062 — infraestrutura de push. Nasce DESLIGADA sem o par VAPID.
    PushModule,
    FilaDeEsperaModule,
    // SPEC-074 — a pré-reserva: o aviso de que um horário de quadra vagou.
    PreReservaModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      // SPEC-017/TASK-006 — conta por USUÁRIO quando há um, e só cai no IP
      // quando não há. IP é a chave errada para um clube: o wi-fi
      // compartilhado faria um gestor bater no teto do colega, e um abusador
      // com IP rotativo passaria batido.
      useClass: ThrottlerPorUsuario,
    },
  ],
})
export class AppModule {}
