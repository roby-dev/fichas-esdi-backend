import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MongoModule } from 'src/infrastructure/database/mongo/mongo.module';
import { DatabaseModule } from 'src/infrastructure/database/database.module';
import { AdminDashboardModule } from 'src/infrastructure/modules/admin-dashboard.module';
import { AdminUsersModule } from 'src/infrastructure/modules/admin-users.module';
import { AuditModule } from 'src/infrastructure/modules/audit.module';
import { AuthModule } from 'src/infrastructure/modules/auth.module';
import { CaregiverAttendanceModule } from 'src/infrastructure/modules/caregiver-attendance.module';
import { PersonModule } from 'src/infrastructure/modules/person.module';
import { SessionModule } from 'src/infrastructure/modules/session.module';
import { UserModule } from 'src/infrastructure/modules/user.module';
import { HttpExceptionFilter } from 'src/infrastructure/filters/http-exception.filter';
import {
  CAREGIVER_ATTENDANCE_EVENT_REPOSITORY,
  CAREGIVER_ATTENDANCE_EXCEPTION_REPOSITORY,
  CAREGIVER_ATTENDANCE_REPOSITORY,
  CAREGIVER_HALL_ASSIGNMENT_REPOSITORY,
  CAREGIVER_MOTHER_REPOSITORY,
  CAREGIVER_SCHEDULE_REPOSITORY,
  PERSON_REPOSITORY,
} from 'src/domain/constants/tokens';
import { CaregiverMother } from 'src/domain/entities/caregiver-mother.entity';
import { CaregiverHallAssignment } from 'src/domain/entities/caregiver-hall-assignment.entity';
import { CaregiverScheduleVersion } from 'src/domain/entities/caregiver-schedule-version.entity';

const CAREGIVER_ID = objectId(1);
const HALL_ID = objectId(2);
const USER_ID = objectId(3);
const BLOCK_ID = 'block-1';

function objectId(n: number) {
  return n.toString(16).padStart(24, '0');
}

const caregiver = CaregiverMother.fromPrimitives({
  id: CAREGIVER_ID,
  documentType: 'DNI',
  documentNumber: '12345678',
  firstName: 'Maria',
  lastName: 'Gonzalez',
  startDate: new Date('2025-01-01'),
  status: 'active',
});
const assignment = CaregiverHallAssignment.fromPrimitives({
  id: 'assignment-1',
  caregiverId: CAREGIVER_ID,
  communityHallId: HALL_ID,
  validFrom: new Date('2025-01-01'),
});
const schedule = CaregiverScheduleVersion.create({
  communityHallId: HALL_ID,
  name: 'Default',
  validFrom: new Date('2025-01-01'),
  blocks: [
    {
      id: BLOCK_ID,
      name: 'Morning',
      entryTime: '08:00',
      exitTime: '12:00',
      exitRequired: false,
      toleranceMinutes: 10,
      markingWindowMinutes: 30,
    },
  ],
  dayRules: [{ dayOfWeek: 1, isWorkingDay: true, blockIds: [BLOCK_ID] }],
});

const savedMarks: unknown[] = [];
const savedPersons: unknown[] = [];

