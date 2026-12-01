import { describe, expect, it } from "vitest";

import {
  chunkMarkdown,
  estimateTokens,
  normalizeMarkdown,
} from "../lib/ingestion/markdown";

const longDoc = [
  "# 产品配额",
  "",
  "爱伽健康企业版默认包含每月 10,000 次智能问答。超出配额后，组织管理员可以在控制台申请扩容。".repeat(
    2,
  ),
  "",
  "# 数据安全",
  "",
  "所有客户资料必须在所属组织内部访问，客服不得导出与工单无关的健康数据。".repeat(
    2,
  ),
].join("\n");

describe("normalizeMarkdown", () => {
  it("统一换行符、清除行尾空格、保证结尾换行", () => {
    expect(
      normalizeMarkdown("# 标题\r\n\r\n第一段   \r\n第二段"),
    ).toBe("# 标题\n\n第一段\n第二段\n");
  });

  it("空输入只留下一个换行符", () => {
    expect(normalizeMarkdown("")).toBe("\n");
  });
});

describe("estimateTokens", () => {
  it("至少返回 1", () => {
    expect(estimateTokens("爱伽健康")).toBeGreaterThan(0);
    expect(estimateTokens("")).toBe(1);
  });
});

describe("chunkMarkdown", () => {
  it("相同输入产生完全一致的切块", () => {
    const first = chunkMarkdown(longDoc);
    const second = chunkMarkdown(longDoc);

    expect(first).toEqual(second);
  });

  it("每个 chunk 不超过 maxChars", () => {
    const chunks = chunkMarkdown("内容段落。\n\n".repeat(500), {
      maxChars: 300,
      overlapChars: 40,
    });

    expect(chunks.length).toBeGreaterThan(1);

    for (const chunk of chunks) {
      expect(Array.from(chunk.content).length).toBeLessThanOrEqual(
        300,
      );
    }
  });

  it("chunk 序号从 0 开始连续递增", () => {
    const chunks = chunkMarkdown(longDoc, {
      maxChars: 100,
      overlapChars: 20,
    });

    expect(chunks.map((chunk) => chunk.index)).toEqual(
      chunks.map((_, index) => index),
    );
  });

  it("第一个 chunk 能识别自身所在的章节标题", () => {
    const chunks = chunkMarkdown(longDoc, {
      maxChars: 100,
      overlapChars: 20,
    });

    expect(chunks[0]?.section).toBe("产品配额");
  });

  it("标题之间的正文不会被切块丢掉", () => {
    const chunks = chunkMarkdown(longDoc, {
      maxChars: 100,
      overlapChars: 20,
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(
      chunks.some((chunk) => chunk.content.includes("数据安全")),
    ).toBe(true);
  });

  it("charStart / charEnd 与 content 精确对应", () => {
    const chunks = chunkMarkdown(longDoc, {
      maxChars: 100,
      overlapChars: 20,
    });

    const characters = Array.from(normalizeMarkdown(longDoc));

    for (const chunk of chunks) {
      expect(
        characters
          .slice(chunk.charStart, chunk.charEnd)
          .join(""),
      ).toBe(chunk.content);

      expect(chunk.charEnd).toBeGreaterThan(chunk.charStart);
    }
  });

  it("相邻 chunk 之间存在重叠", () => {
    const chunks = chunkMarkdown(longDoc, {
      maxChars: 100,
      overlapChars: 20,
    });

    const firstEnd = chunks.at(0)?.charEnd ?? 0;
    const secondStart =
      chunks.at(1)?.charStart ?? Number.MAX_SAFE_INTEGER;

    expect(secondStart).toBeLessThan(firstEnd);
  });

  it("每个段落至少被一个 chunk 覆盖", () => {
    const markdown = Array.from(
      { length: 30 },
      (_, index) => `第${index}段标记${index}。`,
    ).join("\n\n");

    const chunks = chunkMarkdown(markdown, {
      maxChars: 150,
      overlapChars: 20,
    });

    for (let index = 0; index < 30; index++) {
      expect(
        chunks.some((chunk) =>
          chunk.content.includes(`标记${index}。`),
        ),
      ).toBe(true);
    }
  });

  it("单段超长文本也能在有限块内结束", () => {
    const chunks = chunkMarkdown("甲".repeat(5000), {
      maxChars: 300,
      overlapChars: 50,
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.length).toBeLessThan(50);
  });

  it("空字符串与纯空白返回空数组", () => {
    expect(chunkMarkdown("")).toEqual([]);
    expect(chunkMarkdown("   \n\n\t ")).toEqual([]);
  });

  it("参数非法时直接报错", () => {
    expect(() =>
      chunkMarkdown("内容", { maxChars: 50 }),
    ).toThrow();

    expect(() =>
      chunkMarkdown("内容", {
        maxChars: 200,
        overlapChars: 200,
      }),
    ).toThrow();
  });

  it("emoji 不会让章节标题定位偏移", () => {
    const markdown =
      "# 第一段\n\n" +
      "😀".repeat(60) +
      " 表情内容。\n\n# 第二段\n\n" +
      "正文内容。".repeat(40);

    const chunks = chunkMarkdown(markdown, {
      maxChars: 140,
      overlapChars: 20,
    });

    // 第二个 chunk 已经完全落在「第二段」标题之后。
    // 如果标题位置按 UTF-16 长度计算，这里会被错误判成「第一段」。
    expect(chunks[1]?.section).toBe("第二段");
  });
});