<script setup lang="ts">
import { Menu, MenuItem } from 'antdv-next';

import {
  LucideLayers,
  LucideLockKeyhole,
  LucideShieldCheck,
  LucideUserRound,
} from '#/components/icons';

const props = withDefaults(
  defineProps<{
    selectedKeys?: string;
  }>(),
  {
    selectedKeys: 'profile-overview',
  },
);

const emit = defineEmits<{
  'update:selectedKeys': [key: string];
}>();

function handleSelect(info: { key: number | string }) {
  emit('update:selectedKeys', String(info.key));
}
</script>

<template>
  <!-- 导航 -->
  <div class="personal-nav-wrapper">
    <Menu
      :selected-keys="[props.selectedKeys]"
      class="personal-nav"
      mode="inline"
      @select="handleSelect">
      <MenuItem key="profile-overview">
        <template #icon>
          <LucideLayers />
        </template>
        概览
      </MenuItem>
      <MenuItem key="personal-information">
        <template #icon>
          <LucideUserRound />
        </template>
        我的资料
      </MenuItem>
      <MenuItem key="account-security">
        <template #icon>
          <LucideShieldCheck />
        </template>
        安全设置
      </MenuItem>
      <MenuItem key="change-password">
        <template #icon>
          <LucideLockKeyhole />
        </template>
        修改密码
      </MenuItem>
    </Menu>
  </div>
</template>

<style lang="scss" scoped>
.personal-nav-wrapper {
  :deep(.ant-menu) {
    border-inline-end: 0;

    .ant-menu-item {
      margin: 6px 0;

      .ant-menu-item-icon {
        width: 1rem;
      }
    }
  }
}
</style>
