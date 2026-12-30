import type { Ref, ShallowRef } from 'vue';

import { onScopeDispose, ref, shallowRef } from 'vue';

/**
 * 轮询进度数据
 * 注: 项目未统一引入 SSE，长任务进度使用「服务端写缓存 + 前端轮询」的方式，
 * 这里抽出通用轮询逻辑，由调用方注入取数函数，避免 hooks 包耦合具体业务 api
 */
export interface UseImportProgressOptions<T> {
  /** 轮询间隔(毫秒) */
  interval?: number;
  /** 请求失败回调 */
  onError?: (error: unknown) => void;
  /** 任务结束(成功或失败)回调 */
  onFinish?: (progress: T) => void;
  /** 表示「处理中」的状态值 */
  runningStatus?: string;
}

export interface UseImportProgressReturn<T> {
  /** 进度数据 */
  progress: ShallowRef<null | T>;
  /** 是否正在轮询 */
  running: Ref<boolean>;
  /** 立即拉取一次，返回是否仍在处理中 */
  refresh: () => Promise<boolean>;
  /** 开始轮询 */
  start: () => void;
  /** 停止轮询 */
  stop: () => void;
}

interface ProgressLike {
  status: string;
}

/**
 * 轮询导入进度
 *
 * @param fetcher 取数函数，返回 null 表示服务端没有任务
 * @param options 配置
 */
export function useImportProgress<T extends ProgressLike>(
  fetcher: () => Promise<null | T>,
  options: UseImportProgressOptions<T> = {},
): UseImportProgressReturn<T> {
  const {
    interval = 800,
    onError,
    onFinish,
    runningStatus = 'running',
  } = options;

  const progress = shallowRef() as ShallowRef<null | T>;
  const running = ref(false);
  let timer: null | ReturnType<typeof setTimeout> = null;
  let activeRequest: null | Promise<boolean> = null;
  let session = 0;
  let disposed = false;

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function stop() {
    session += 1;
    clearTimer();
    activeRequest = null;
    running.value = false;
  }

  function refresh(): Promise<boolean> {
    // 复用进行中的请求，避免并发重复拉取
    if (activeRequest) {
      return activeRequest;
    }
    const requestSession = session;
    activeRequest = (async () => {
      try {
        const result = await fetcher();
        // 轮询已被停止或重新开始，丢弃过期响应
        if (requestSession !== session) {
          return false;
        }
        progress.value = result;
        if (!result) {
          // 服务端已无任务(过期或已清理)，停止轮询避免空转
          stop();
          return false;
        }
        const isRunning = result.status === runningStatus;
        if (!isRunning) {
          stop();
          onFinish?.(result);
        }
        return isRunning;
      } catch (error) {
        if (requestSession === session) {
          stop();
          onError?.(error);
          console.error(error);
        }
        return false;
      } finally {
        if (requestSession === session) {
          activeRequest = null;
        }
      }
    })();
    return activeRequest;
  }

  function scheduleNext() {
    clearTimer();
    if (disposed || !running.value) {
      return;
    }
    timer = setTimeout(async () => {
      timer = null;
      if (disposed || !running.value) {
        return;
      }
      const isRunning = await refresh();
      if (isRunning) {
        scheduleNext();
      }
    }, interval);
  }

  function start() {
    if (disposed || running.value) {
      return;
    }
    running.value = true;
    void refresh().then((isRunning) => {
      if (isRunning) {
        scheduleNext();
      }
    });
  }

  onScopeDispose(() => {
    disposed = true;
    stop();
  });

  return { progress, running, start, stop, refresh };
}
