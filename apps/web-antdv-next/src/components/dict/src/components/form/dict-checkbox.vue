<script lang="ts" setup>
import type { DictCheckboxProps } from '../../props';

import { computed, onMounted, ref, watch } from 'vue';

import { CheckboxGroup } from 'antdv-next';

import {
  convertArrayValue,
  getSelectModelArray,
} from '#/components/form/src/helper';

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(defineProps<DictCheckboxProps>(), {
  value: [],
});

const emit = defineEmits(['change', 'update:value']);

const currentValue = ref<string[]>([]);

/**
 * 选项
 */
const options = computed(() => {
  return getSelectModelArray(props.dictType);
});

/**
 * 处理传入的value，统一转为string类型数组
 */
function convertValue() {
  currentValue.value = convertArrayValue(props.value);
}

onMounted(() => {
  convertValue();
});

watch(() => props.value, convertValue);

/**
 * antdv-next 的 CheckboxGroup 会先 emit('change') 再触发 onUpdate:value，
 * 因此此处不能读取 currentValue（此时还是旧值），必须使用事件参数。
 */
function handleChange(value: string[]) {
  const relValue = value ?? [];
  currentValue.value = relValue;
  emit('change', relValue);
  emit('update:value', relValue);
}
</script>
<template>
  <CheckboxGroup
    v-bind="$attrs"
    v-model:value="currentValue"
    :options="options"
    @change="handleChange" />
</template>
