<script setup lang="ts">
import type { VxeGridProps, VxeTableGridColumns } from '#/adapter/vxe-table';
import type {
  FileInfo,
  SysImportExcelTemplateDetail,
  SysImportExcelTemplateVO,
  SysImportExcelTemporary,
  SysImportSummary,
} from '#/api';

import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { useImportProgress } from '@vben/hooks';

import {
  Button,
  Divider,
  message,
  Popconfirm,
  Space,
  Tooltip,
  TypographyText,
} from 'antdv-next';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  cleanMyImportApi,
  exportVerificationFailDataApi,
  getImportProgressApi,
  insertDataApi,
  removeSysImportExcelTemporaryApi,
  selectSummaryApi,
  selectSysImportExcelTemporaryApi,
} from '#/api';
import { ButtonRemove } from '#/components/button';
import {
  LucideArrowLeft,
  LucideCheck,
  LucideFileX,
  LucideHardDriveDownload,
} from '#/components/icons';
import { downloadFileById } from '#/util/download';

import ImportProgress from './import-progress.vue';

const props = defineProps<{
  importFile: FileInfo;
  sysImportExcelTemplate: SysImportExcelTemplateVO;
}>();

const emit = defineEmits(['prev', 'next', 'continue', 'update']);

const downloadBtnLoading = ref<boolean>(false);
const prevBtnLoading = ref<boolean>(false);
const nextBtnLoading = ref<boolean>(false);
// 是否正在展示入库进度
const showProgress = ref<boolean>(false);
// 验证结果汇总
const importSummary = ref<SysImportSummary>();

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
} = useImportProgress(
  () => getImportProgressApi(props.sysImportExcelTemplate?.id as string),
  {
    onFinish: (result) => {
      if (result.status === 'success') {
        const total = Number(result.total) || importSummary.value?.total || 0;
        const success = Number(result.done);
        emit('update', {
          total,
          success,
          fail: Number(result.fail ?? Math.max(total - success, 0)),
        });
        scheduleNextStep();
      }
    },
  },
);

onMounted(() => {
  initTable();
  loadSummary();
  resumeProgress();
});

/**
 * 页面刷新或重新进入时，若入库任务仍在处理中则继续展示进度
 */
async function resumeProgress() {
  const templateId = props.sysImportExcelTemplate?.id;
  if (!templateId) {
    return;
  }
  const result = await getImportProgressApi(templateId);
  if (result && result.stage === 'import' && result.status === 'running') {
    showProgress.value = true;
    startPolling();
  }
}

watch(
  () => props.sysImportExcelTemplate,
  () => {
    initTable();
  },
);

// 默认列
const DEFAULT_COLUMN: NonNullable<VxeTableGridColumns> = [
  {
    title: '验证结果',
    field: 'verificationResults',
    sortable: true,
    minWidth: 160,
    fixed: 'right',
    slots: { default: 'verificationResults' },
  },
  {
    title: '操作',
    field: 'action',
    width: 160,
    fixed: 'right',
    slots: { default: 'action' },
  },
];

/**
 * 初始化表格
 */
function initTable() {
  const columns: NonNullable<VxeTableGridColumns> = [
    { type: 'checkbox', width: 50, fixed: 'left' },
    { title: '序号', type: 'seq', width: 50, fixed: 'left' },
  ];
  const formSchemas = [
    {
      fieldName: `verificationStatus`,
      label: '验证结果',
      component: 'DictSelect',
      componentProps: {
        dictType: 'verificationStatus',
      },
    },
  ];
  if (
    props.sysImportExcelTemplate?.detailList &&
    props.sysImportExcelTemplate?.detailList.length
  ) {
    props.sysImportExcelTemplate?.detailList.forEach((item, index) => {
      columns.push({
        title: item.title,
        field: `field${index + 1}`,
        sortable: true,
        minWidth: getColumnWidth(item),
        cellRender: item.replaceTableDictType
          ? { name: 'DictTag', props: { dictType: item.replaceTableDictType } }
          : undefined,
      });

      if (index < 5) {
        formSchemas.push({
          fieldName: `field${index + 1}`,
          label: item.title ?? '',
          component: getFormComponent(item),
          componentProps: {
            dictType: item.replaceTableDictType ?? '',
          },
        });
      }
    });

    // 更新表格列
    gridApi.setGridOptions({
      columns: [...columns, ...DEFAULT_COLUMN],
    });
    // 更新查询条件
    // 注: vben 的 gridApi 没有 setFormOptions，formOptions 属于外层属性，需通过 setState 合并
    gridApi.setState({
      formOptions: {
        collapsed: true,
        schema: formSchemas,
      },
    });
  }
}

function handleSearch() {
  gridApi.query();
}

const gridOptions: VxeGridProps<SysImportExcelTemporary> = {
  id: 'sys-import-preview.vue',
  columns: [],
  pagerConfig: {
    // 每页大小
    pageSize: 10,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }, formValues) => {
        return await selectSysImportExcelTemporaryApi(
          { ...formValues, templateId: props.sysImportExcelTemplate?.id },
          page,
        );
      },
    },
  },
};

const [Grid, gridApi] = useVbenVxeGrid({
  tableTitle: '导入数据',
  formOptions: {},
  gridOptions,
});

/**
 * 获取查询条件组件类型
 *
 * @param templateDetail
 */
