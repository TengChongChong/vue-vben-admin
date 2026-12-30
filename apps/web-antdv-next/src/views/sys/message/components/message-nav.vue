<script setup lang="ts">
import { onMounted } from 'vue';

import { Badge, Menu, MenuItem } from 'antdv-next';

import {
  LucideFilePen,
  LucideMailbox,
  LucideMailCheck,
  LucideMails,
} from '#/components/icons';
import { useMessageUnreadCount } from '#/views/sys/message/composables/use-message-unread-count';

const props = withDefaults(
  defineProps<{
    selectedKeys?: string;
  }>(),
  {
    selectedKeys: 'receive',
  },
);

const emit = defineEmits<{
  'update:selectedKeys': [key: string];
}>();

const { refreshUnreadCount, unreadCount } = useMessageUnreadCount();

function handleSelect(info: { key: number | string }) {
  emit('update:selectedKeys', String(info.key));
}

onMounted(() => {
  refreshUnreadCount();
});

defineExpose({
  refreshUnreadCount,
});
</script>

<template>
  <div class="personal-nav-wrapper">
    <Menu
      :selected-keys="[props.selectedKeys]"
      class="personal-nav"
      mode="inline"
      @select="handleSelect">
      <MenuItem key="edit">
        <template #icon>
          <LucideFilePen />
        </template>
        写消息
      </MenuItem>
      <MenuItem key="receive">
        <template #icon>
          <LucideMailbox />
        </template>
        <Badge :count="unreadCount" :offset="[16, 6]">
          <span>收信箱</span>
        </Badge>
      </MenuItem>
      <MenuItem key="draft">
        <template #icon>
          <LucideMails />
        </template>
        草稿箱
      </MenuItem>
      <MenuItem key="has-been-sent">
        <template #icon>
          <LucideMailCheck />
        </template>
        已发送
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
