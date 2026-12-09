import { Module, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MongoModule } from 'src/infrastructure/database/mongo/mongo.module';
import { DatabaseModule } from 'src/infrastructure/database/database.module';
import { AuthModule } from 'src/infrastructure/modules/auth.module';
import { CaregiverAttendanceModule } from 'src/infrastructure/modules/caregiver-attendance.module';
import { HttpExceptionFilter } from 'src/infrastructure/filters/http-exception.filter';
import {
  LOGIN_RATE_LIMIT,
  SELF_SERVICE_RATE_LIMIT,
} from 'src/common/constants/rate-limit.constants';
import {
  AUDIT_EVENT_REPOSITORY,
  CAREGIVER_ATTENDANCE_EVENT_REPOSITORY,
  CAREGIVER_MOTHER_REPOSITORY,
  USER_REPOSITORY,
} from 'src/domain/constants/tokens';

const repositoryImplementations = new Map<unknown, unknown>([
  [CAREGIVER_MOTHER_REPOSITORY, { findByIdentity: jest.fn(async () => null) }],
  [
    CAREGIVER_ATTENDANCE_EVENT_REPOSITORY,
    { save: jest.fn(async (event: unknown) => event) },
  ],
  [AUDIT_EVENT_REPOSITORY, { save: jest.fn(async (event: unknown) => event) }],
  [USER_REPOSITORY, { findByEmail: jest.fn(async () => null) }],
]);

const repositoryTokens: unknown[] = Reflect.getMetadata('exports', MongoModule);

@Module({
  providers: repositoryTokens.map((token) => ({
    provide: token as string,
    useValue: repositoryImplementations.get(token) ?? {},
  })),
  exports: repositoryTokens as string[],
})
class FakeRepositoriesModule {}

describe('Rate limiting on public endpoints', () => {
  let app: NestExpressApplication;

  const http = () => request(app.getHttpServer());

  const statusesOf = async (
    path: string,
    body: object,
    attempts: number,
    ip: string,
  ) => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < attempts; attempt++) {
      const response = await http()
        .post(path)
        .set('X-Forwarded-For', ip)
        .send(body);
      statuses.push(response.status);
    }
    return statuses;
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
        CaregiverAttendanceModule,
      ],
    })
      .overrideModule(MongoModule)
      .useModule(FakeRepositoriesModule)
      .overrideModule(DatabaseModule)
      .useModule(FakeRepositoriesModule)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.set('trust proxy', true);
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers 429 on login once the limit for one client is exceeded', async () => {
    const credentials = { email: 'nobody@example.com', password: 'wrong-password' };

    const statuses = await statusesOf(
      '/auth/login',
      credentials,
      LOGIN_RATE_LIMIT.limit + 2,
      '203.0.113.10',
    );

    expect(statuses.slice(0, LOGIN_RATE_LIMIT.limit)).not.toContain(429);
    expect(statuses.slice(LOGIN_RATE_LIMIT.limit)).toEqual([429, 429]);
  });

  it('does not throttle a different client on login', async () => {
    const credentials = { email: 'nobody@example.com', password: 'wrong-password' };

    const statuses = await statusesOf('/auth/login', credentials, 1, '203.0.113.11');

    expect(statuses).not.toContain(429);
  });

  it('answers 429 on the public attendance mark once the limit is exceeded', async () => {
    const identity = { documentType: 'DNI', documentNumber: '12345678' };

    const statuses = await statusesOf(
      '/caregiver-attendance/marks/self-service',
      identity,
      SELF_SERVICE_RATE_LIMIT.limit + 2,
      '203.0.113.20',
    );

    expect(statuses.slice(0, SELF_SERVICE_RATE_LIMIT.limit)).not.toContain(429);
    expect(statuses.slice(SELF_SERVICE_RATE_LIMIT.limit)).toEqual([429, 429]);
  });

  it('does not throttle other authenticated routes', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < LOGIN_RATE_LIMIT.limit + 5; attempt++) {
      statuses.push(
        (await http().post('/auth/logout').set('X-Forwarded-For', '203.0.113.30').send({}))
          .status,
      );
    }

    expect(statuses).not.toContain(429);
  });
});
