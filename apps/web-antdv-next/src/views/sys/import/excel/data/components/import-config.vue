<script setup lang="ts">
import type { FieldMapping, MappingMode } from '../util';

import type {
  FileInfo,
  SysImportExcelTemplateDetailVO,
  SysImportExcelTemplateVO,
} from '#/api';

import { computed, onBeforeUnmount, ref, watch } from 'vue';

import { useImportProgress } from '@vben/hooks';

import { Button, InputNumber, message, Modal, Space } from 'antdv-next';

import { analysisApi, analysisExcelApi, getImportProgressApi } from '#/api';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideRefreshCw,
  LucideSearch,
} from '#/components/icons';

import {
  computeColumnUsage,
  getCellIndex,
  getMissingRequired,
  matchColumns,
} from '../util';
import FieldMappingRow from './field-mapping-row.vue';
import ImportProgress from './import-progress.vue';

const props = defineProps<{
  importFile: FileInfo;
  sysImportExcelTemplate: SysImportExcelTemplateVO;
}>();

const emit = defineEmits(['next', 'prev']);

const START_ROW_MIN = 1;
const START_ROW_MAX = 10;

const startRow = ref(2);
const excelRows = ref<Array<Array<null | string>>>([]);
const mappings = ref<FieldMapping[]>([]);
const showPreview = ref(false);
const submitting = ref(false);
const showProgress = ref(false);

const templateId = computed(() => props.sysImportExcelTemplate?.id as string);

let nextStepTimer: null | ReturnType<typeof setTimeout> = null;

function clearNextStepTimer() {
  if (nextStepTimer) {
    clearTimeout(nextStepTimer);
    nextStepTimer = null;
  }
}

function scheduleNextStep() {
  clearNextStepTimer();
  nextStepTimer = setTimeout(() => {
    nextStepTimer = null;
    emit('next');
  }, 600);
}

const {
  progress,
  start: startPolling,
  stop: stopPolling,
} = useImportProgress(() => getImportProgressApi(templateId.value), {
  onFinish: (result) => {
    if (result.status === 'success') {
      // 保留完成态片刻，让用户看清结果再进入下一步
      scheduleNextStep();
    }
  },
});

const headerRow = computed(() => excelRows.value[startRow.value - 1] ?? []);

const columnOptions = computed(() => {
  return headerRow.value.map((item, index) => ({
    value: index,
    label: `${getCellIndex(index)}. ${item || '未命名列'}`,
  }));
});

const columnUsage = computed(() => computeColumnUsage(mappings.value));

const mappedCount = computed(
  () => mappings.value.filter((item) => item.mode !== 'ignore').length,
);

const missing = computed(() => getMissingRequired(mappings.value));

watch(
  () => props.sysImportExcelTemplate,
  () => initConfig(),
  { immediate: true },
);

/**
 * 初始化映射配置
 */
function initConfig() {
  const detailList = props.sysImportExcelTemplate?.detailList ?? [];
  const templateStartRow = props.sysImportExcelTemplate?.startRow ?? 2;
  startRow.value = Math.min(
    START_ROW_MAX,
    Math.max(START_ROW_MIN, templateStartRow),
  );
  mappings.value = detailList.map((item) => ({
    fieldName: item.fieldName,
    title: item.title ?? item.fieldName,
    fieldType: item.fieldType,
    fieldLength: item.fieldLength,
    dataRequired: item.dataRequired,
    dataOnly: item.dataOnly,
    mode: 'column' as MappingMode,
    columnIndex: null,
    fixedValue: null,
  }));
  loadExcel();
}

/**
 * 读取 Excel 前 10 行，用于表头预览与自动匹配
 */
async function loadExcel() {
  if (!props.importFile) {
    return;
  }
  const rows = await analysisExcelApi(props.importFile);
  excelRows.value = rows ?? [];
  autoMatch(false);
}

/**
 * 智能匹配
 *
 * @param showMessage 是否提示匹配结果
 */
