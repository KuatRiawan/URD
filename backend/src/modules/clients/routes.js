import { Router } from 'express';
import Joi from 'joi';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import { AppError, parsePagination } from '../../utils/http.js';

const router = Router();
router.use(authenticate);

router.get('/regions/provinces', async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id,
              CASE id WHEN '31' THEN 'DKI Jakarta'
                      WHEN '32' THEN 'Jawa Barat'
                      WHEN '36' THEN 'Banten'
                      ELSE name END AS name
       FROM indonesia_provinces
       ORDER BY name`
    );
    return res.json({ items: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/regions/provinces/:provinceId/cities', async (req, res, next) => {
  try {
    const { rows: provinceRows } = await query(
      'SELECT id FROM indonesia_provinces WHERE id = $1',
      [req.params.provinceId]
    );
    if (!provinceRows[0]) {
      throw new AppError(404, 'PROVINCE_NOT_FOUND', 'Provinsi tidak ditemukan.');
    }
    const { rows } = await query(
      `SELECT id, province_id, name
       FROM indonesia_regencies
       WHERE province_id = $1
       ORDER BY name`,
      [req.params.provinceId]
    );
    return res.json({ items: rows });
  } catch (err) {
    return next(err);
  }
});

const clientSchema = Joi.object({
  name: Joi.string().min(2).max(160).required(),
  npwp: Joi.string().max(40).allow('', null),
  address: Joi.string().max(400).allow('', null),
  industry: Joi.string().max(120).allow('', null),
  email: Joi.string().email().allow('', null),
  phone: Joi.string().max(40).allow('', null),
  internalNotes: Joi.string().max(2000).allow('', null),
  isActive: Joi.boolean()
});

const locationSchema = Joi.object({
  name: Joi.string().min(2).max(120).required(),
  address: Joi.string().min(3).max(400).required(),
  city: Joi.string().max(100).allow('', null),
  provinceId: Joi.string().min(1).max(8).required(),
  regencyId: Joi.string().min(1).max(8).required()
}).custom((value, helpers) => {
  if (Boolean(value.provinceId) !== Boolean(value.regencyId)) {
    return helpers.error('any.invalid');
  }
  return value;
}, 'province/regency pair');

const contactSchema = Joi.object({
  name: Joi.string().min(2).max(120).required(),
  position: Joi.string().max(100).allow('', null),
  department: Joi.string().max(100).allow('', null),
  phone: Joi.string().max(40).allow('', null),
  email: Joi.string().email().allow('', null),
  locationId: Joi.string().uuid().allow('', null),
  isPrimary: Joi.boolean(),
  isReminderRecipient: Joi.boolean(),
  notes: Joi.string().max(500).allow('', null)
});

const updateContactSchema = Joi.object({
  name: Joi.string().min(2).max(120),
  position: Joi.string().max(100).allow('', null),
  department: Joi.string().max(100).allow('', null),
  phone: Joi.string().max(40).allow('', null),
  email: Joi.string().email().allow('', null),
  locationId: Joi.string().uuid().allow('', null),
  isPrimary: Joi.boolean(),
  isReminderRecipient: Joi.boolean(),
  isActive: Joi.boolean(),
  notes: Joi.string().max(500).allow('', null)
});

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.q || '').trim();
    const isActive = req.query.isActive;

    const conds = [];
    const params = [];

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      params.push(req.user.id);
      conds.push(`c.id IN (
        SELECT o.client_id FROM orders o
        JOIN assignments a ON a.order_id = o.id
        WHERE a.inspector_id = $${params.length} AND a.status IN ('MENUNGGU', 'DITERIMA')
      )`);
    }

    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      conds.push(
        `(lower(c.name) LIKE $${params.length}
          OR lower(coalesce(c.industry,'')) LIKE $${params.length}
          OR lower(coalesce(c.npwp,'')) LIKE $${params.length}
          OR EXISTS (
            SELECT 1 FROM client_locations cl
            LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
            LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
            WHERE cl.client_id = c.id
              AND (
                lower(coalesce(r.name, cl.city, '')) LIKE $${params.length}
                OR lower(coalesce(p.name, '')) LIKE $${params.length}
              )
          ))`
      );
    }

    if (isActive !== undefined && isActive !== '') {
      params.push(isActive === 'true');
      conds.push(`c.is_active = $${params.length}`);
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const countRes = await query(`SELECT count(*)::int AS total FROM clients c ${whereSql}`, params);

    params.push(limit, offset);
    const { rows } = await query(
      `SELECT c.*,
              (SELECT count(*)::int FROM test_objects t WHERE t.client_id = c.id) AS object_count,
              (SELECT count(*)::int FROM client_locations l WHERE l.client_id = c.id) AS location_count
       FROM clients c
       ${whereSql}
       ORDER BY c.name ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return res.json({ items: rows, page, limit, total: countRes.rows[0].total });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      const { rows: allowed } = await query(
        `SELECT 1 FROM orders o
         JOIN assignments a ON a.order_id = o.id
         WHERE o.client_id = $1 AND a.inspector_id = $2 AND a.status IN ('MENUNGGU', 'DITERIMA')
         LIMIT 1`,
        [id, req.user.id]
      );
      if (!allowed[0]) {
        throw new AppError(403, 'FORBIDDEN', 'Klien ini tidak termasuk dalam penugasan Anda.');
      }
    }

    const { rows } = await query('SELECT * FROM clients WHERE id = $1', [id]);
    if (!rows[0]) throw new AppError(404, 'CLIENT_NOT_FOUND', 'Data klien tidak ditemukan.');

    const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(req.user.role);
    const [locations, contacts, objects, orders, auditLogs] = await Promise.all([
      query(
        `SELECT cl.*,
                CASE p.id WHEN '31' THEN 'DKI Jakarta'
                          WHEN '32' THEN 'Jawa Barat'
                          WHEN '36' THEN 'Banten'
                          ELSE p.name END AS province_name,
                COALESCE(r.name, cl.city) AS regency_name
         FROM client_locations cl
         LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
         LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
         WHERE cl.client_id = $1
         ORDER BY cl.created_at ASC`,
        [id]
      ),
      query(
        `SELECT cc.*, cl.name AS location_name
         FROM client_contacts cc
         LEFT JOIN client_locations cl ON cl.id = cc.location_id
         WHERE cc.client_id = $1
         ORDER BY cc.is_primary DESC, cc.created_at ASC`,
        [id]
      ),
      isInspector
        ? query(
            `SELECT DISTINCT t.*, oc.code AS category_code, oc.name AS category_name,
                    cl.name AS location_name,
                    s.suket_no, s.valid_until, s.status AS suket_status,
                    (s.valid_until - CURRENT_DATE)::int AS days_remaining
             FROM test_objects t
             JOIN object_categories oc ON oc.id = t.category_id
             LEFT JOIN client_locations cl ON cl.id = t.location_id
             JOIN order_objects oo ON oo.object_id = t.id
             JOIN assignments a ON a.order_id = oo.order_id
             LEFT JOIN LATERAL (
               SELECT s1.suket_no, s1.valid_until, s1.status
               FROM suket_documents s1
               WHERE s1.object_id = t.id AND s1.status = 'TERBIT'
               ORDER BY s1.valid_until DESC NULLS LAST, s1.created_at DESC
               LIMIT 1
             ) s ON true
             WHERE t.client_id = $1 AND a.inspector_id = $2 AND a.status IN ('MENUNGGU', 'DITERIMA')
             ORDER BY t.created_at DESC`,
            [id, req.user.id]
          )
        : query(
            `SELECT t.*, oc.code AS category_code, oc.name AS category_name,
                    cl.name AS location_name,
                    s.suket_no, s.valid_until, s.status AS suket_status,
                    (s.valid_until - CURRENT_DATE)::int AS days_remaining
             FROM test_objects t
             JOIN object_categories oc ON oc.id = t.category_id
             LEFT JOIN client_locations cl ON cl.id = t.location_id
             LEFT JOIN LATERAL (
               SELECT s1.suket_no, s1.valid_until, s1.status
               FROM suket_documents s1
               WHERE s1.object_id = t.id AND s1.status = 'TERBIT'
               ORDER BY s1.valid_until DESC NULLS LAST, s1.created_at DESC
               LIMIT 1
             ) s ON true
             WHERE t.client_id = $1
             ORDER BY t.created_at DESC`,
            [id]
          ),
      isInspector
        ? query(
            `SELECT o.id, o.order_no, o.po_number, o.po_date, o.service_type, o.source, o.status,
                    o.requested_date, o.created_at,
                    (SELECT count(*)::int FROM order_objects oo WHERE oo.order_id = o.id) AS object_count,
                    coalesce(
                      (SELECT json_agg(json_build_object(
                        'object_id', oo.object_id,
                        'unit_status', oo.unit_status
                      ))
                      FROM order_objects oo WHERE oo.order_id = o.id),
                      '[]'::json
                    ) AS unit_rows
             FROM orders o
             JOIN assignments a ON a.order_id = o.id
             WHERE o.client_id = $1 AND a.inspector_id = $2 AND a.status IN ('MENUNGGU', 'DITERIMA')
             ORDER BY o.created_at DESC
             LIMIT 50`,
            [id, req.user.id]
          )
        : query(
            `SELECT o.id, o.order_no, o.po_number, o.po_date, o.service_type, o.source, o.status,
                    o.requested_date, o.created_at,
                    (SELECT count(*)::int FROM order_objects oo WHERE oo.order_id = o.id) AS object_count,
                    coalesce(
                      (SELECT json_agg(json_build_object(
                        'object_id', oo.object_id,
                        'unit_status', oo.unit_status
                      ))
                      FROM order_objects oo WHERE oo.order_id = o.id),
                      '[]'::json
                    ) AS unit_rows
             FROM orders o
             WHERE o.client_id = $1
             ORDER BY o.created_at DESC
             LIMIT 50`,
            [id]
          ),
      isInspector
        ? Promise.resolve({ rows: [] })
        : query(
            `SELECT al.id, al.action, al.entity, al.entity_id, al.summary, al.created_at,
                    u.full_name AS actor_name, u.role AS actor_role
             FROM audit_logs al
             LEFT JOIN users u ON u.id = al.user_id
             WHERE (al.entity = 'clients' AND al.entity_id = $1)
                OR (al.entity = 'client_contacts' AND al.summary->>'clientId' = $1)
             ORDER BY al.created_at DESC
             LIMIT 50`,
            [id]
          )
    ]);

    return res.json({
      client: rows[0],
      locations: locations.rows,
      contacts: contacts.rows,
      objects: objects.rows,
      orders: orders.rows,
      auditLogs: auditLogs.rows
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/equipment-history', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      const { rows: allowed } = await query(
        `SELECT 1 FROM orders o
         JOIN assignments a ON a.order_id = o.id
         WHERE o.client_id = $1 AND a.inspector_id = $2 AND a.status IN ('MENUNGGU', 'DITERIMA')
         LIMIT 1`,
        [id, req.user.id]
      );
      if (!allowed[0]) {
        throw new AppError(403, 'FORBIDDEN', 'Klien ini tidak termasuk dalam penugasan Anda.');
      }
    }

    const { rows: clientRows } = await query('SELECT id, name FROM clients WHERE id = $1', [id]);
    if (!clientRows[0]) throw new AppError(404, 'CLIENT_NOT_FOUND', 'Data klien tidak ditemukan.');

    const { rows } = await query(
      `SELECT t.id, t.client_id, t.location_id, t.category_id, t.name, t.brand, t.model,
              t.serial_number, t.manufacture_year, t.capacity, t.install_location,
              t.previous_permit_no, t.attributes, t.is_active, t.created_at,
              oc.code AS category_code, oc.name AS category_name,
              cl.name AS location_name, cl.address AS location_address,
              COALESCE(r.name, cl.city) AS location_city,
              s.suket_no, s.issued_date AS suket_issued_date, s.valid_until AS suket_valid_until, s.status AS suket_status,
              last_insp.inspected_at AS last_inspected_at, last_insp.conclusion AS last_conclusion,
              last_ord.po_number AS last_po_number, last_ord.order_no AS last_order_no
       FROM test_objects t
       JOIN object_categories oc ON oc.id = t.category_id
       LEFT JOIN client_locations cl ON cl.id = t.location_id
       LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
       LEFT JOIN LATERAL (
         SELECT s1.suket_no, s1.issued_date, s1.valid_until, s1.status
         FROM suket_documents s1
         WHERE s1.object_id = t.id
         ORDER BY s1.valid_until DESC NULLS LAST, s1.created_at DESC
         LIMIT 1
       ) s ON true
       LEFT JOIN LATERAL (
         SELECT i1.inspected_at, i1.conclusion
         FROM inspections i1
         WHERE i1.object_id = t.id AND i1.inspected_at IS NOT NULL
         ORDER BY i1.inspected_at DESC
         LIMIT 1
       ) last_insp ON true
       LEFT JOIN LATERAL (
         SELECT o1.po_number, o1.order_no
         FROM order_objects oo1
         JOIN orders o1 ON o1.id = oo1.order_id
         WHERE oo1.object_id = t.id
         ORDER BY o1.created_at DESC
         LIMIT 1
       ) last_ord ON true
       WHERE t.client_id = $1 AND t.is_active = true
       ORDER BY t.created_at DESC`,
      [id]
    );

    return res.json({
      client: clientRows[0],
      items: rows,
      total: rows.length
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(clientSchema),
  async (req, res, next) => {
    try {
      const { name, npwp, address, industry, email, phone, internalNotes, isActive } = req.body;
      const cleanName = name.trim();
      const cleanNpwp = npwp && npwp.trim() ? npwp.trim() : null;

      const { rows: existingName } = await query(
        'SELECT id, name FROM clients WHERE lower(btrim(name)) = lower(btrim($1)) LIMIT 1',
        [cleanName]
      );
      if (existingName[0]) {
        throw new AppError(409, 'CLIENT_ALREADY_EXISTS', `Klien dengan nama "${existingName[0].name}" sudah terdaftar.`);
      }

      if (cleanNpwp) {
        const { rows: existingNpwp } = await query(
          'SELECT id, name FROM clients WHERE btrim(npwp) = btrim($1) LIMIT 1',
          [cleanNpwp]
        );
        if (existingNpwp[0]) {
          throw new AppError(409, 'NPWP_ALREADY_EXISTS', `NPWP "${cleanNpwp}" sudah terdaftar pada klien "${existingNpwp[0].name}".`);
        }
      }

      const clientRecord = await withTransaction(async (db) => {
        const { rows } = await db.query(
          `INSERT INTO clients (name, npwp, address, industry, email, phone, internal_notes, is_active, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING *`,
          [
            cleanName,
            cleanNpwp,
            address || null,
            industry || null,
            email || null,
            phone || null,
            internalNotes || null,
            isActive ?? true,
            req.user.id
          ]
        );
        await recordAudit(
          {
            userId: req.user.id,
            action: 'CLIENT_CREATE',
            entity: 'clients',
            entityId: rows[0].id,
            summary: { name: rows[0].name },
            ip: req.ip
          },
          db
        );
        return rows[0];
      });
      return res.status(201).json({ client: clientRecord });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(clientSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { name, npwp, address, industry, email, phone, internalNotes, isActive } = req.body;
      const cleanName = name ? name.trim() : null;
      const cleanNpwp = npwp && npwp.trim() ? npwp.trim() : null;

      if (cleanName) {
        const { rows: existingName } = await query(
          'SELECT id, name FROM clients WHERE lower(btrim(name)) = lower(btrim($1)) AND id <> $2 LIMIT 1',
          [cleanName, id]
        );
        if (existingName[0]) {
          throw new AppError(409, 'CLIENT_ALREADY_EXISTS', `Klien dengan nama "${existingName[0].name}" sudah terdaftar.`);
        }
      }

      if (cleanNpwp) {
        const { rows: existingNpwp } = await query(
          'SELECT id, name FROM clients WHERE btrim(npwp) = btrim($1) AND id <> $2 LIMIT 1',
          [cleanNpwp, id]
        );
        if (existingNpwp[0]) {
          throw new AppError(409, 'NPWP_ALREADY_EXISTS', `NPWP "${cleanNpwp}" sudah terdaftar pada klien "${existingNpwp[0].name}".`);
        }
      }

      const updated = await withTransaction(async (db) => {
        const { rows: cur } = await db.query('SELECT * FROM clients WHERE id = $1', [id]);
        if (!cur[0]) throw new AppError(404, 'CLIENT_NOT_FOUND', 'Data klien tidak ditemukan.');

        const { rows } = await db.query(
          `UPDATE clients
           SET name = $1, npwp = $2, address = $3, industry = $4, email = $5, phone = $6,
               internal_notes = $7, is_active = $8, updated_at = now()
           WHERE id = $9
           RETURNING *`,
          [
            cleanName || cur[0].name,
            cleanNpwp,
            address !== undefined ? address || null : cur[0].address,
            industry !== undefined ? industry || null : cur[0].industry,
            email !== undefined ? email || null : cur[0].email,
            phone !== undefined ? phone || null : cur[0].phone,
            internalNotes !== undefined ? internalNotes || null : cur[0].internal_notes,
            isActive ?? cur[0].is_active,
            id
          ]
        );
        await recordAudit(
          {
            userId: req.user.id,
            action: 'CLIENT_UPDATE',
            entity: 'clients',
            entityId: id,
            summary: { name: rows[0].name, is_active: rows[0].is_active },
            ip: req.ip
          },
          db
        );
        return rows[0];
      });
      return res.json({ client: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/locations',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(locationSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { name, address, city, provinceId, regencyId } = req.body;
      const { rows: clientRows } = await query('SELECT id FROM clients WHERE id = $1', [id]);
      if (!clientRows[0]) {
        throw new AppError(404, 'CLIENT_NOT_FOUND', 'Data klien tidak ditemukan.');
      }
      const { rows: regencyRows } = await query(
        'SELECT name FROM indonesia_regencies WHERE province_id = $1 AND id = $2',
        [provinceId, regencyId]
      );
      if (!regencyRows[0]) {
        throw new AppError(400, 'INVALID_REGION', 'Kombinasi Provinsi dan Kota/Kabupaten tidak valid.');
      }
      const resolvedCity = city?.trim() || regencyRows[0].name;
      const { rows } = await query(
        `INSERT INTO client_locations (client_id, name, address, city, province_id, regency_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [id, name.trim(), address.trim(), resolvedCity, provinceId || null, regencyId || null]
      );
      await recordAudit({
        userId: req.user.id,
        action: 'CLIENT_LOCATION_ADD',
        entity: 'client_locations',
        entityId: rows[0].id,
        summary: { clientId: id, name },
        ip: req.ip
      });
      return res.status(201).json({ location: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/contacts',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(contactSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { name, position, department, phone, email, locationId, isPrimary, isReminderRecipient, notes } = req.body;

      if (isPrimary) {
        await query('UPDATE client_contacts SET is_primary = false WHERE client_id = $1', [id]);
      }

      const { rows } = await query(
        `INSERT INTO client_contacts (client_id, name, position, department, phone, email, location_id, is_primary, is_reminder_recipient, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          id,
          name.trim(),
          position || null,
          department || null,
          phone || null,
          email || null,
          locationId || null,
          Boolean(isPrimary),
          Boolean(isReminderRecipient),
          notes || null
        ]
      );
      await recordAudit({
        userId: req.user.id,
        action: 'CLIENT_CONTACT_ADD',
        entity: 'client_contacts',
        entityId: rows[0].id,
        summary: { clientId: id, name, isPrimary, isReminderRecipient },
        ip: req.ip
      });
      return res.status(201).json({ contact: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/contacts/:contactId',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(updateContactSchema),
  async (req, res, next) => {
    try {
      const { id, contactId } = req.params;
      const { name, position, department, phone, email, locationId, isPrimary, isReminderRecipient, isActive, notes } = req.body;

      if (isPrimary) {
        await query('UPDATE client_contacts SET is_primary = false WHERE client_id = $1', [id]);
      }

      const updates = [];
      const params = [contactId, id];

      if (name !== undefined) {
        params.push(name.trim());
        updates.push(`name = $${params.length}`);
      }
      if (position !== undefined) {
        params.push(position ? position.trim() : null);
        updates.push(`position = $${params.length}`);
      }
      if (department !== undefined) {
        params.push(department ? department.trim() : null);
        updates.push(`department = $${params.length}`);
      }
      if (phone !== undefined) {
        params.push(phone ? phone.trim() : null);
        updates.push(`phone = $${params.length}`);
      }
      if (email !== undefined) {
        params.push(email ? email.trim() : null);
        updates.push(`email = $${params.length}`);
      }
      if (locationId !== undefined) {
        params.push(locationId || null);
        updates.push(`location_id = $${params.length}`);
      }
      if (notes !== undefined) {
        params.push(notes ? notes.trim() : null);
        updates.push(`notes = $${params.length}`);
      }
      if (isPrimary !== undefined) {
        params.push(Boolean(isPrimary));
        updates.push(`is_primary = $${params.length}`);
      }
      if (isReminderRecipient !== undefined) {
        params.push(Boolean(isReminderRecipient));
        updates.push(`is_reminder_recipient = $${params.length}`);
      }
      if (isActive !== undefined) {
        params.push(Boolean(isActive));
        updates.push(`is_active = $${params.length}`);
      }

      updates.push(`updated_at = now()`);

      const { rows } = await query(
        `UPDATE client_contacts
         SET ${updates.join(', ')}
         WHERE id = $1 AND client_id = $2
         RETURNING *`,
        params
      );

      if (rows.length === 0) {
        throw new AppError(404, 'CONTACT_NOT_FOUND', 'Kontak PIC klien tidak ditemukan.');
      }

      await recordAudit({
        userId: req.user.id,
        action: 'CLIENT_CONTACT_UPDATE',
        entity: 'client_contacts',
        entityId: contactId,
        summary: { clientId: id, updates: req.body },
        ip: req.ip
      });

      return res.json({ contact: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id/contacts/:contactId',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  async (req, res, next) => {
    try {
      const { id, contactId } = req.params;
      const { rows } = await query(
        `UPDATE client_contacts
         SET is_active = false, updated_at = now()
         WHERE id = $1 AND client_id = $2
         RETURNING *`,
        [contactId, id]
      );

      if (rows.length === 0) {
        throw new AppError(404, 'CONTACT_NOT_FOUND', 'Kontak PIC klien tidak ditemukan.');
      }

      await recordAudit({
        userId: req.user.id,
        action: 'CLIENT_CONTACT_DELETE',
        entity: 'client_contacts',
        entityId: contactId,
        summary: { clientId: id },
        ip: req.ip
      });

      return res.json({ message: 'Kontak PIC berhasil dinonaktifkan.', contact: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
