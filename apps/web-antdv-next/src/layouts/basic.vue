<script lang="ts" setup>
import type { NotificationItem } from '@vben/layouts';
import type { TimeoutHandle } from '@vben/types';

import type { SysMessage } from '#/api';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { AuthenticationLoginExpiredModal, useVbenModal } from '@vben/common-ui';
import { VBEN_DOC_URL, VBEN_GITHUB_URL } from '@vben/constants';
import { useWatermark } from '@vben/hooks';
import {
  BasicLayout,
  LockScreen,
  Notification,
  UserDropdown,
} from '@vben/layouts';
import { preferences, usePreferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';
import { formatToNow, openWindow } from '@vben/utils';

import {
  getSysConfigByKeyApi,
  infoApi,
  removeByIdsApi,
  selectReceiveApi,
  setReadApi,
} from '#/api';
import {
  LucideBookOpenText,
  LucideCircleHelp,
  LucideUserRound,
  SvgGithubIcon,
} from '#/components/icons';
import TenantSwitcher from '#/components/tenant/tenant-switcher.vue';
import { $t } from '#/locales';
import { useAuthStore, useDictStore } from '#/store';
import LoginForm from '#/views/_core/authentication/login.vue';
import { SysMessageDetailsStatus } from '#/views/sys/message/components/data';
import MessageInfoModal from '#/views/sys/message/components/info-modal.vue';

const notifications = ref<NotificationItem[]>([]);

const router = useRouter();
const userStore = useUserStore();
const authStore = useAuthStore();
const accessStore = useAccessStore();
const dictStore = useDictStore();

const { destroyWatermark, updateWatermark } = useWatermark();
const { isDark } = usePreferences();

// 消息检查定时任务间隔时间
let timeStamp: null | number = null;
// 消息检查定时任务
let messageCheckTimeout: null | TimeoutHandle = null;
// 组件是否已卸载，避免异步回调后继续调度轮询
let isUnmounted = false;

const [BaseMessageInfoModal, baseMessageInfoModalApi] = useVbenModal({
  connectedComponent: MessageInfoModal,
});

const showDot = computed(() =>
  notifications.value.some((item) => !item.isRead),
);

dictStore.initDict(true);

const menus = computed(() => [
  {
    handler: () => {
      openWindow(VBEN_DOC_URL, {
        target: '_blank',
      });
    },
    icon: LucideBookOpenText,
    text: $t('ui.widgets.document'),
  },
  {
    handler: () => {
      openWindow(VBEN_GITHUB_URL, {
        target: '_blank',
      });
    },
    icon: SvgGithubIcon,
    text: 'GitHub',
  },
  {
    handler: () => {
      openWindow(`${VBEN_GITHUB_URL}/issues`, {
        target: '_blank',
      });
    },
    icon: LucideCircleHelp,
    text: $t('ui.widgets.qa'),
  },
  {
    handler: () => {
      router.push('/auth/personal/index');
    },
    icon: LucideUserRound,
    text: '个人中心',
  },
]);

const avatar = computed(() => {
  return userStore.userInfo?.avatar ?? preferences.app.defaultAvatar;
});

async function handleLogout() {
  await authStore.logout(false);
}

/**
 * 加载未读消息
 */
function loadNotification() {
  selectReceiveApi(
    {
      detailsStatus: SysMessageDetailsStatus.RECEIVE_STATUS_UNREAD,
    },
    { pageSize: 10 },
  ).then((res) => {
    notifications.value = res.records.map((item: SysMessage) => {
      return {
        ...item,
        date: formatToNow(item.sendDate),
        isRead:
          item.detailsStatus ===
          SysMessageDetailsStatus.RECEIVE_STATUS_ALREADY_READ,
      };
    });
  });
}

function refreshMessage() {
  loadNotification();
}

function stopMessageCheck() {
  if (messageCheckTimeout) {
    clearTimeout(messageCheckTimeout);
    messageCheckTimeout = null;
  }
}

function refreshData() {
  stopMessageCheck();
  if (isUnmounted || !timeStamp) {
    return;
  }
  messageCheckTimeout = setTimeout(() => {
    messageCheckTimeout = null;
    if (isUnmounted) {
      return;
    }
    if (checkAuth()) {
      refreshMessage();
      // 本轮检查结束后继续调度下一轮
      refreshData();
    }
  }, timeStamp);
}

/**
 * 检查是否已登录
 */
function checkAuth() {
  if (accessStore.accessToken) {
    return true;
  }
  stopMessageCheck();
  return false;
}

/**
 * 消息全部标记为已读
 */
function handleMakeAllAsRead() {
  setReadApi().then(() => {
    refreshMessage();
  });
}

/**
 * 清空通知（全部标记为已读）
 */
function handleNoticeClear() {
  setReadApi().then(() => {
    refreshMessage();
  });
}

/**
 * 删除单条收信记录
 */
function remove(id: number | string) {
  removeByIdsApi(String(id)).then(() => {
    refreshMessage();
  });
}

const handleClick = (item: NotificationItem) => {
  // 如果通知项有链接，点击时跳转
  if (item.link) {
    navigateTo(item.link, item.query, item.state);
    return;
  }
  // 没有链接时，点击整行直接查看消息详情
  handleReadNotification(item);
};

function navigateTo(
  link: string,
  query?: Record<string, any>,
  state?: Record<string, any>,
) {
  if (link.startsWith('http://') || link.startsWith('https://')) {
    // 外部链接，在新标签页打开
    openWindow(link);
  } else {
    // 内部路由链接，支持 query 参数和 state
    router.push({
      path: link,
      query: query || {},
      state,
    });
  }
}

/**
 * 查看所有消息
 */
function handleViewAll() {
  router.push(`/sys/message/receive`);
}

/**
 * 查看消息详情
 */
function handleReadNotification(notification: NotificationItem) {
  infoApi(notification.id, notification.messageId).then((res) => {
    // 未读消息，更新列表页消息状态
    refreshMessage();
    baseMessageInfoModalApi.setData(res);
    baseMessageInfoModalApi.open();
  });
}

watch(
  () => ({
    enable: preferences.app.watermark,
    content: preferences.app.watermarkContent,
    isDark: isDark.value,
  }),
  async ({ enable, content, isDark: isDarkValue }) => {
    if (enable) {
      const watermarkColor = isDarkValue
        ? 'rgba(255, 255, 255, 0.12)'
        : 'rgba(0, 0, 0, 0.12)';

      await updateWatermark({
        advancedStyle: {
          colorStops: [
            {
              color: watermarkColor,
              offset: 0,
            },
            {
              color: watermarkColor,
              offset: 1,
            },
          ],
          type: 'linear',
        },
        content:
          content ||
          `${userStore.userInfo?.username} - ${userStore.userInfo?.nickname}`,
      });
    } else {
      destroyWatermark();
    }
  },
  {
    immediate: true,
  },
);

onMounted(async () => {
  // 立即加载消息
  refreshMessage();

  if (timeStamp === null) {
    try {
      // 获取后台配置的 新消息检查间隔时长
      await getSysConfigByKeyApi('messageCheckInterval').then((res) => {
        const interval = Number(res.value) * 1000;
        timeStamp =
          Number.isFinite(interval) && interval > 0 ? interval : 1000 * 60 * 5;
      });
    } catch {
      timeStamp = 1000 * 60 * 5;
    } finally {
      if (!isUnmounted && messageCheckTimeout === null) {
        refreshData();
      }
    }
  }
});

onBeforeUnmount(() => {
  isUnmounted = true;
  stopMessageCheck();
});
</script>

<template>
  <BasicLayout
    :avatar
    :text="userStore.userInfo?.nickname"
    @clear-preferences-and-logout="handleLogout"
    @logout="handleLogout">
    <template #header-right-105>
      <TenantSwitcher />
    </template>
    <template #user-dropdown>
      <UserDropdown
        :avatar
        :description="userStore.userInfo?.dept?.name"
        :menus="menus"
        :text="userStore.userInfo?.nickname"
        @logout="handleLogout"
        @clear-preferences-and-logout="handleLogout" />
    </template>
    <template #notification>
      <Notification
        :dot="showDot"
        :notifications="notifications"
        @make-all="handleMakeAllAsRead"
        @read="handleReadNotification"
        @view-all="handleViewAll"
        @clear="handleNoticeClear"
        @remove="(item) => item.id && remove(item.id)"
        @on-click="handleClick" />
    </template>
    <template #extra>
      <AuthenticationLoginExpiredModal
        v-model:open="accessStore.loginExpired"
        :avatar>
        <LoginForm />
      </AuthenticationLoginExpiredModal>
    </template>
    <template #lock-screen>
      <LockScreen :avatar @to-login="handleLogout" />
    </template>
  </BasicLayout>
  <BaseMessageInfoModal />
</template>
