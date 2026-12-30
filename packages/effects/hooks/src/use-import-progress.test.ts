import { effectScope } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useImportProgress } from './use-import-progress';

interface TestProgress {
  done: number;
  fail: number;
  status: string;
  total: number;
}

function createDeferred<T>() {
  let reject!: (reason?: unknown) => void;
  let resolve!: (value: PromiseLike<T> | T) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
}

describe('useImportProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('前置请求未返回时不发起下一次轮询，避免并发重叠', async () => {
    const first = createDeferred<TestProgress>();
    const second = createDeferred<TestProgress>();
    const fetcher = vi
      .fn<() => Promise<TestProgress>>()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);

    const scope = effectScope();
    const result = scope.run(() =>
      useImportProgress(fetcher, { interval: 100 }),
    );
    if (!result) {
      throw new Error('effectScope 未激活');
    }
    const { progress, start } = result;

    start();
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 首次请求未返回，即使超过多个轮询周期也不应发起新请求
    await vi.advanceTimersByTimeAsync(500);
    expect(fetcher).toHaveBeenCalledTimes(1);

    first.resolve({ status: 'running', total: 10, done: 2, fail: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(progress.value).toEqual({
      status: 'running',
      total: 10,
      done: 2,
      fail: 0,
    });

    // 前一次完成后才按间隔发起下一次
    await vi.advanceTimersByTimeAsync(100);
    expect(fetcher).toHaveBeenCalledTimes(2);

    second.resolve({ status: 'success', total: 10, done: 10, fail: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(progress.value?.status).toBe('success');

    scope.stop();
  });

  it('任务完成时停止轮询并只回调一次 onFinish', async () => {
    const fetcher = vi
      .fn<() => Promise<TestProgress>>()
      .mockResolvedValueOnce({ status: 'running', total: 10, done: 1, fail: 0 })
      .mockResolvedValueOnce({
        status: 'success',
        total: 10,
        done: 9,
        fail: 1,
      });
    const onFinish = vi.fn();

    const scope = effectScope();
    const result = scope.run(() =>
      useImportProgress(fetcher, { interval: 100, onFinish }),
    );
    if (!result) {
      throw new Error('effectScope 未激活');
    }
    const { running, start } = result;

    start();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(running.value).toBe(true);

    await vi.advanceTimersByTimeAsync(100);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(running.value).toBe(false);
    expect(onFinish).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(fetcher).toHaveBeenCalledTimes(2);

    scope.stop();
  });

  it('多个 refresh 并发调用复用同一个进行中的请求', async () => {
    const deferred = createDeferred<TestProgress>();
    const fetcher = vi
      .fn<() => Promise<TestProgress>>()
      .mockImplementation(() => deferred.promise);

    const scope = effectScope();
    const result = scope.run(() => useImportProgress(fetcher));
    if (!result) {
      throw new Error('effectScope 未激活');
    }
    const { refresh } = result;

    const first = refresh();
    const second = refresh();
    expect(fetcher).toHaveBeenCalledTimes(1);

    deferred.resolve({ status: 'running', total: 5, done: 1, fail: 0 });
    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);

    scope.stop();
  });

  it('组件卸载后停止轮询并丢弃过期响应', async () => {
    const deferred = createDeferred<TestProgress>();
    const fetcher = vi
      .fn<() => Promise<TestProgress>>()
      .mockImplementation(() => deferred.promise);

    const scope = effectScope();
    const result = scope.run(() =>
      useImportProgress(fetcher, { interval: 100 }),
    );
    if (!result) {
      throw new Error('effectScope 未激活');
    }
    const { progress, running, start } = result;

    start();
    expect(fetcher).toHaveBeenCalledTimes(1);

    scope.stop();
    expect(running.value).toBe(false);

    deferred.resolve({ status: 'running', total: 5, done: 1, fail: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(progress.value).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1000);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