function getFormComponent(templateDetail: SysImportExcelTemplateDetail) {
  return templateDetail.replaceTableDictType ? 'DictSelect' : 'Input';
}

/**
 * 获取单元格宽度
 *
 * @param templateDetail
 */
function getColumnWidth(templateDetail: SysImportExcelTemplateDetail) {
  const max = 360;
  const min = 100;
  return templateDetail.fieldLength
    ? Math.max(Math.min(templateDetail.fieldLength * 4, max), min)
    : 160;
}

function removeCallback() {
  handleSearch();
  loadSummary();
}

function loadSummary() {
  selectSummaryApi(props.sysImportExcelTemplate?.id).then(
    (summary: SysImportSummary) => {
      importSummary.value = summary;
    },
  );
}

/**
 * 上一步
 */
async function handleStepPrev() {
  emit('prev');
}

/**
 * 重新选择文件
 */
async function handleRestart() {
  prevBtnLoading.value = true;
  try {
    await cleanMyImportApi(props.sysImportExcelTemplate?.id as string);
  } catch (error) {
    console.error(error);
  } finally {
    emit('continue');
    prevBtnLoading.value = false;
  }
}

/**
 * 下载验证失败数据
 */
async function handleExportVerificationFailData() {
  downloadBtnLoading.value = true;
  try {
    await exportVerificationFailDataApi(
      props.sysImportExcelTemplate?.id as string,
    ).then((id) => {
      downloadFileById(id);
    });
  } catch (error) {
    console.error(error);
  } finally {
    downloadBtnLoading.value = false;
  }
}

/**
 * 提交入库任务
 * 注: 入库由后端回调分批完成，这里只负责提交与轮询进度
 */
async function handleStepNext() {
  nextBtnLoading.value = true;
  try {
    const submitted = await insertDataApi(
      props.sysImportExcelTemplate?.id as string,
    );
    if (!submitted) {
      message.error('提交入库任务失败，请重试');
      return;
    }
    showProgress.value = true;
    startPolling();
  } catch (error) {
    console.error(error);
  } finally {
    nextBtnLoading.value = false;
  }
}

/**
 * 入库失败后返回预览页
 */
function backToPreview() {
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
    stage="import"
    @back="backToPreview"
    @retry="handleStepNext" />

  <div v-else>
    <div class="h-[692px]">
      <Grid>
        <template #table-title v-if="importSummary">
          <template v-if="importSummary.total === importSummary.success">
            <TypographyText strong type="success">
              共{{ importSummary.total }}条数据，全部验证通过
            </TypographyText>
          </template>
          <template v-else>
            <template v-if="importSummary.total === importSummary.fail">
              <TypographyText strong type="danger">
                共{{ importSummary.total }}条数据，全部验证失败
              </TypographyText>
            </template>
            <template v-else>
              <TypographyText strong type="warning">
                共{{ importSummary.total }}条数据，验证通过{{
                  importSummary.success
                }}条，验证失败{{ importSummary.fail }}条
              </TypographyText>
            </template>
          </template>
        </template>
        <template #toolbar-tools>
          <Space>
            <ButtonRemove
              :api="removeSysImportExcelTemporaryApi"
              :grid-api="gridApi"
              @success="removeCallback" />

            <Divider class="h-5" type="vertical" />
          </Space>
        </template>
        <template #verificationResults="{ row }">
          <template v-if="row.verificationStatus === '1'">
            <TypographyText type="success">验证通过</TypographyText>
          </template>
          <template v-else>
            <Tooltip color="red">
              <template #title>
                <template
                  v-for="(item, index) in (row.verificationResults ?? '').split(
                    ';',
                  )"
                  :key="index">
                  <div>{{ item }}</div>
                </template>
              </template>
              <div class="truncate">
                <TypographyText type="danger">
                  {{ row.verificationResults }}
                </TypographyText>
              </div>
            </Tooltip>
          </template>
        </template>
        <template #action="{ row }">
          <ButtonRemove
            :api="removeSysImportExcelTemporaryApi"
            :ids="[row.id]"
            size="small"
            type="link"
            @success="removeCallback" />
        </template>
      </Grid>
    </div>

    <div class="p-1 text-right">
      <Space>
        <Popconfirm
          title="确定要放弃当前导入数据吗？"
          ok-text="是"
          cancel-text="否"
          @confirm="handleRestart">
          <Button type="primary" :loading="prevBtnLoading">
            <template #icon>
              <LucideFileX />
            </template>
            重新选择文件
          </Button>
        </Popconfirm>
        <Button type="primary" @click="handleStepPrev" v-if="importFile">
          <template #icon>
            <LucideArrowLeft />
          </template>
          上一步
        </Button>
        <Button
          v-if="importSummary?.fail"
          @click="handleExportVerificationFailData"
          :loading="downloadBtnLoading">
          <template #icon>
            <LucideHardDriveDownload />
          </template>
          下载验证失败数据
        </Button>
        <Button
          type="primary"
          v-if="importSummary?.success"
          @click="handleStepNext"
          :loading="nextBtnLoading">
          <template #icon>
            <LucideCheck />
          </template>
          导入验证通过数据
        </Button>
      </Space>
    </div>
  </div>
</template>

<style lang="scss" scoped>
:deep(.vxe-grid) {
  .bg-background-deep {
    height: 1px;
  }
}
</style>
