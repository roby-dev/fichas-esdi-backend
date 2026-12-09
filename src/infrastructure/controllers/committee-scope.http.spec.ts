import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MongoModule } from 'src/infrastructure/database/mongo/mongo.module';
import { DatabaseModule } from 'src/infrastructure/database/database.module';
import { ChildModule } from 'src/infrastructure/modules/child.module';
import { CommitteeModule } from 'src/infrastructure/modules/committee.module';
import { CommunityHallmodule } from 'src/infrastructure/modules/community-hall.module';
import { AlertChildModule } from 'src/infrastructure/modules/alert-child.module';
import { HttpExceptionFilter } from 'src/infrastructure/filters/http-exception.filter';
import {
  AUDIT_EVENT_REPOSITORY,
  CHILD_REPOSITORY,
  COMMITTEE_MEMBERSHIP_REPOSITORY,
  COMMITTEE_REPOSITORY,
  COMMUNITY_HALL_REPOSITORY,
} from 'src/domain/constants/tokens';
import { Child, ChildPrimitives } from 'src/domain/entities/child.entity';
import { CommunityHall } from 'src/domain/entities/community-hall.entity';
import { Committee } from 'src/domain/entities/committee.entity';
import { CommitteeMembership } from 'src/domain/entities/committee-membership.entity';

const objectId = (n: number) => n.toString(16).padStart(24, '0');

const COMMITTEE_A = objectId(1);
const COMMITTEE_B = objectId(2);
const HALL_A = objectId(11);
const HALL_B = objectId(12);
const USER_ID = objectId(99);

const hallA = new CommunityHall('LOC-A', 'Hall A', COMMITTEE_A, HALL_A);
const hallB = new CommunityHall('LOC-B', 'Hall B', COMMITTEE_B, HALL_B);
const committeeA = Committee.fromPrimitives({
  id: COMMITTEE_A,
  committeeId: 'C-001',
  name: 'Comité A',
});
const committeeB = Committee.fromPrimitives({
  id: COMMITTEE_B,
  committeeId: 'C-002',
  name: 'Comité B',
});

const buildChild = (id: string, overrides: Partial<ChildPrimitives> = {}) =>
  Child.fromPrimitives({
    id,
    documentNumber: '12345678',
    firstName: 'JUAN',
    lastName: 'PEREZ',
    birthday: new Date('2021-03-15'),
    admissionDate: new Date('2025-08-01'),
    communityHallId: HALL_A,
    userId: 'another-user',
    ...overrides,
  });

const CHILD_A = objectId(21);
const CHILD_B = objectId(22);
const IMPORTED_A = objectId(23);
const IMPORTED_B = objectId(24);
const ORPHAN = objectId(25);

const children = [
  buildChild(CHILD_A),
  buildChild(CHILD_B, { communityHallId: HALL_B }),
  buildChild(IMPORTED_A, {
    communityHallId: null,
    managementCommitteCode: 'C-001',
  }),
  buildChild(IMPORTED_B, {
    communityHallId: null,
    managementCommitteCode: 'C-002',
  }),
  buildChild(ORPHAN, { communityHallId: null }),
];

let memberOf: string[] = [COMMITTEE_A];

const childRepo = {
  findById: jest.fn(async (id: string) => children.find((c) => c.id === id) ?? null),
  save: jest.fn(async (child: Child) => child),
  update: jest.fn(async (child: Child) => child),
  delete: jest.fn(async () => undefined),
  findByDocumentNumber: jest.fn(async () => null),
  findAllByCommittee: jest.fn(async () => []),
  findAllUnpaginated: jest.fn(async () => children),
  findAllByManagementCommitteCode: jest.fn(async (code: string) =>
    children.filter((c) => c.managementCommitteCode === code),
  ),
};
const hallRepo = {
  findById: jest.fn(
    async (id: string) => [hallA, hallB].find((h) => h.id === id) ?? null,
  ),
  findAllByCommitteeRef: jest.fn(async () => []),
};
const committeeRepo = {
  findById: jest.fn(
    async (id: string) =>
      [committeeA, committeeB].find((c) => c.id === id) ?? null,
  ),
  findByCommitteeId: jest.fn(
    async (code: string) =>
      [committeeA, committeeB].find((c) => c.committeeId === code) ?? null,
  ),
};
const membershipRepo = {
  findAllByUserRef: jest.fn(async () =>
    memberOf.map((committeeRef) =>
      CommitteeMembership.fromPrimitives({ committeeRef, userRef: USER_ID }),
    ),
  ),
};
const auditRepo = {
  save: jest.fn(async (event: unknown) => event),
  saveMany: jest.fn(async (events: unknown) => events),
};

const repositoryTokens: unknown[] = Reflect.getMetadata('exports', MongoModule);
const repositoryOverrides = new Map<unknown, unknown>([
  [CHILD_REPOSITORY, childRepo],
  [COMMUNITY_HALL_REPOSITORY, hallRepo],
  [COMMITTEE_REPOSITORY, committeeRepo],
  [COMMITTEE_MEMBERSHIP_REPOSITORY, membershipRepo],
  [AUDIT_EVENT_REPOSITORY, auditRepo],
]);

@Module({
  providers: repositoryTokens.map((token) => ({
    provide: token as string,
    useValue: repositoryOverrides.get(token) ?? {},
  })),
  exports: repositoryTokens as string[],
})
class FakeRepositoriesModule {}

