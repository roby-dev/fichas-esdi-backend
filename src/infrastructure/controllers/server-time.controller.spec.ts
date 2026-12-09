import { INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ServerTimeController } from './server-time.controller';

@Module({ controllers: [ServerTimeController] })
class ServerTimeTestModule {}

describe('ServerTimeController', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ServerTimeTestModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the current instant and the Lima date and time', async () => {
    jest.useFakeTimers({
      now: new Date('2025-01-07T03:30:00Z'),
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

    const response = await request(app.getHttpServer()).get('/server-time');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      instant: '2025-01-07T03:30:00.000Z',
      timeZone: 'America/Lima',
      date: '2025-01-06',
      time: '22:30',
    });
  });
});