function autoMatch(showMessage = true) {
  if (headerRow.value.length === 0) {
    message.warning('未读取到表头数据，请检查起始行设置');
    return;
  }
  const result = matchColumns(
    mappings.value.filter((item) => item.mode !== 'fixed'),
    headerRow.value,
  );
  mappings.value.forEach((item) => {
    if (item.mode === 'fixed') {
      return;
    }
    const index = result.get(item.fieldName);
    item.mode = 'column';
    item.columnIndex = index ?? null;
  });
  if (showMessage) {
    message.success(`已匹配 ${result.size} 个字段`);
  }
}

/**
 * 清空映射
 */
function clearAll() {
  mappings.value.forEach((item) => {
    item.mode = 'column';
    item.columnIndex = null;
    item.fixedValue = null;
  });
}

/**
 * 起始行变化
 */
function handleStartRowChange() {
  const row = excelRows.value[startRow.value - 1];
  if (!row) {
    message.warning('起始行超出已读取的数据范围，请重新选择文件');
    return;
  }
  autoMatch(false);
}

/**
 * 切换映射方式
 *
 * @param mapping 映射配置
 * @param mode 映射方式
 */
function handleModeChange(mapping: FieldMapping, mode: MappingMode) {
  mapping.mode = mode;
  if (mode === 'column') {
    mapping.fixedValue = null;
  } else if (mode === 'fixed') {
    mapping.columnIndex = null;
  } else {
    mapping.columnIndex = null;
    mapping.fixedValue = null;
  }
}

/**
 * 获取同列占用者
 *
 * @param mapping 映射配置
 */
function getConflictFields(mapping: FieldMapping): string[] {
  if (mapping.mode !== 'column' || mapping.columnIndex === null) {
    return [];
  }
  return (columnUsage.value[mapping.columnIndex] ?? []).filter(
    (title) => title !== mapping.title,
  );
}

/**
 * 组装导入规则
 */
function buildImportConfig(): SysImportExcelTemplateDetailVO[] {
  return mappings.value.map((item) => {
    return {
      fieldName: item.fieldName,
      index: item.mode === 'column' ? item.columnIndex : null,
      fixedValue: item.mode === 'fixed' ? item.fixedValue || null : null,
    };
  });
}

/**
 * 必填缺失确认
 */
