ALTER TABLE file_attachments ADD COLUMN client_upload_id uuid;

CREATE UNIQUE INDEX file_attachments_inspection_upload_id_idx
ON file_attachments (owner_id, uploaded_by, client_upload_id)
WHERE owner_type = 'INSPECTION_FINDING' AND client_upload_id IS NOT NULL;
