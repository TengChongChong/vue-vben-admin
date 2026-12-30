const ENGLISH_LETTER_ARRAY = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z',
];

/**
 * 获取单元格索引
 *
 * @param index index
 */
export function getCellIndex(index: number): string {
  if (index < 26) {
    return ENGLISH_LETTER_ARRAY[index] ?? '';
  }
  return `${getCellIndex(Math.floor(index / 26) - 1)}${getCellIndex(index % 26)}`;
}

/**
 * 映射方式
 * column: 映射到 Excel 列
 * fixed: 使用固定值
 * ignore: 忽略该字段
 */
export type MappingMode = 'column' | 'fixed' | 'ignore';

/**
 * 字段映射配置
 */
export interface FieldMapping {
  /** Excel 列下标，0 是合法值（A 列） */
  columnIndex: null | number;
  /** 是否唯一 */
  dataOnly?: boolean;
  /** 是否必填 */
  dataRequired?: boolean;
  /** 固定值 */
  fixedValue: null | string;
  /** 字段类型 */
  fieldLength?: number;
  /** 数据库字段名 */
  fieldName: string;
  /** 字段类型 */
  fieldType?: string;
  /** 映射方式 */
  mode: MappingMode;
  /** 字段标题 */
  title: string;
}

/**
 * 规整文本用于匹配
 *
 * @param value 文本
 */
function normalize(value: null | number | string | undefined): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replaceAll(/\s+/g, '');
}

/**
 * 智能匹配模板字段与 Excel 列
 * 1、完全一致优先
 * 2、其次唯一候选的包含匹配（按标题长度差最小者优先）
 * 3、一列只分配给一个字段，避免「姓名」抢占「姓名拼音」
 *
 * @param fields 模板字段
 * @param headerRow 表头行
 * @returns fieldName -> 列下标
 */
export function matchColumns(
  fields: Array<{ fieldName: string; title?: string }>,
  headerRow: Array<null | string>,
): Map<string, number> {
  const result = new Map<string, number>();
  const usedColumns = new Set<number>();
  const headerCells = headerRow.map((item) => normalize(item));

  // 1、完全一致
  for (const field of fields) {
    const title = normalize(field.title);
    if (!title) {
      continue;
    }
    const index = headerCells.findIndex(
      (cell, cellIndex) => cell === title && !usedColumns.has(cellIndex),
    );
    if (index !== -1) {
      result.set(field.fieldName, index);
      usedColumns.add(index);
    }
  }

  // 2、包含匹配，取最接近的列
  for (const field of fields) {
    if (result.has(field.fieldName)) {
      continue;
    }
    const title = normalize(field.title);
    if (title.length < 2) {
      continue;
    }
    let bestIndex = -1;
    let bestScore = Number.MAX_SAFE_INTEGER;
    headerCells.forEach((cell, cellIndex) => {
      if (!cell || usedColumns.has(cellIndex)) {
        return;
      }
      if (!cell.includes(title) && !title.includes(cell)) {
        return;
      }
      const score = Math.abs(cell.length - title.length);
      if (score < bestScore) {
        bestScore = score;
        bestIndex = cellIndex;
      }
    });
    if (bestIndex !== -1) {
      result.set(field.fieldName, bestIndex);
      usedColumns.add(bestIndex);
    }
  }

  return result;
}

/**
 * 统计列占用情况
 *
 * @param mappings 字段映射
 * @returns 列下标 -> 占用该列的字段标题
 */
export function computeColumnUsage(
  mappings: FieldMapping[],
): Record<number, string[]> {
  const usage: Record<number, string[]> = {};
  for (const mapping of mappings) {
    if (mapping.mode !== 'column' || mapping.columnIndex === null) {
      continue;
    }
    const list = usage[mapping.columnIndex] ?? [];
    list.push(mapping.title);
    usage[mapping.columnIndex] = list;
  }
  return usage;
}

/**
 * 判断是否存在未映射且未填固定值的必填字段
 *
 * @param mappings 字段映射
 */
export function getMissingRequired(mappings: FieldMapping[]): FieldMapping[] {
  return mappings.filter((mapping) => {
    if (!mapping.dataRequired) {
      return false;
    }
    if (mapping.mode === 'column') {
      return mapping.columnIndex === null;
    }
    if (mapping.mode === 'fixed') {
      return !mapping.fixedValue;
    }
    return true;
  });
}