function confirmMissing(): Promise<boolean> {
  const titles = missing.value.map((item) => item.title).join('、');
  return new Promise((resolve) => {
    Modal.confirm({
      title: `${missing.value.length} 个必填字段未映射`,
      content: `「${titles}」在 Excel 中没有对应列，继续后这些字段对应的数据会被标记为验证失败，可在预览页查看并修正。`,
      okText: '仍然继续',
      cancelText: '返回修改',
      okButtonProps: { danger: true },
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

/**
 * 提交解析任务
 */
async function handleNext() {
  if (missing.value.length > 0) {
    const confirmed = await confirmMissing();
    if (!confirmed) {
      return;
    }
  }
  await submitAnalysis();
}

/**
 * 提交解析任务并轮询进度
 */
async function submitAnalysis() {
  submitting.value = true;
  try {
    const submitted = await analysisApi(
      templateId.value,
      startRow.value,
      props.importFile,
      buildImportConfig(),
    );
    if (!submitted) {
      message.error('提交解析任务失败，请重试');
      return;
    }
    showProgress.value = true;
    startPolling();
  } catch (error) {
    console.error(error);
  } finally {
    submitting.value = false;
  }
}

/**
 * 返回修改映射
 */
function backToConfig() {
  clearNextStepTimer();
  stopPolling();
  showProgress.value = false;
}

onBeforeUnmount(() => {
  clearNextStepTimer();
  stopPolling();
});
</script>

<template>
  <ImportProgress
    v-if="showProgress"
    :progress="progress"
    stage="analysis"
    @back="backToConfig"
    @retry="submitAnalysis" />

  <div v-else class="mx-auto py-6">
    <!-- 起始行与表头预览 -->
    <div
      class="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <span class="text-sm text-muted-foreground">起始行</span>
      <InputNumber
        v-model:value="startRow"
        :max="START_ROW_MAX"
        :min="START_ROW_MIN"
        class="w-20"
        size="small"
        @change="handleStartRowChange" />
      <span class="text-xs text-muted-foreground">
        该行为表头，从其下一行开始读取数据
      </span>
      <Button
        class="ml-auto"
        size="small"
        type="link"
        @click="showPreview = !showPreview">
        {{ showPreview ? '收起表头预览' : '表头预览' }}
      </Button>
    </div>

    <div
      v-show="showPreview"
      class="mb-3 max-h-[220px] overflow-auto rounded-lg border border-border bg-card">
      <table class="w-full text-xs">
        <tbody>
          <tr
            v-for="(row, rowIndex) in excelRows"
            :key="rowIndex"
            :class="
              rowIndex === startRow - 1
                ? 'bg-primary-background-lightest font-medium text-foreground'
                : 'text-muted-foreground'
            ">
            <td
              class="w-10 shrink-0 border-r border-border px-3 py-1.5 text-center text-muted-foreground">
              {{ rowIndex + 1 }}
            </td>
            <td
              v-for="(cell, cellIndex) in row"
              :key="cellIndex"
              class="max-w-[200px] truncate border-r border-border px-3 py-1.5">
              {{ cell ?? '' }}
            </td>
          </tr>
          <tr v-if="excelRows.length === 0">
            <td class="px-4 py-6 text-center text-muted-foreground">
              未读取到数据，请确认文件内容
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 工具条 -->
    <div class="mb-2 flex items-center gap-3">
      <span class="text-xs text-muted-foreground">
        已映射
        <span class="font-medium text-foreground">{{ mappedCount }}</span>
        / {{ mappings.length }}
        <template v-if="missing.length > 0">
          ·
          <span class="text-warning-text">
            必填缺 {{ missing.length }} 项
          </span>
        </template>
      </span>
      <Space class="ml-auto">
        <Button size="small" @click="autoMatch(true)">
          <template #icon>
            <LucideSearch />
          </template>
          智能匹配
        </Button>
        <Button size="small" @click="clearAll">清空映射</Button>
      </Space>
    </div>

    <!-- 字段清单 -->
    <div class="overflow-hidden rounded-lg border border-border bg-card">
      <div
        class="grid grid-cols-[minmax(160px,1.1fr)_230px_minmax(200px,1fr)] gap-3 border-b border-border bg-background-deep px-4 py-2 text-xs font-medium text-muted-foreground">
        <span>模板字段</span>
        <span>映射方式</span>
        <span>取值</span>
      </div>
      <div class="max-h-[420px] overflow-y-auto">
        <FieldMappingRow
          v-for="mapping in mappings"
          :key="mapping.fieldName"
          :mapping="mapping"
          :column-options="columnOptions"
          :conflict-fields="getConflictFields(mapping)"
          :disabled="submitting"
          @change-mode="(mode) => handleModeChange(mapping, mode)"
          @change-column="(index) => (mapping.columnIndex = index ?? null)"
          @change-fixed="(value) => (mapping.fixedValue = value)" />
        <div
          v-if="mappings.length === 0"
          class="px-4 py-8 text-center text-sm text-muted-foreground">
          当前模板未配置导入字段，请联系管理员
        </div>
      </div>
    </div>

    <!-- 底部操作 -->
    <div class="mt-3 flex items-center gap-3">
      <span v-if="missing.length > 0" class="text-xs text-warning-text">
        {{ missing.length }} 个必填字段未映射，继续后对应数据会被标记验证失败
      </span>
      <Space class="ml-auto">
        <Button @click="emit('prev')">
          <template #icon>
            <LucideArrowLeft />
          </template>
          上一步
        </Button>
        <Button :loading="submitting" type="primary" @click="handleNext">
          <template #icon>
            <LucideArrowRight v-if="!submitting" />
            <LucideRefreshCw v-else />
          </template>
          下一步
        </Button>
      </Space>
    </div>
  </div>
</template>

<style scoped></style>
