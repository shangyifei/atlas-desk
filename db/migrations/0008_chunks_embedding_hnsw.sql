-- Custom SQL migration file, put your code below! --
CREATE INDEX IF NOT EXISTS "chunks_embedding_hnsw_idx"
ON "chunks"
USING hnsw ("embedding" halfvec_cosine_ops)
WITH (m = 16, ef_construction = 64);