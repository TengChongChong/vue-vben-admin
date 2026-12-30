<script setup lang="ts">
import type {
  FileInfo,
  SysImportExcelTemplateVO,
  SysImportSummary,
} from '#/api';

import { onMounted, ref, unref } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';

import { Card, message, Result, Steps } from 'antdv-next';

import {
  checkLastDataApi,
  getImportExcelTemplateApi,
  getImportProgressApi,
} from '#/api';

import ImportConfig from './components/import-config.vue';
import ImportPreview from './components/import-preview.vue';
import ImportResult from './components/import-result.vue';
import ImportUpload from './components/import-upload.vue';

const { currentRoute } = useRouter();
// 模版标识
const { importCode } = unref(currentRoute).params;
const isHav = ref<boolean>(true);

// 导入模板
const sysImportExcelTemplate = ref<SysImportExcelTemplateVO>();

// 导入文件
const importFile = ref<FileInfo>();

// 结果汇总
const importSummary = ref<SysImportSummary>();

onMounted(async () => {
  // 模板
  sysImportExcelTemplate.value = await getImportExcelTemplateApi(importCode);
  if (!sysImportExcelTemplate.value) {
    isHav.value = false;
    return;
  }
  const templateId = sysImportExcelTemplate.value.id as string;
  // 存在未完成的任务时恢复现场：入库阶段可直接回到预览页继续查看进度
  const progress = await getImportProgressApi(templateId);
  if (progress?.status === 'running') {
    if (progress.stage === 'import') {
      current.value = 2;
      return;
    }
    // 解析阶段的文件对象已随页面刷新丢失，只能提示用户重新上传
    message.info('上次的数据解析未完成，请重新上传文件后重试');
    return;
  }
  // 检查是否有上次未保存的数据
  const isHas = await checkLastDataApi(templateId);
  if (isHas) {
    current.value = 2;
  }
});

// 当前步骤
const current = ref<number>(0);

/**
 * 上传数据
 *
 * @param fileInfo fileInfo
 */
function handleSetImportFile(fileInfo: FileInfo) {
  importFile.value = fileInfo;
  handleStepNext();
}

/**
 * 更新结果
 */
function updateResult(result) {
  importSummary.value = result;
}

/**
 * 继续导入
 */
function continueImport() {
  current.value = 0;
}

/**
 * 上一步
 */
function handleStepPrev() {
  current.value--;
}

/**
 * 下一步
 */
function handleStepNext() {
  current.value++;
}
</script>

<template>
  <Page auto-content-height>
    <Card
      :title="`导入数据 - ${sysImportExcelTemplate?.name ? sysImportExcelTemplate?.name : '错误'}`"
      variant="borderless">
      <Steps
        v-if="isHav"
        :current="current"
        :items="[
          { title: '上传数据', description: '上传Excel文件' },
          { title: '导入规则', description: '匹配模版字段' },
          { title: '查看数据', description: '预览解析数据' },
          { title: '导入数据', description: '保存' },
        ]" />

      <div class="step-container" v-if="isHav">
        <!-- 上传数据 -->
        <ImportUpload
          v-if="current === 0"
          :sys-import-excel-template="sysImportExcelTemplate"
          @next="handleSetImportFile" />
        <!-- 导入规则 -->
        <ImportConfig
          v-if="current === 1"
          :sys-import-excel-template="sysImportExcelTemplate"
          :import-file="importFile"
          @prev="handleStepPrev"
          @next="handleStepNext" />
        <!-- 查看数据 -->
        <ImportPreview
          v-if="current === 2"
          :sys-import-excel-template="sysImportExcelTemplate"
          :import-file="importFile"
          @update="updateResult"
          @next="handleStepNext"
          @prev="handleStepPrev"
          @continue="continueImport" />
        <!-- 导入数据 -->
        <ImportResult
          v-if="current === 3"
          :sys-import-excel-template="sysImportExcelTemplate"
          :import-summary="importSummary"
          @continue="continueImport" />
      </div>
      <Result
        v-else
        title="未找到导入模版"
        :sub-title="`我们未找到当前请求的模版信息（${importCode}），请刷新页面重试或联系管理员`"
        status="error" />
    </Card>
  </Page>
</template>

<style scoped></style>
