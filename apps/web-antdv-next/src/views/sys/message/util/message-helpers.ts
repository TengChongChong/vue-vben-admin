import { sanitizeHtml } from '@vben/utils';

/**
 * 消毒消息 HTML 内容，移除脚本与危险属性
 */
export function sanitizeMessageHtml(html?: string) {
  return sanitizeHtml(html);
}