const repositoryImplementations = new Map<unknown, unknown>([
  [
    CAREGIVER_MOTHER_REPOSITORY,
    {
      findByIdentity: jest.fn(async (type: string, number: string) =>
        type === 'DNI' && number === '12345678' ? caregiver : null,
      ),
    },
  ],
  [
    CAREGIVER_HALL_ASSIGNMENT_REPOSITORY,
    { findActiveByCaregiverAndDate: jest.fn(async () => assignment) },
  ],
  [
    CAREGIVER_SCHEDULE_REPOSITORY,
    { findActiveByHallAndDate: jest.fn(async () => schedule) },
  ],
  [
    CAREGIVER_ATTENDANCE_REPOSITORY,
    {
      save: jest.fn(async (record: unknown) => {
        savedMarks.push(record);
        return record;
      }),
      existsOfficialMark: jest.fn(async () => false),
    },
  ],
  [
    CAREGIVER_ATTENDANCE_EXCEPTION_REPOSITORY,
    { findByHallAndDate: jest.fn(async () => []) },
  ],
  [
    CAREGIVER_ATTENDANCE_EVENT_REPOSITORY,
    { save: jest.fn(async (event: unknown) => event) },
  ],
  [
    PERSON_REPOSITORY,
    {
      findByEmail: jest.fn(async () => null),
      findById: jest.fn(async () => null),
      findAll: jest.fn(async () => []),
      save: jest.fn(async (person: unknown) => {
        savedPersons.push(person);
        return person;
      }),
    },
  ],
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

describe('Security contracts over HTTP with the real pipe, auth guard and roles guard', () => {
  let app: INestApplication;
  let jwt: JwtService;

  const http = () => request(app.getHttpServer());
  const as = (roles: string[]) => ({
    Authorization: `Bearer ${jwt.sign({
      sub: USER_ID,
      email: 'user@example.com',
      roles,
      jti: 'token-id',
      mustChangePassword: false,
    })}`,
  });
  const freezeClock = (iso: string) =>
    jest.useFakeTimers({
      now: new Date(iso),
      doNotFake: [
        'nextTick',
        'setImmediate',
        'setTimeout',
        'setInterval',
        'clearTimeout',
        'clearInterval',
        'queueMicrotask',
      ],
    });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
        PersonModule,
        CaregiverAttendanceModule,
        UserModule,
        AdminUsersModule,
        AuditModule,
        SessionModule,
        AdminDashboardModule,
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
    savedMarks.length = 0;
    savedPersons.length = 0;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('public self-service attendance mark', () => {
    const selfService = '/caregiver-attendance/marks/self-service';
    const identity = { documentType: 'DNI', documentNumber: '12345678' };

    it.each([
      [{ localDate: '2025-01-13' }],
      [{ entryTime: '08:00' }],
      [{ localDate: '2025-01-13', entryTime: '08:00' }],
    ])('rejects client-supplied %j with 400 and stores nothing', async (extra) => {
      freezeClock('2025-01-06T13:05:00Z');

      const response = await http().post(selfService).send({ ...identity, ...extra });

      expect(response.status).toBe(400);
      expect(savedMarks).toHaveLength(0);
    });

    it('accepts an anonymous mark and stamps it with the server clock', async () => {
      freezeClock('2025-01-06T13:05:00Z');

      const response = await http().post(selfService).send(identity);

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        localDate: '2025-01-06',
        entryTime: '08:05',
      });
      expect(savedMarks).toHaveLength(1);
    });

    it('still requires authentication for assisted marks', async () => {
      expect((await http().post('/caregiver-attendance/marks/assisted').send({})).status).toBe(401);
    });
  });

  describe('persons', () => {
    const person = {
      firstName: 'Ana',
      lastName: 'Bravo',
      email: 'ana@example.com',
      phone: '999999999',
      birthDate: '1990-01-01',
    };

    it('requires a token on every route', async () => {
      expect((await http().get('/persons')).status).toBe(401);
      expect((await http().get('/persons/abc')).status).toBe(401);
      expect((await http().post('/persons').send(person)).status).toBe(401);
      expect(savedPersons).toHaveLength(0);
    });

    it('rejects a garbage token', async () => {
      const response = await http().get('/persons').set({ Authorization: 'Bearer garbage' });

      expect(response.status).toBe(401);
    });

    it('serves an authenticated user', async () => {
      expect((await http().get('/persons').set(as(['user']))).status).toBe(200);
    });
  });

  describe('role enforcement', () => {
    const adminOnly: [string, string, string][] = [
      ['GET', '/admin/audit', 'audit log'],
      ['GET', '/admin/sessions', 'sessions'],
      ['GET', '/admin/dashboard/stats', 'dashboard stats'],
      ['POST', `/admin/users/${USER_ID}/reset-password`, 'password reset'],
      ['PATCH', `/users/${USER_ID}/roles`, 'role assignment'],
      ['GET', '/users', 'user list'],
      ['GET', `/users/${USER_ID}`, 'user lookup'],
    ];

    it.each(adminOnly)('%s %s (%s) is closed to a regular user', async (method, path) => {
      const response = await http()[method.toLowerCase() as 'get'](path).set(as(['user'])).send({});

      expect(response.status).toBe(403);
    });

    it.each(adminOnly)('%s %s (%s) is closed to a technical companion', async (method, path) => {
      const response = await http()[method.toLowerCase() as 'get'](path).set(as(['user', 'AT'])).send({});

      expect(response.status).toBe(403);
    });

    it.each(adminOnly)('%s %s (%s) is reachable by an admin', async (method, path) => {
      const response = await http()[method.toLowerCase() as 'get'](path).set(as(['admin'])).send({});

      expect([401, 403]).not.toContain(response.status);
    });

    it('closes caregiver management to a regular user and opens it to a technical companion', async () => {
      const denied = await http().get('/caregiver-attendance/caregivers').set(as(['user']));
      const allowed = await http().get('/caregiver-attendance/caregivers').set(as(['user', 'AT']));

      expect(denied.status).toBe(403);
      expect([401, 403]).not.toContain(allowed.status);
    });
  });
});
