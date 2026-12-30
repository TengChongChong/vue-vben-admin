<script setup lang="ts">
import type { SysRole } from '#/api';
import type { RoleSelectProps } from '#/components/role/src/props';

import { computed, onMounted, ref, watch } from 'vue';

import { useUserStore } from '@vben/stores';
import { cn } from '@vben/utils';

import { Select } from 'antdv-next';

import { selectAllSysRoleApi, selectRoleByDeptApi } from '#/api';
import {
  convertArrayValue,
  convertSingleValue,
} from '#/components/form/src/helper';

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(defineProps<RoleSelectProps>(), {
  type: 'all',
});

const emit = defineEmits(['change', 'update:value']);

const userStore = useUserStore();
const currentValue = ref<Array<string> | string | undefined>();

const roleList = ref<SysRole[]>([]);

// antdv-next 的 Select 不再支持通过子元素声明选项，必须使用 options
const roleOptions = computed(() =>
  roleList.value.map((item) => ({
    label: item.name,
    value: item.id,
  })),
);

onMounted(() => {
  convertValue();
});

function convertValue() {
  currentValue.value =
    props.mode === undefined
      ? convertSingleValue(props.value as string)
      : convertArrayValue(props.value as string[]);
}

watch(() => props.value, convertValue);

watch(
  () => [props.type, props.deptId],
  () => loadOptions(),
);

function loadOptions() {
  if (props.type === 'all') {
    selectAllSysRoleApi().then((res) => {
      roleList.value = res;
    });
  } else if (props.type === 'current') {
    const deptId = userStore.userInfo?.deptId;
    if (deptId) {
      selectRoleByDeptApi(deptId).then((res) => {
        roleList.value = res;
      });
    }
  } else {
    if (props.deptId) {
      selectRoleByDeptApi(props.deptId).then((res) => {
        roleList.value = res;
      });
    }
  }
}

loadOptions();

function handleChange(value) {
  currentValue.value = value;
  emit('change', value);
  emit('update:value', value);
}
</script>

<template>
  <Select
    v-model:value="currentValue"
    :class="cn(props.class, 'w-full')"
    :mode="props.mode"
    :options="roleOptions"
    option-filter-prop="label"
    show-search
    v-bind="$attrs"
    @change="handleChange" />
</template>

<style scoped></style>
