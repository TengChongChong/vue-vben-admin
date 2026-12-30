<script lang="ts" setup>
import type {
  HostInfo,
  JavaInfo,
  JavaRuntimeInfo,
  JavaSpecInfo,
  JvmInfo,
  JvmSpecInfo,
  OsInfo,
  RuntimeInfo,
  UserInfo,
} from '#/api';

import { onMounted, onUnmounted, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { formatSize } from '@vben/utils';

import { Card, Descriptions, DescriptionsItem } from 'antdv-next';

import {
  getHostInfoApi,
  getJavaInfoApi,
  getJavaRuntimeInfoApi,
  getJavaSpecInfoApi,
  getJvmInfoApi,
  getJvmSpecInfoApi,
  getOsInfoApi,
  getRuntimeInfoApi,
  getSysStatusUserInfoApi,
} from '#/api';

const jvmSpecInfo = ref<JvmSpecInfo>();
const jvmInfo = ref<JvmInfo>();
const javaSpecInfo = ref<JavaSpecInfo>();
const javaInfo = ref<JavaInfo>();
const javaRuntimeInfo = ref<JavaRuntimeInfo>();
const osInfo = ref<OsInfo>();
const userInfo = ref<UserInfo>();
const hostInfo = ref<HostInfo>();
const runtimeInfo = ref<RuntimeInfo>();

onMounted(() => {
  void loadData();
  runtimeTimer = setInterval(() => {
    void refreshRuntimeInfo();
  }, 1000 * 10);
});

onUnmounted(() => {
  if (runtimeTimer) {
    clearInterval(runtimeTimer);
    runtimeTimer = null;
  }
});

let runtimeTimer: null | ReturnType<typeof setInterval> = null;

async function refreshRuntimeInfo() {
  runtimeInfo.value = await getRuntimeInfoApi();
}

async function loadData() {
  jvmSpecInfo.value = await getJvmSpecInfoApi();
  jvmInfo.value = await getJvmInfoApi();
  javaSpecInfo.value = await getJavaSpecInfoApi();
  javaInfo.value = await getJavaInfoApi();
  javaRuntimeInfo.value = await getJavaRuntimeInfoApi();
  osInfo.value = await getOsInfoApi();
  userInfo.value = await getSysStatusUserInfoApi();
  hostInfo.value = await getHostInfoApi();
  await refreshRuntimeInfo();
}
</script>

<template>
  <Page>
    <Card variant="borderless" class="mb-4!" title="内存">
      <Descriptions :column="4" :label-style="{ width: `160px` }" bordered>
        <DescriptionsItem label="Max Memory">
          {{ formatSize(runtimeInfo?.maxMemory, 1) }}
        </DescriptionsItem>
        <DescriptionsItem label="Total Memory">
          {{ formatSize(runtimeInfo?.totalMemory) }}
        </DescriptionsItem>
        <DescriptionsItem label="Free Memory">
          {{ formatSize(runtimeInfo?.freeMemory) }}
        </DescriptionsItem>
        <DescriptionsItem label="Usable Memory">
          <span>
            {{ formatSize(runtimeInfo?.usableMemory) }}
          </span>
        </DescriptionsItem>
      </Descriptions>
    </Card>

    <Card variant="borderless" class="mb-4!" title="JAVA">
      <Descriptions :column="2" :label-style="{ width: `290px` }" bordered>
        <DescriptionsItem label="Java Virtual Machine Specification">
          {{ jvmSpecInfo?.name }} {{ jvmSpecInfo?.version }}
          {{ jvmSpecInfo?.vendor }}
        </DescriptionsItem>

        <DescriptionsItem label="Java Virtual Machine Implementation">
          {{ jvmInfo?.name }} {{ jvmInfo?.version }} {{ jvmInfo?.vendor }}
          {{ jvmInfo?.info }}
        </DescriptionsItem>

        <DescriptionsItem label="Java Specification">
          {{ javaSpecInfo?.name }} {{ javaSpecInfo?.version }}
          {{ javaSpecInfo?.vendor }}
        </DescriptionsItem>

        <DescriptionsItem label="Java Implementation">
          <a
            :href="javaInfo?.vendorURL"
            rel="noopener noreferrer"
            target="_blank">
            {{ javaInfo?.vendor }} {{ javaInfo?.version }}
          </a>
        </DescriptionsItem>

        <DescriptionsItem :span="2" label="Java Runtime">
          Java Runtime Name: {{ javaRuntimeInfo?.name }} <br />
          Java Runtime Version: {{ javaRuntimeInfo?.version }} <br />
          Java Home Dir: {{ javaRuntimeInfo?.homeDir }} <br />
          Java Endorsed Dirs: {{ javaRuntimeInfo?.endorsedDirs }} <br />
          Java Class Version: {{ javaRuntimeInfo?.classVersion }} <br />
        </DescriptionsItem>
      </Descriptions>
    </Card>
    <Card variant="borderless" title="系统信息">
      <Descriptions :column="2" :label-style="{ width: `160px` }" bordered>
        <DescriptionsItem label="OS">
          {{ osInfo?.name }} {{ osInfo?.arch }} {{ osInfo?.version }}
        </DescriptionsItem>
        <DescriptionsItem label="User Name">
          {{ userInfo?.name }}
        </DescriptionsItem>
        <DescriptionsItem label="User Current Dir">
          {{ userInfo?.currentDir }}
        </DescriptionsItem>
        <DescriptionsItem label="Host Address">
          {{ hostInfo?.address }}
        </DescriptionsItem>
      </Descriptions>
    </Card>
  </Page>
</template>
