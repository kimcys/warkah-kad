-- Preserve the original ms/en language column and all existing card relationships.
-- Native interface languages are stored independently for backwards compatibility.
ALTER TABLE cards ADD COLUMN locale TEXT CHECK (locale IS NULL OR locale IN ('ms','en','zh','ta'));
