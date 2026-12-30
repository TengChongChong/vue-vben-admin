/**
 * 导入阶段
 * analysis: 解析文件并写入临时表
 * import: 将验证通过的数据写入正式表
 */
export type ImportStage = 'analysis' | 'import';

/**
 * 导入任务状态
 */
export type ImportTaskStatus = 'failed' | 'running' | 'success';

/**
 * 导入任务进度
 */
export interface SysImportProgress {
  // 已处理行数
  done: number;
  // 结束时间
  endTime?: number;
  // 验证失败行数
  fail: number;
  // 提示信息，失败时为失败原因
  message?: string;
  // 阶段
  stage: ImportStage;
  // 开始时间
  startTime: number;
  // 状态
  status: ImportTaskStatus;
  // 总行数，解析阶段读取完成前为 0
  total: number;
}
