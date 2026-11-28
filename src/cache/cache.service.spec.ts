import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import { CacheService } from './cache.service';

jest.mock('redis', () => ({
  createClient: jest.fn(),
}));

describe('CacheService', () => {
  let service: CacheService;

  const client = {
    on: jest.fn(),
    connect: jest.fn(),
    get: jest.fn(),
    set: jest.fn(),
    destroy: jest.fn(),
    isReady: true,
    isOpen: true,
  };

  beforeEach(() => {
    jest.resetAllMocks();

    client.isReady = true;
    client.isOpen = true;
    client.connect.mockResolvedValue(undefined);
    client.set.mockResolvedValue('OK');

    jest.mocked(createClient).mockReturnValue(
      client as unknown as ReturnType<typeof createClient>,
    );

    const config = new ConfigService({
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: '6380',
    });

    service = new CacheService(config);
  });

  it('does not prevent startup when Redis connection fails', async () => {
    client.connect.mockRejectedValueOnce(new Error('Connection refused'));

    await expect(service.onModuleInit()).resolves.toBeUndefined();
  });

  it('returns the cached value when Redis is ready', async () => {
    client.get.mockResolvedValueOnce('cached-user-id');

    await expect(service.get('test-key')).resolves.toBe('cached-user-id');

    expect(client.get).toHaveBeenCalledWith('test-key');
  });

  it('returns null when Redis is not ready', async () => {
    client.isReady = false;

    await expect(service.get('test-key')).resolves.toBeNull();

    expect(client.get).not.toHaveBeenCalled();
  });

  it('returns null when a Redis read fails', async () => {
    client.get.mockRejectedValueOnce(new Error('Connection lost'));

    await expect(service.get('test-key')).resolves.toBeNull();
  });

  it('writes the value with an expiration', async () => {
    await service.set('test-key', 'user-id', 3600);

    expect(client.set).toHaveBeenCalledWith(
      'test-key',
      'user-id',
      { EX: 3600 },
    );
  });

  it('skips writing when Redis is not ready', async () => {
    client.isReady = false;

    await expect(
      service.set('test-key', 'user-id', 3600),
    ).resolves.toBeUndefined();

    expect(client.set).not.toHaveBeenCalled();
  });

  it('does not propagate a Redis write failure', async () => {
    client.set.mockRejectedValueOnce(new Error('Connection lost'));

    await expect(
      service.set('test-key', 'user-id', 3600),
    ).resolves.toBeUndefined();
  });

  it('destroys an open connection during shutdown', () => {
    service.onModuleDestroy();

    expect(client.destroy).toHaveBeenCalledTimes(1);
  });

  it('does not destroy an already closed connection', () => {
    client.isOpen = false;

    service.onModuleDestroy();

    expect(client.destroy).not.toHaveBeenCalled();
  });
});