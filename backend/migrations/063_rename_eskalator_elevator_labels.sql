-- 063: Penyesuaian penamaan bidang menjadi "Eskalator dan Elevator"
-- Kode internal (LE, ELEVATOR_ESKALATOR, GRP_ELEVATOR_ESKALATOR) tetap dipertahankan agar FK & API aman.

UPDATE object_categories
SET name = 'Eskalator dan Elevator'
WHERE code = 'LE' AND name <> 'Eskalator dan Elevator';

UPDATE inspection_domains
SET name = 'Eskalator dan Elevator'
WHERE code = 'ELEVATOR_ESKALATOR' AND name <> 'Eskalator dan Elevator';

UPDATE equipment_groups
SET name = 'Eskalator dan Elevator'
WHERE code = 'GRP_ELEVATOR_ESKALATOR' AND name <> 'Eskalator dan Elevator';

UPDATE lhpp_templates
SET name = 'LHPP Eskalator dan Elevator'
WHERE domain_code = 'ELEVATOR_ESKALATOR'
  AND name ILIKE '%Elevator & Eskalator%';
