<script lang="ts" setup>
import type { TreeDataNode as TreeDataItem } from 'antdv-next';

import type { SysQuickNavigationVO, SysRoleVO } from '#/api';

import { computed, ref, unref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer, z } from '@vben/common-ui';
import { convertCheckedKeys, listToTree } from '@vben/utils';

import { CheckboxGroup, message, Space } from 'antdv-next';
import { isArray } from 'lodash-es';

import { useVbenForm } from '#/adapter/form';
import {
  addSysRoleApi,
  saveSysRoleApi,
  selectAllSysDeptApi,
  selectAllSysMenuApi,
  selectSysQuickNavigationApi,
} from '#/api';
import { ButtonClose, ButtonSave } from '#/components/button';
import { BasicTree } from '#/components/tree';
import { RoleEnum } from '#/enums/roleEnum';

const emit = defineEmits(['success']);

const saveBtnLoading = ref(false);

const { hasAccessByCodes, hasAccessByRoles } = useAccess();

const menuTreeData = ref<TreeDataItem[]>([]);
const deptTreeData = ref<TreeDataItem[]>([]);
const quickNavigationList = ref<SysQuickNavigationVO[]>([]);

const quickNavigationOptions = computed(() =>
  quickNavigationList.value.map((item) => ({
    label: item.name,
    value: item.id,
  })),
);

const quickNavigationEmptyTip = computed(() =>
  hasAccessByCodes(['sys:quick:navigation:select'])
    ? '暂无快捷导航，请先在「快捷导航」中维护'
    : '当前账号无快捷导航查询权限，无法配置',
);

async function loadData() {
  try {
    // 无快捷导航查询权限时不发请求，避免打开抽屉就弹 403
    const navigationRequest = hasAccessByCodes(['sys:quick:navigation:select'])
      ? selectSysQuickNavigationApi()
      : Promise.resolve([] as SysQuickNavigationVO[]);
    const [menuList, deptList, navigationList] = await Promise.all([
      selectAllSysMenuApi(),
      selectAllSysDeptApi(),
      navigationRequest,
    ]);
    menuTreeData.value = listToTree(menuList);
    deptTreeData.value = listToTree(deptList);
    quickNavigationList.value = navigationList;
  } catch {
    message.error('加载菜单、部门或快捷导航数据失败，请稍后重试');
  }
}

const [BaseForm, baseFormApi] = useVbenForm({
  showDefaultActions: false,
  schema: [
    { fieldName: 'id', component: 'Input', formItemClass: 'hidden' },
    { fieldName: 'version', component: 'Input', formItemClass: 'hidden' },
    {
      fieldName: 'name',
      label: '名称',
      component: 'Input',
      rules: z
        .string()
        .min(1, { message: '请输入名称' })
        .max(32, { message: '名称最多输入32个字符' }),
    },
    {
      fieldName: 'code',
      label: '标识',
      component: 'Input',
      rules: z
        .string()
        .min(1, { message: '请输入标识' })
        .max(64, { message: '标识最多输入32个字符' }),
      description:
        '建议使用字母与:组合，一般用于业务逻辑判断，例如：sys:admin、project:manager',
    },
    {
      fieldName: 'orderNo',
      label: '排序值',
      component: 'InputNumber',
      rules: z
        .number()
        .min(0, { message: '排序值不能小于0' })
        .max(999, { message: '排序值不能大于999' }),
      description: '按升序排列，数字越小越靠前',
    },
    {
      label: '菜单',
      fieldName: 'menuIds',
      component: 'Input',
    },
    {
      label: '快捷导航',
      fieldName: 'navigationIds',
      component: 'Input',
      description: '请选择当前角色可以查看的首页快捷导航',
    },
    {
      label: '数据权限',
      fieldName: 'dataPermission',
      component: 'DictRadio',
      componentProps: {
        dictType: 'dataPermission',
      },
      rules: 'required',
    },
    {
      label: '自定义数据权限',
      fieldName: 'dataPermissionDeptIds',
      component: 'Input',
      dependencies: {
        triggerFields: ['dataPermission'],
        show(values) {
          return values.dataPermission === 'custom';
        },
      },
      description: '请选择当前角色可以访问的部门数据',
    },
    {
      fieldName: 'sys',
      label: '是否系统',
      rules: 'selectRequired',
      component: 'DictRadio',
      componentProps: {
        dictType: 'whether',
      },
      formItemClass: hasAccessByRoles([RoleEnum.SYS_ADMIN]) ? '' : 'hidden',
    },
    {
      fieldName: 'status',
      label: '状态',
      component: 'DictRadio',
      componentProps: {
        dictType: 'commonStatus',
      },
      rules: 'selectRequired',
    },
    {
      fieldName: 'remarks',
      label: '备注',
      component: 'Textarea',
      componentProps: {
        autoSize: {
          minRows: 2,
          maxRows: 7,
        },
      },
      rules: z
        .string()
        .max(900, { message: '备注最多输入900个字符' })
        .optional(),
    },
  ],
});

