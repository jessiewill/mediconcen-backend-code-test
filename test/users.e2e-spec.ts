import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from '../src/app.module';
import { UserMapping } from '../src/users/user-mapping.entity';
import { CacheService } from '../src/cache/cache.service';

describe('Users API with MySQL', () => {
  let app: INestApplication<App> | undefined;
  let mappings: Repository<UserMapping> | undefined;
  let id1: string;

  const uuidV4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  beforeAll(async () => {
    if (process.env.MYSQL_DATABASE !== 'mediconcen_test') {
      throw new Error('Run e2e tests with MYSQL_DATABASE=mediconcen_test');
    }

    const module = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CacheService)
      .useValue({
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
      })
      .compile();

    app = module.createNestApplication<INestApplication<App>>();

    // TestingModule does not execute main.ts.
    // Keep these options consistent with the application.
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );

    await app.init();

    const dataSource = app.get(DataSource);

    if (dataSource.options.database !== 'mediconcen_test') {
      throw new Error('Refusing to test against a non-test database');
    }

    mappings = dataSource.getRepository(UserMapping);
  }, 30000);

  beforeEach(() => {
    id1 = `e2e-${randomUUID()}`;
  });

  afterEach(async () => {
    if (mappings && id1) {
      await mappings.delete({ id1 });
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  function resolve(body: object) {
    return request(app!.getHttpServer()).post('/users/resolve').send(body);
  }

  it('creates a UUID v4 and persists the mapping', async () => {
    const response = await resolve({ id1, id2: 'XYZ456' }).expect(200);
    const body = response.body as { userID: string };

    expect(Object.keys(body)).toEqual(['userID']);
    expect(body.userID).toMatch(uuidV4);

    const stored = await mappings!.findOneByOrFail({
      id1,
      id2: 'XYZ456',
    });

    expect(stored.userId).toBe(body.userID);
  });

  it('returns the same ID for repeated requests', async () => {
    const first = await resolve({ id1, id2: 'XYZ456' }).expect(200);
    const second = await resolve({ id1, id2: 'XYZ456' }).expect(200);

    expect(second.body).toEqual(first.body);
    expect(await mappings!.countBy({ id1 })).toBe(1);
  });

  it('creates different IDs for different pairs', async () => {
    const first = await resolve({ id1, id2: 'FIRST' }).expect(200);
    const second = await resolve({ id1, id2: 'SECOND' }).expect(200);

    expect(second.body).not.toEqual(first.body);
    expect(await mappings!.countBy({ id1 })).toBe(2);
  });

  it('treats identifier case as significant', async () => {
    const first = await resolve({ id1, id2: 'ABC' }).expect(200);
    const second = await resolve({ id1, id2: 'abc' }).expect(200);

    expect(second.body).not.toEqual(first.body);
    expect(await mappings!.countBy({ id1 })).toBe(2);
  });

  it('returns one ID for concurrent requests of the same pair', async () => {
    const responses = await Promise.all(
      Array.from({ length: 12 }, () =>
        resolve({ id1, id2: 'CONCURRENT' }).expect(200),
      ),
    );

    const ids = responses.map(
      (response) => (response.body as { userID: string }).userID,
    );

    expect(ids[0]).toMatch(uuidV4);
    expect(new Set(ids).size).toBe(1);

    const stored = await mappings!.findOneByOrFail({
      id1,
      id2: 'CONCURRENT',
    });

    expect(stored.userId).toBe(ids[0]);
    expect(await mappings!.countBy({ id1 })).toBe(1);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['number', 123],
    ['empty', ''],
    ['whitespace only', '   '],
    ['leading whitespace', ' ABC'],
    ['trailing whitespace', 'ABC '],
    ['too long', 'x'.repeat(129)],
  ])('returns 400 for an invalid id2: %s', async (_label, id2) => {
    await resolve({ id1, id2 }).expect(400);

    expect(await mappings!.countBy({ id1 })).toBe(0);
  });

  it('rejects unexpected fields', async () => {
    await resolve({
      id1,
      id2: 'XYZ456',
      unexpected: true,
    }).expect(400);

    expect(await mappings!.countBy({ id1 })).toBe(0);
  });
});
