-- 040_inspection_doc_categories.sql
-- Mendukung kategori dokumentasi dinamis yang dibuat langsung oleh Inspector di tab DOKUMENTASI
-- serta menyimpan relasi eksplisit setiap foto terhadap PO, unit alat, aktivitas inspeksi,
-- kategori dokumentasi, dan urutan tampilan.

CREATE TABLE IF NOT EXISTS inspection_doc_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id uuid NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  object_id uuid NOT NULL REFERENCES test_objects(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES inspection_activities(id) ON DELETE SET NULL,
  title text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS inspection_doc_categories_order_idx
  ON inspection_doc_categories(inspection_id, display_order, created_at)
  WHERE deleted_at IS NULL;

ALTER TABLE file_attachments
  ADD COLUMN IF NOT EXISTS doc_category_id uuid REFERENCES inspection_doc_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS object_id uuid REFERENCES test_objects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS activity_id uuid REFERENCES inspection_activities(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS file_attachments_doc_cat_order_idx
  ON file_attachments(doc_category_id, display_order, created_at)
  WHERE deleted_at IS NULL;
