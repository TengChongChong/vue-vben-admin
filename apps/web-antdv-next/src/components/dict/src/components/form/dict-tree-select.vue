<script lang="ts" setup>
import type { DictTreeSelectProps } from '../../props';

import { computed, onMounted, ref, watch } from 'vue';

import { cn } from '@vben/utils';

import { TreeSelect } from 'antdv-next';

import { HighlightText } from '#/components/highlight-text';
import { useDictStore } from '#/store';

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(defineProps<DictTreeSelectProps>(), {
  multiple: false,
});

const emit = defineEmits(['change', 'update:value']);

const currentValue = ref<Array<string> | string | undefined>();
const searchValue = ref('');

const dictStore = useDictStore();

/**
 * 选项
 */
const options = computed(() => {
  return dictStore.selectTree(props.dictType);
});

onMounted(() => {
  convertValue();
});

function convertValue() {
  currentValue.value = props.multiple
    ? (props.value ?? [])
    : (props.value ?? undefined);
}

watch(() => props.value, convertValue);

/**
 * antdv-next 的 TreeSelect 会先 emit('change') 再 emit('update:value')，
 * 因此此处不能读取 currentValue（此时还是旧值），必须使用事件参数。
 */
function handleChange(value: Array<string> | string | undefined) {
  const relValue = props.multiple ? (value ?? []) : value;
  currentValue.value = relValue;
  emit('change', relValue);
  emit('update:value', relValue);
}
</script>
<template>
  <TreeSelect
    v-bind="$attrs"
    v-model:search-value="searchValue"
    v-model:value="currentValue"
    :class="cn(props.class, 'w-full')"
    :multiple="props.multiple"
    :styles="{ popup: { root: { maxHeight: '400px', overflow: 'auto' } } }"
    :tree-data="options"
    allow-clear
    show-search
    tree-node-filter-prop="label"
    @change="handleChange">
    <template #treeTitleRender="{ label }">
      <!-- 高亮关键字 -->
      <template v-if="label">
        <HighlightText :keyword="searchValue" :text="label" />
      </template>
    </template>
  </TreeSelect>
</template>