async function handleSubmit(callback: (res: SysRoleVO) => any) {
  try {
    saveBtnLoading.value = true;
    const { valid } = await baseFormApi.validate();
    if (!valid) {
      return;
    }
    drawerApi.lock();
    const values: SysRoleVO = { ...(await baseFormApi.getValues()) };
    if (!isArray(values.menuIds)) {
      const { checked, halfChecked } = values.menuIds;
      values.menuIds = [...checked, ...halfChecked];
    }
    if (
      values.dataPermissionDeptIds &&
      !isArray(values.dataPermissionDeptIds)
    ) {
      const { checked, halfChecked } = values.dataPermissionDeptIds;
      values.dataPermissionDeptIds = [...checked, ...halfChecked];
    }
    values.navigationIds = values.navigationIds ?? [];
    const res = await saveSysRoleApi(values);
    message.success('保存成功');
    emit('success');
    await callback(res);
    drawerApi.unlock();
  } catch {
    drawerApi.unlock();
    message.error('保存失败，请稍后重试');
  } finally {
    saveBtnLoading.value = false;
  }
}

async function handleSave() {
  await handleSubmit(() => {
    drawerApi.close();
  });
}

async function handleSaveAndAdd() {
  await handleSubmit(() => {
    baseFormApi.reset();
    addSysRoleApi().then((res) => {
      baseFormApi.setValues(res);
    });
  });
}

const [Drawer, drawerApi] = useVbenDrawer({
  onOpenChange: async (isOpen: boolean) => {
    if (isOpen) {
      await loadData();
      // 打开时根据id获取详情
      const data = drawerApi.getData() as Record<string, any>;
      await baseFormApi.reset();
      await baseFormApi.setValues({
        ...data,
        menuIds: convertCheckedKeys(unref(menuTreeData), data.menuIds),
        navigationIds: data.navigationIds ?? [],
        dataPermissionDeptIds: convertCheckedKeys(
          unref(deptTreeData),
          data.dataPermissionDeptIds,
        ),
      });
    } else {
      menuTreeData.value = [];
      deptTreeData.value = [];
      quickNavigationList.value = [];
    }
  },
});
</script>
<template>
  <Drawer class="w-[600px]" title="角色信息">
    <BaseForm>
      <template #menuIds="slotProps">
        <BasicTree
          :show-search="true"
          :show-toolbar="true"
          :tree-data="menuTreeData"
          checkable
          size="small"
          title="请勾选菜单"
          v-bind="slotProps.componentProps" />
      </template>

      <template #navigationIds="slotProps">
        <CheckboxGroup
          v-if="quickNavigationOptions.length > 0"
          v-bind="slotProps.componentProps"
          :options="quickNavigationOptions"
          class="grid max-h-40 grid-cols-2 gap-y-1 overflow-y-auto" />
        <span v-else class="text-foreground/60">
          {{ quickNavigationEmptyTip }}
        </span>
      </template>

      <template #dataPermissionDeptIds="slotProps">
        <BasicTree
          :default-expand-level="1"
          :show-search="true"
          :show-toolbar="true"
          :tree-data="deptTreeData"
          checkable
          size="small"
          title="请勾选部门"
          v-bind="slotProps.componentProps" />
      </template>
    </BaseForm>

    <template #footer>
      <Space>
        <ButtonClose @click="drawerApi.close()" />
        <ButtonSave :loading="saveBtnLoading" @click="handleSave" />
        <ButtonSave
          :loading="saveBtnLoading"
          text="保存并新增"
          @click="handleSaveAndAdd" />
      </Space>
    </template>
  </Drawer>
</template>
