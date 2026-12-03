-- Run after migrations. The application role can insert and read audit rows but never change or delete them.
REVOKE UPDATE, DELETE, TRUNCATE ON "AuditLog" FROM aiacademy_app;
GRANT INSERT, SELECT ON "AuditLog" TO aiacademy_app;
GRANT USAGE, SELECT ON SEQUENCE "AuditLog_id_seq" TO aiacademy_app;

-- Full-text search index for CMS revisions
CREATE INDEX IF NOT EXISTS cms_revision_fts ON "CmsRevision" USING GIN (to_tsvector('simple', data::text));
