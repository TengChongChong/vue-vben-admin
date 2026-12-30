import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authenticateResponseInterceptor } from './preset-interceptors';
import { RequestClient } from './request-client';

function createDeferred<T>() {
  let reject!: (reason?: unknown) => void;
  let resolve!: (value: PromiseLike<T> | T) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
}

describe('authenticateResponseInterceptor', () => {
  let mock: MockAdapter;
  let requestClient: RequestClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    mock = new MockAdapter(axios);
    requestClient = new RequestClient();
  });

  afterEach(() => {
    mock.reset();
  });

  function setupInterceptor({
    doReAuthenticate = vi.fn().mockResolvedValue(undefined),
    doRefreshToken,
  }: {
    doReAuthenticate?: () => Promise<void>;
    doRefreshToken: () => Promise<string>;
  }) {
    let currentToken = 'expired';
    requestClient.addRequestInterceptor({
      fulfilled: (config) => {
        config.headers.Authorization = `Bearer ${currentToken}`;
        return config;
      },
    });
    requestClient.addResponseInterceptor(
      authenticateResponseInterceptor({
        client: requestClient,
        doReAuthenticate,
        doRefreshToken: async () => {
          const token = await doRefreshToken();
          currentToken = token;
          return token;
        },
        enableRefreshToken: true,
        formatToken: (token) => `Bearer ${token}`,
      }),
    );
    return { doReAuthenticate, doRefreshToken };
  }

  function mockEndpoints() {
    const authHeaders: string[] = [];
    for (const url of ['/a', '/b']) {
      mock.onGet(url).reply((config) => {
        const authorization = String(config.headers?.Authorization ?? '');
        authHeaders.push(authorization);
        return authorization === 'Bearer refreshed'
          ? [200, { url }]
          : [401, { message: 'unauthorized' }];
      });
    }
    return authHeaders;
  }

  it('并发 401 只刷新一次，刷新成功后队列请求带新 token 重试', async () => {
    const authHeaders = mockEndpoints();
    const refreshDeferred = createDeferred<string>();
    const doRefreshToken = vi.fn(() => refreshDeferred.promise);
    const { doReAuthenticate } = setupInterceptor({ doRefreshToken });

    const requestA = requestClient.get('/a');
    const requestB = requestClient.get('/b');

    await vi.waitFor(() => {
      expect(doRefreshToken).toHaveBeenCalledTimes(1);
      expect(requestClient.refreshTokenQueue).toHaveLength(1);
    });

    refreshDeferred.resolve('refreshed');

    const [responseA, responseB] = await Promise.all([requestA, requestB]);
    expect(responseA.data).toEqual({ url: '/a' });
    expect(responseB.data).toEqual({ url: '/b' });
    expect(doRefreshToken).toHaveBeenCalledTimes(1);
    expect(doReAuthenticate).not.toHaveBeenCalled();
    expect(requestClient.refreshTokenQueue).toHaveLength(0);
    expect(requestClient.isRefreshing).toBe(false);
    expect(authHeaders).toContain('Bearer refreshed');
  });

  it('刷新失败时拒绝队列中的所有请求并只触发一次重新认证', async () => {
    mockEndpoints();
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const refreshDeferred = createDeferred<string>();
    const doRefreshToken = vi.fn(() => refreshDeferred.promise);
    const { doReAuthenticate } = setupInterceptor({ doRefreshToken });

    const requestA = requestClient.get('/a');
    const requestB = requestClient.get('/b');

    await vi.waitFor(() => {
      expect(doRefreshToken).toHaveBeenCalledTimes(1);
      expect(requestClient.refreshTokenQueue).toHaveLength(1);
    });

    refreshDeferred.reject(new Error('refresh failed'));

    const results = await Promise.allSettled([requestA, requestB]);
    expect(results.every((item) => item.status === 'rejected')).toBe(true);
    expect(doRefreshToken).toHaveBeenCalledTimes(1);
    expect(doReAuthenticate).toHaveBeenCalledTimes(1);
    expect(requestClient.refreshTokenQueue).toHaveLength(0);
    expect(requestClient.isRefreshing).toBe(false);
    expect(consoleError).toHaveBeenCalled();
  });

  it('重试后仍然 401 时不再触发刷新，避免死循环', async () => {
    for (const url of ['/a', '/b']) {
      mock.onGet(url).reply(401, { message: 'unauthorized' });
    }
    const doRefreshToken = vi.fn().mockResolvedValue('refreshed');
    const doReAuthenticate = vi.fn().mockResolvedValue(undefined);
    setupInterceptor({ doReAuthenticate, doRefreshToken });

    const results = await Promise.allSettled([
      requestClient.get('/a'),
      requestClient.get('/b'),
    ]);

    expect(results.every((item) => item.status === 'rejected')).toBe(true);
    expect(doRefreshToken).toHaveBeenCalledTimes(1);
    expect(doReAuthenticate).toHaveBeenCalled();
    expect(requestClient.isRefreshing).toBe(false);
  });
});
