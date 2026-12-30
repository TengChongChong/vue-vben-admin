// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { sanitizeHtml } from '../sanitize';

function parse(html: string) {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('sanitizeHtml', () => {
  it('空值返回空字符串', () => {
    expect(sanitizeHtml()).toBe('');
    expect(sanitizeHtml('')).toBe('');
  });

  it('移除 script 与可执行属性', () => {
    const result = sanitizeHtml(
      '<p>hello</p><script>alert(1)</script><img src="x" onerror="alert(1)">',
    );
    expect(result).toContain('<p>hello</p>');
    expect(result).not.toContain('script');
    expect(result).not.toContain('alert(1)');
    expect(result).not.toContain('onerror');
  });

  it('拦截 javascript 与混淆协议、data:text/html 链接', () => {
    const result = sanitizeHtml(
      '<a href="javascript:alert(1)">a</a><a href="java&#9;script:alert(1)">b</a><a href="data:text/html,<script>alert(1)</script>">c</a>',
    );
    const doc = parse(result);
    for (const link of doc.querySelectorAll('a')) {
      const href = link.getAttribute('href') ?? '';
      expect(href).not.toMatch(/^\s*(javascript|data):/i);
    }
  });

  it('移除危险标签与 SVG/MathML', () => {
    const result = sanitizeHtml(
      '<iframe src="https://evil.com"></iframe><form action="https://evil.com"><input></form><style>body{display:none}</style><svg onload="alert(1)"></svg>',
    );
    expect(result).not.toMatch(/<(iframe|form|input|style|svg)/i);
    expect(result).not.toContain('onload');
  });

  it('保留安全富文本并补充外链 rel', () => {
    const result = sanitizeHtml(
      '<p style="text-align: center"><strong>Hi</strong><a href="https://example.com" target="_blank">link</a><img src="https://example.com/a.png" alt="a"></p>',
    );
    const doc = parse(result);
    const paragraph = doc.querySelector('p');
    expect(paragraph?.getAttribute('style')).toContain('text-align');
    expect(doc.querySelector('strong')?.textContent).toBe('Hi');
    expect(doc.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.com/a.png',
    );
    const link = doc.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
