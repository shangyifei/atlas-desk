/**
 * Markdown 切块（M1 基线版）
 *
 * 目标（按优先级）：
 * 1. 确定性：相同输入永远产生相同输出
 * 2. 安全：不产生空 chunk，不会无限循环
 * 3. 可追溯：charStart / charEnd 精确对应 content，供引用高亮使用
 * 4. 够用：优先在空行（段落边界）处切开
 *
 * 已知取舍（留到评估阶段再改，不要现在优化）：
 * - 不保护代码块和表格，可能从中间切断
 * - 重叠区从固定偏移开始，可能以半句开头
 * - token 数是粗估（约 2 字符 / token），不能用于成本结算
 */

export interface MarkdownChunk {
  index: number;
  content: string;
  section: string | null;
  tokenCount: number;
  charStart: number;
  charEnd: number;
}

export interface ChunkMarkdownOptions {
  maxChars?: number;
  overlapChars?: number;
}

const MAX_CHUNK_CHARS = 1_200;
const CHUNK_OVERLAP_CHARS = 150;
const MIN_BOUNDARY_RATIO = 0.6;
const MIN_CHUNK_CHARS = 100;

const HEADING_PATTERN = /^#{1,6}\s+(.+?)\s*#*$/;
const WHITESPACE_PATTERN = /^\s$/u;

interface HeadingEntry {
  position: number;
  title: string;
}

/**
 * 统一换行符、删除行尾空白、保证以单个换行结尾。
 */
export function normalizeMarkdown(input: string): string {
  return `${input
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .trim()}\n`;
}

/**
 * 粗略估算 token 数，仅用于展示和排序参考。
 */
export function estimateTokens(content: string): number {
  return Math.max(1, Math.ceil(content.length / 2));
}

function isWhitespace(character: string): boolean {
  return WHITESPACE_PATTERN.test(character);
}

/**
 * 只扫描一次，记录每个标题的「码点位置」。
 *
 * 必须用 Array.from(line).length 而不是 line.length：
 * emoji 等字符在 UTF-16 里占 2 个长度单位、1 个码点。
 * 如果这里用 line.length，含 emoji 的文档标题位置会整体偏后，
 * 导致 section 归属到错误的章节。
 */
function collectHeadings(normalized: string): HeadingEntry[] {
  const headings: HeadingEntry[] = [];
  let offset = 0;

  for (const line of normalized.split("\n")) {
    const match = line.match(HEADING_PATTERN);

    if (match?.[1]) {
      headings.push({
        position: offset,
        title: match[1].trim(),
      });
    }

    offset += Array.from(line).length + 1;
  }

  return headings;
}

/**
 * 二分查找位置之前（含）最近的标题。
 * 使用 <= 而不是 <，让「chunk 正好从标题行开始」也能拿到该标题。
 */
function findSectionAt(
  headings: HeadingEntry[],
  position: number,
): string | null {
  let low = 0;
  let high = headings.length - 1;
  let found: string | null = null;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const entry = headings[mid];

    if (entry.position <= position) {
      found = entry.title;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return found;
}

export function chunkMarkdown(
  input: string,
  options: ChunkMarkdownOptions = {},
): MarkdownChunk[] {
  const maxChars = options.maxChars ?? MAX_CHUNK_CHARS;
  const overlapChars = options.overlapChars ?? CHUNK_OVERLAP_CHARS;

  if (!Number.isInteger(maxChars) || maxChars < MIN_CHUNK_CHARS) {
    throw new Error(
      `maxChars 必须是大于等于 ${MIN_CHUNK_CHARS} 的整数`,
    );
  }

  if (!Number.isInteger(overlapChars) || overlapChars < 0) {
    throw new Error("overlapChars 必须是大于等于 0 的整数");
  }

  if (overlapChars >= maxChars) {
    throw new Error("overlapChars 必须小于 maxChars");
  }

  const normalized = normalizeMarkdown(input);
  const characters = Array.from(normalized);

  if (characters.length === 0) {
    return [];
  }

  const headings = collectHeadings(normalized);
  const chunks: MarkdownChunk[] = [];
  const minimumBoundarySpan = Math.floor(
    maxChars * MIN_BOUNDARY_RATIO,
  );

  let start = 0;

  while (start < characters.length) {
    let end = Math.min(start + maxChars, characters.length);

    // 在窗口后 40% 范围内向前找空行，避免把段落切成两半。
    if (end < characters.length) {
      const minimumBoundary = start + minimumBoundarySpan;

      for (
        let boundary = end;
        boundary > minimumBoundary;
        boundary--
      ) {
        if (
          characters[boundary - 1] === "\n" &&
          characters[boundary] === "\n"
        ) {
          end = boundary;
          break;
        }
      }
    }

    // 在码点数组上裁剪空白，保证 charStart / charEnd 与 content 严格对应。
    let begin = start;

    while (begin < end && isWhitespace(characters[begin])) {
      begin++;
    }

    let finish = end;

    while (finish > begin && isWhitespace(characters[finish - 1])) {
      finish--;
    }

    if (finish > begin) {
      const content = characters.slice(begin, finish).join("");

      chunks.push({
        index: chunks.length,
        content,
        section: findSectionAt(headings, begin),
        tokenCount: estimateTokens(content),
        charStart: begin,
        charEnd: finish,
      });
    }

    if (end >= characters.length) {
      break;
    }

    // 保证 start 严格前进，杜绝死循环。
    start = Math.max(end - overlapChars, start + 1);
  }

  return chunks;
}