-- Custom SQL migration file, put your code below! --
-- 中文二元分组：把 "爱伽健康" 变成 "爱伽 伽健 健康"
-- Postgres 默认分词器不认识中文，整句会变成一个 token，所以先手工切分。
CREATE OR REPLACE FUNCTION "atlas_bigrams"(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT coalesce(
    string_agg(substr(cleaned, i, 2), ' ' ORDER BY i),
    ''
  )
  FROM (
    SELECT regexp_replace(input, '[^[:alnum:]]+', '', 'g') AS cleaned
  ) AS c,
  LATERAL generate_series(1, greatest(char_length(cleaned) - 1, 0)) AS i;
$$;
--> statement-breakpoint

-- 查询侧：把用户问题也切成二元组，用 | 连接成 tsquery
CREATE OR REPLACE FUNCTION "atlas_tsquery"(input text)
RETURNS tsquery
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT to_tsquery('simple', string_agg(DISTINCT gram, ' | '))
  FROM (
    SELECT substr(cleaned, i, 2) AS gram
    FROM (
      SELECT regexp_replace(input, '[^[:alnum:]]+', '', 'g') AS cleaned
    ) AS c,
    LATERAL generate_series(1, greatest(char_length(cleaned) - 1, 0)) AS i
  ) AS grams
  WHERE char_length(gram) = 2;
$$;
--> statement-breakpoint

ALTER TABLE "chunks"
  ADD COLUMN "content_tsv" tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', "atlas_bigrams"("content"))) STORED;
--> statement-breakpoint

CREATE INDEX "chunks_content_tsv_gin"
ON "chunks" USING gin ("content_tsv");