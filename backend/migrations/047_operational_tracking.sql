ALTER TABLE suket_documents ADD COLUMN perlu_dicek boolean NOT NULL DEFAULT false;
ALTER TABLE document_distributions ALTER COLUMN dispatch_date DROP NOT NULL;
ALTER TABLE document_distributions ALTER COLUMN dispatch_date DROP DEFAULT;
