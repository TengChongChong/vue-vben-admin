<script lang="ts" setup>
import type { MenuItemType } from 'antdv-next';

import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { SysUserVO } from '#/api';

import { h, watch } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer, VbenAvatar } from '@vben/common-ui';

import { Button, Divider, Dropdown, Modal, Space } from 'antdv-next';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  addSysUserApi,
  getSysUserApi,
  removeSysUserApi,
  resetUserPasswordApi,
  selectSysUserApi,
} from '#/api';
import { ButtonAdd, ButtonEdit, ButtonRemove } from '#/components/button';
import {
  LucideChevronDown,
  LucideRotateCcw,
  LucideShieldCheck,
  LucideUsers,
} from '#/components/icons';
import { buildTenantGridId } from '#/utils/tenant-grid-id';
import CmsUserAuthDrawer from '#/views/cms/auth/user-auth-drawer.vue';
import UserTenantsDrawer from '#/views/sys/tenant/user-tenants-drawer.vue';

import { initColumns } from './data';
import InputDrawer from './input.vue';

const props = defineProps<{
  deptId: string;
}>();

watch(
  () => props.deptId,
  () => {
    handleSearch();
  },
);

function handleSearch() {
  gridApi.query();
}

const formOptions: VbenFormProps = {
  collapsed: true,
  schema: [
    {
      fieldName: 'username',
      label: '用户名',
      component: 'Input',
    },
    {
      fieldName: 'phoneNumber',
      label: '手机号',
      component: 'Input',
    },
    {
      fieldName: 'nickname',
      label: '昵称',
      component: 'Input',
    },
  ],
};

const gridOptions: VxeGridProps<SysUserVO> = {
  id: buildTenantGridId('sys-user'),
  columns: initColumns(),
  proxyConfig: {
    ajax: {
      query: async ({ page }, formValues) => {
        return await selectSysUserApi(
          { ...formValues, deptId: props.deptId },
          page,
        );
      },
    },
  },
};

const [Grid, gridApi] = useVbenVxeGrid({
  tableTitle: '用户信息',
  formOptions,
  gridOptions,
});

const [BaseInputDrawer, baseInputDrawerApi] = useVbenDrawer({
  connectedComponent: InputDrawer,
});

const [UserTenantsDrawerComp, userTenantsDrawerApi] = useVbenDrawer({
  connectedComponent: UserTenantsDrawer,
});

const [CmsUserAuthDrawerComp, cmsUserAuthDrawerApi] = useVbenDrawer({
  connectedComponent: CmsUserAuthDrawer,
});

function handleOpenTenants(userId: string) {
  userTenantsDrawerApi.setData({ userId });
  userTenantsDrawerApi.open();
}

function handleOpenCmsAuth(userId: string) {
  cmsUserAuthDrawerApi.setData({ userId });
  cmsUserAuthDrawerApi.open();
}

async function handleCreate() {
  addSysUserApi(props.deptId).then((res) => {
    baseInputDrawerApi.setData(res);
    baseInputDrawerApi.open();
  });
}

function handleEdit(id: string) {
  getSysUserApi(id).then((res) => {
    baseInputDrawerApi.setData(res);
    baseInputDrawerApi.open();
  });
}

const { hasAccessByCodes } = useAccess();

function handleResetPassword(id: string) {
  resetUserPasswordApi(id).then((password) => {
    Modal.success({
      title: '重置成功',
      content: `密码已重置为 ${password}，请告知用户使用新密码登录`,
    });
  });
}

function confirmResetPassword(id: string) {
  Modal.confirm({
    cancelText: '否',
    okText: '是',
    title: '确定要重置为默认密码吗？',
    onOk: () => handleResetPassword(id),
  });
}

/**
 * 构建「更多」菜单项，按当前用户权限过滤
 */
function getMoreMenuItems(): MenuItemType[] {
  const items: MenuItemType[] = [];
  if (hasAccessByCodes(['cms:site:user:save', 'cms:column:user:save'])) {
    items.push({
      key: 'cms-auth',
      label: 'CMS 权限',
      icon: h(LucideShieldCheck),
    });
  }
  if (hasAccessByCodes(['sys:tenant:user:save'])) {
    items.push({ key: 'tenant', label: '租户', icon: h(LucideUsers) });
  }
  if (hasAccessByCodes(['sys:user:save'])) {
    items.push({
      key: 'reset-password',
      label: '重置密码',
      icon: h(LucideRotateCcw),
    });
  }
  return items;
}

function handleMoreMenuClick(key: string, row: SysUserVO) {
  switch (key) {
    case 'cms-auth': {
      handleOpenCmsAuth(row.id);
      break;
    }
    case 'tenant': {
      handleOpenTenants(row.id);
      break;
    }
    case 'reset-password': {
      confirmResetPassword(row.id);
      break;
    }
  }
}
</script>

<template>
  <Grid>
    <template #toolbar-tools>
      <Space>
        <ButtonAdd :auth-codes="['sys:user:save']" @click="handleCreate" />

        <ButtonRemove
          :api="removeSysUserApi"
          :auth-codes="['sys:user:remove']"
          :grid-api="gridApi"
          @success="handleSearch" />

        <Divider class="h-5" type="vertical" />
      </Space>
    </template>
    <template #avatar="{ row }">
      <VbenAvatar
        :alt="row.nickname ?? ''"
        :size="32"
        :src="row.avatarUrl ?? ''" />
    </template>
    <template #action="{ row }">
      <ButtonEdit
        :auth-codes="['sys:user:save']"
        size="small"
        type="link"
        @click="handleEdit(row.id)" />

      <ButtonRemove
        :api="removeSysUserApi"
        :auth-codes="['sys:user:remove']"
        :ids="[row.id]"
        size="small"
        type="link"
        @success="handleSearch" />

      <Dropdown
        v-if="getMoreMenuItems().length > 0"
        :menu="{ items: getMoreMenuItems() }"
        @menu-click="(info) => handleMoreMenuClick(info.key, row)">
        <Button size="small" type="link" @click.prevent>
          更多
          <LucideChevronDown />
        </Button>
      </Dropdown>
    </template>
  </Grid>
  <!--  编辑  -->
  <BaseInputDrawer @success="handleSearch" />
  <UserTenantsDrawerComp @success="handleSearch" />
  <CmsUserAuthDrawerComp @success="handleSearch" />
</template>
<style lang="scss" scoped></style>