describe('Committee scope over HTTP with real DI, guards and exception filter', () => {
  let app: INestApplication;
  let jwt: JwtService;

  const as = (roles: string[]) => ({
    Authorization: `Bearer ${jwt.sign({
      sub: USER_ID,
      email: 'user@example.com',
      roles,
      jti: 'token-id',
      mustChangePassword: false,
    })}`,
  });
  const http = () => request(app.getHttpServer());
  const updateBody = (communityHallId: string) => ({
    documentNumber: '12345678',
    firstName: 'JUAN',
    lastName: 'PEREZ',
    birthday: '2021-03-15',
    admissionDate: '2025-08-01',
    communityHallId,
  });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ChildModule,
        CommitteeModule,
        CommunityHallmodule,
        AlertChildModule,
      ],
    })
      .overrideModule(MongoModule)
      .useModule(FakeRepositoriesModule)
      .overrideModule(DatabaseModule)
      .useModule(FakeRepositoriesModule)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    jwt = app.get(JwtService, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    memberOf = [COMMITTEE_A];
    jest.clearAllMocks();
  });

  it('boots with CommitteeScopeService resolvable in every module that uses it', () => {
    expect(app).toBeDefined();
  });

  it.each([[['user']], [['AT']], [['user', 'AT']]])(
    'scopes child reads by membership for roles %j',
    async (roles) => {
      const headers = as(roles);
      const status = async (id: string) =>
        (await http().get(`/children/${id}`).set(headers)).status;

      expect(await status(CHILD_A)).toBe(200);
      expect(await status(IMPORTED_A)).toBe(200);
      expect(await status(CHILD_B)).toBe(404);
      expect(await status(IMPORTED_B)).toBe(404);
      expect(await status(ORPHAN)).toBe(404);
    },
  );

  it('rejects out-of-scope updates and deletes with 404 and no write or audit', async () => {
    const headers = as(['user']);

    const results = [
      await http().patch(`/children/${CHILD_B}`).set(headers).send(updateBody(HALL_B)),
      await http().patch(`/children/${CHILD_A}`).set(headers).send(updateBody(HALL_B)),
      await http().delete(`/children/${CHILD_B}`).set(headers),
      await http().delete(`/children/${ORPHAN}`).set(headers),
    ];

    expect(results.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    expect(childRepo.update).not.toHaveBeenCalled();
    expect(childRepo.delete).not.toHaveBeenCalled();
    expect(auditRepo.save).not.toHaveBeenCalled();
  });

  it('allows deleting an in-scope child and creating one in an in-scope hall only', async () => {
    const headers = as(['user']);

    expect((await http().delete(`/children/${CHILD_A}`).set(headers)).status).toBe(204);
    expect(
      (await http().post('/children').set(headers).send(updateBody(HALL_B))).status,
    ).toBe(404);
    expect(childRepo.save).not.toHaveBeenCalled();
    expect(
      (await http().post('/children').set(headers).send(updateBody(HALL_A))).status,
    ).toBe(201);
  });

  it('denies every child to a user without memberships', async () => {
    memberOf = [];
    const headers = as(['user']);

    for (const id of children.map((c) => c.id)) {
      expect((await http().get(`/children/${id}`).set(headers)).status).toBe(404);
    }
    expect((await http().get('/alert-child').set(headers)).body).toEqual([]);
  });

  it('keeps full access for admins', async () => {
    const headers = as(['admin']);

    for (const id of children.map((c) => c.id)) {
      expect((await http().get(`/children/${id}`).set(headers)).status).toBe(200);
    }
    expect((await http().delete(`/children/${CHILD_B}`).set(headers)).status).toBe(204);
    expect((await http().get('/alert-child').set(headers)).body).toHaveLength(5);
    expect((await http().get(`/committees/${COMMITTEE_B}`).set(headers)).status).toBe(200);
    expect((await http().get(`/community-halls/${HALL_B}`).set(headers)).status).toBe(200);
  });

  it('restricts admin-only endpoints to admins with 403', async () => {
    for (const roles of [['user'], ['AT']]) {
      const headers = as(roles);
      expect((await http().get('/children/grouped-by-user').set(headers)).status).toBe(403);
      expect((await http().post('/committees').set(headers).send({})).status).toBe(403);
      expect((await http().patch(`/committees/${COMMITTEE_A}`).set(headers).send({})).status).toBe(403);
    }
    expect([403, 404]).not.toContain(
      (await http().get('/children/grouped-by-user').set(as(['admin']))).status,
    );
  });

  it('scopes committee, hall and alert-child reads and answers 404 instead of 401', async () => {
    const headers = as(['user']);
    const get = (path: string) => http().get(path).set(headers);

    expect((await get(`/committees/${COMMITTEE_A}`)).status).toBe(200);
    const denied = await get(`/committees/${COMMITTEE_B}`);
    expect(denied.status).toBe(404);
    expect(denied.body.error).toBe('NotFoundException');

    expect((await get(`/community-halls/${HALL_A}`)).status).toBe(200);
    expect((await get(`/community-halls/${HALL_B}`)).status).toBe(404);
    expect((await get(`/community-halls/by-committee/${COMMITTEE_A}`)).status).toBe(200);
    expect((await get(`/community-halls/by-committee/${COMMITTEE_B}`)).status).toBe(404);
    expect((await get(`/children/by-committee/${COMMITTEE_A}`)).status).toBe(200);
    expect((await get(`/children/by-committee/${COMMITTEE_B}`)).status).toBe(404);
    expect((await get('/alert-child/committee/C-001')).status).toBe(200);
    expect((await get('/alert-child/committee/C-002')).status).toBe(404);
    expect((await get('/alert-child/committee/UNKNOWN')).status).toBe(404);
  });
});
