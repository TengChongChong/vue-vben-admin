<script setup lang="ts">
import type { SysImportProgress } from '#/api';

import { computed, onBeforeUnmount, ref } from 'vue';

import { Button, Progress } from 'antdv-next';

import {
  LucideArrowLeft,
  LucideCheck,
  LucideFileX,
  LucideHardDriveDownload,
  LucideHardDriveUpload,
  LucideRefreshCw,
} from '#/components/icons';

const props = defineProps<{
  progress: null | SysImportProgress;
  stage: 'analysis' | 'import';
}>();

const emit = defineEmits(['back', 'retry']);

let startedAt = Date.now();
const elapsed = ref(0);
const timer = setInterval(() => {
  elapsed.value = Math.floor((Date.now() - startedAt) / 1000);
}, 1000);

onBeforeUnmount(() => {
  clearInterval(timer);
});

const isFailed = computed(() => props.progress?.status === 'failed');
const isSuccess = computed(() => props.progress?.status === 'success');

const stageTitle = computed(() => {
  if (isSuccess.value) {
    return props.stage === 'analysis' ? '数据解析完成' : '数据导入完成';
  }
  if (isFailed.value) {
    return props.stage === 'analysis' ? '数据解析失败' : '数据导入失败';
  }
  return props.stage === 'analysis' ? '正在解析数据' : '正在写入正式表';
});

const stageDesc = computed(() => {
  if (props.stage === 'analysis') {
    return '正在逐行读取文件并完成字段校验，请勿关闭页面';
  }
  return '正在将验证通过的数据分批写入，请勿关闭页面';
});

const total = computed(() => props.progress?.total ?? 0);
const done = computed(() => props.progress?.done ?? 0);
const fail = computed(() => props.progress?.fail ?? 0);

const unknownTotal = computed(() => total.value <= 0);
const percent = computed(() => {
  if (unknownTotal.value) {
    return 0;
  }
  return Math.min(100, Math.round((done.value / total.value) * 100));
});

const progressStatus = computed(() => {
  if (isFailed.value) {
    return 'exception' as const;
  }
  if (isSuccess.value) {
    return 'success' as const;
  }
  return 'active' as const;
});

const elapsedText = computed(() => {
  const seconds = elapsed.value;
  if (seconds < 60) {
    return `${seconds} 秒`;
  }
  return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
});

const stageIcon = computed(() => {
  if (isSuccess.value) {
    return LucideCheck;
  }
  if (isFailed.value) {
    return LucideFileX;
  }
  return props.stage === 'analysis'
    ? LucideHardDriveUpload
    : LucideHardDriveDownload;
});

/**
 * 开始计时
 */
function restart() {
  startedAt = Date.now();
  elapsed.value = 0;
}

defineExpose({ restart });
</script>

<template>
  <div class="mx-auto w-full max-w-[720px] py-10">
    <div
      class="rounded-xl border border-border bg-card p-7 shadow-sm transition-colors">
      <!-- 阶段标题 -->
      <div class="flex items-start gap-3">
        <span
          class="flex size-10 shrink-0 items-center justify-center rounded-lg"
          :class="[
            isFailed
              ? 'bg-destructive/10 text-destructive'
              : isSuccess
                ? 'bg-success/10 text-success'
                : 'bg-primary-background-lighter text-primary-text',
          ]">
          <component :is="stageIcon" class="size-5" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="text-base font-medium text-foreground">
            {{ stageTitle }}
          </div>
          <div class="mt-0.5 text-xs leading-5 text-muted-foreground">
            {{ isFailed ? (progress?.message ?? stageDesc) : stageDesc }}
          </div>
        </div>
        <span class="shrink-0 text-xs tabular-nums text-muted-foreground">
          已用时 {{ elapsedText }}
        </span>
      </div>

      <!-- 进度条 -->
      <div class="mt-6">
        <div
          v-if="unknownTotal"
          class="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            class="progress-indeterminate absolute inset-y-0 w-1/3 rounded-full bg-primary"></div>
        </div>
        <Progress
          v-else
          :percent="percent"
          :show-info="false"
          :status="progressStatus" />
        <div
          class="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            已处理
            <span class="font-medium tabular-nums text-foreground">
              {{ done.toLocaleString() }}
            </span>
            行
          </span>
          <span v-if="!unknownTotal" class="tabular-nums">
            {{ percent }}%
          </span>
        </div>
      </div>

      <!-- 指标 -->
      <div class="mt-6 grid grid-cols-3 gap-3">
        <div class="rounded-lg bg-background-deep px-4 py-3">
          <div class="text-xs text-muted-foreground">
            {{ stage === 'analysis' ? '已读取' : '已处理' }}
          </div>
          <div class="mt-1 text-lg font-medium tabular-nums text-foreground">
            {{ done.toLocaleString() }}
          </div>
        </div>
        <div class="rounded-lg bg-background-deep px-4 py-3">
          <div class="text-xs text-muted-foreground">总行数</div>
          <div class="mt-1 text-lg font-medium tabular-nums text-foreground">
            {{ unknownTotal ? '统计中' : total.toLocaleString() }}
          </div>
        </div>
        <div class="rounded-lg bg-background-deep px-4 py-3">
          <div class="text-xs text-muted-foreground">验证失败</div>
          <div
            class="mt-1 text-lg font-medium tabular-nums"
            :class="[
              stage === 'import' && fail > 0
                ? 'text-destructive'
                : 'text-foreground',
            ]">
            {{ stage === 'import' ? fail.toLocaleString() : '—' }}
          </div>
        </div>
      </div>

      <!-- 失败操作 -->
      <div v-if="isFailed" class="mt-6 flex justify-end gap-2">
        <Button @click="emit('back')">
          <template #icon>
            <LucideArrowLeft />
          </template>
          返回上一步
        </Button>
        <Button type="primary" @click="emit('retry')">
          <template #icon>
            <LucideRefreshCw />
          </template>
          重试
        </Button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.progress-indeterminate {
  animation: progress-slide 1.2s ease-in-out infinite;
}

@keyframes progress-slide {
  0% {
    left: -33%;
  }

  100% {
    left: 100%;
  }
}
</style>
