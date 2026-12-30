import DOMPurify from 'dompurify';

/**
 * HTML 清洗配置
 * - 仅启用 HTML 配置，排除 SVG / MathML 绕过面
 * - 禁止可执行脚本、样式表、表单与嵌入类标签
 * - 保留 style 属性以兼容富文本的颜色、对齐等内联样式
 */
const SANITIZE_CONFIG = {
  ADD_ATTR: ['target'],
  FORBID_ATTR: ['action', 'formaction', 'srcdoc', 'xlink:href'],
  FORBID_TAGS: [
    'base',
    'button',
    'embed',
    'form',
    'iframe',
    'input',
    'link',
    'meta',
    'object',
    'select',
    'style',
    'template',
    'textarea',
  ],
  USE_PROFILES: { html: true },
};

let hookRegistered = false;

function registerHooks() {
  if (hookRegistered) {
    return;
  }
  hookRegistered = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    // 新窗口打开的外链统一补充 rel，防止反向标签劫持
    if (node.tagName === 'A' && node.getAttribute('target') === '_blank') {
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

/**
 * 清洗 HTML 内容，移除脚本、事件属性与危险协议链接
 *
 * @param html 待清洗的 HTML
 * @returns 清洗后的安全 HTML
 */
export function sanitizeHtml(html?: string): string {
  if (!html) {
    return '';
  }
  // 非浏览器环境（如 SSR）不做透传，直接丢弃
  if (typeof window === 'undefined' || !DOMPurify.isSupported) {
    return '';
  }
  registerHooks();
  return DOMPurify.sanitize(html, SANITIZE_CONFIG);
}
