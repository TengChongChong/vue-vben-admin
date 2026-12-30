<script setup lang="ts">
import type { FieldMapping, MappingMode } from '../util';

import { computed } from 'vue';

import { Input, Segmented, Select } from 'antdv-next';

const props = defineProps<{
  columnOptions: Array<{ label: string; value: number }>;
  conflictFields: string[];
  disabled?: boolean;
  mapping: FieldMapping;
}>();

const emit = defineEmits(['changeColumn', 'changeFixed', 'changeMode']);

const MODE_OPTIONS = [
  { label: 'Excel 列', value: 'column' },
  { label: '固定值', value: 'fixed' },
  { label: '忽略', value: 'ignore' },
];

const isMissingRequired = computed(() => {
  if (!props.mapping.dataRequired) {
    return false;
  }
  if (props.mapping.mode === 'column') {
    return props.mapping.columnIndex === null;
  }
  if (props.mapping.mode === 'fixed') {
    return !props.mapping.fixedValue;
  }
  return true;
});

const typeText = computed(() => {
  const type = props.mapping.fieldType ?? '';
  const length = props.mapping.fieldLength;
  return length ? `${type}(${length})` : type;
});

/**
 * 切换映射方式，同时清空另一种方式的值，避免脏数据
 *
 * @param mode 映射方式
 */
function handleModeChange(mode: MappingMode) {
  emit('changeMode', mode);
}
</script>

<template>
  <div
    class="group grid grid-cols-[minmax(160px,1.1fr)_230px_minmax(200px,1fr)] items-center gap-3 border-b border-border px-4 py-2.5 transition-colors"
    :class="[
      isMissingRequired ? 'bg-destructive/5' : 'hover:bg-accent/40',
      mapping.mode === 'ignore' ? 'opacity-60' : '',
    ]">
    <!-- 字段信息 -->
    <div class="min-w-0">
      <div class="flex items-center gap-1.5">
        <span
          v-if="mapping.dataRequired"
          class="text-sm leading-none text-destructive"
          title="必填字段">
          *
        </span>
        <span class="truncate text-sm text-foreground" :title="mapping.title">
          {{ mapping.title || mapping.fieldName }}
        </span>
      </div>
      <div class="mt-0.5 flex items-center gap-1.5">
        <span
          v-if="typeText"
          class="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
          {{ typeText }}
        </span>
        <span
          v-if="mapping.dataOnly"
          class="rounded bg-warning-background-lighter px-1.5 py-0.5 text-[11px] text-warning-text">
          唯一
        </span>
      </div>
    </div>

    <!-- 映射方式 -->
    <Segmented
      :options="MODE_OPTIONS"
      :value="mapping.mode"
      :disabled="disabled"
      block
      size="small"
      @change="(value) => handleModeChange(value as MappingMode)" />

    <!-- 取值 -->
    <div class="min-w-0">
      <template v-if="mapping.mode === 'column'">
        <Select
          :value="mapping.columnIndex ?? undefined"
          :options="columnOptions"
          :disabled="disabled"
          :status="conflictFields.length > 0 ? 'warning' : undefined"
          allow-clear
          class="w-full"
          option-filter-prop="label"
          placeholder="选择对应的 Excel 列"
          show-search
          size="small"
          @change="(value) => emit('changeColumn', value)" />
        <div
          v-if="conflictFields.length > 0"
          class="mt-1 truncate text-[11px] text-warning-text">
          该列已被「{{ conflictFields.join('、') }}」使用
        </div>
      </template>
      <template v-else-if="mapping.mode === 'fixed'">
        <Input
          :value="mapping.fixedValue ?? ''"
          :disabled="disabled"
          :status="isMissingRequired ? 'warning' : undefined"
          placeholder="输入固定值，如：研发部"
          size="small"
          @update:value="(value) => emit('changeFixed', value)" />
      </template>
      <span v-else class="text-xs text-muted-foreground">
        不导入该字段，正式表对应字段保持数据库默认值
      </span>
    </div>
  </div>
</template>
