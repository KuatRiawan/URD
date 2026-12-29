import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../app.js';
import { query } from '../database/pool.js';

const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function loginAs(email, password = 'TestPassURD2026!') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.accessToken || res.body.token;
}

describe('Batch Scheduling, Multi-Inspector Teams & Agenda Board', () => {
  const stamp = Date.now();
  let marketingToken;
  let adminKantorToken;
  let pimpinanToken;
  let inspAToken;
  let inspBToken;
  let inspCToken;
  let inspA;
  let inspB;
  let clientId;
  let locationId;
  let contactId;
  let orderId;
  let order2Id;
  let order3Id;
  let unitIds = [];
  let order2UnitId;
  let order3UnitId;
  const createdUserIds = [];

  beforeAll(async () => {
    marketingToken = await loginAs('marketing@upayariksadaya.com');
    adminKantorToken = await loginAs('admin.kantor@upayariksadaya.com');
    pimpinanToken = await loginAs('manager@upayariksadaya.com').catch(() => loginAs('pimpinan@upayariksadaya.com'));

    const hash = await bcrypt.hash('TestPassURD2026!', 10);
    const makeInspector = async (slug, fullName) => {
      const email = `batch.${slug}.${stamp}@example.test`;
      const { rows } = await query(
        `INSERT INTO users (full_name, email, password_hash, role, is_active, signer_title)
         VALUES ($1, $2, $3, 'INSPECTOR', true, 'Ahli K3 Lapangan')
         RETURNING id, full_name, email`,
        [fullName, email, hash]
      );
      createdUserIds.push(rows[0].id);
      await query('INSERT INTO inspectors (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [rows[0].id]);
      const token = await loginAs(email, 'TestPassURD2026!');
      return { user: rows[0], token };
    };

    const a = await makeInspector('a', 'Heru Dwi Cahyono');
    const b = await makeInspector('b', 'Fajar Nugroho');
    const c = await makeInspector('c', 'Candra Wijaya');
    inspA = a.user;
    inspAToken = a.token;
    inspB = b.user;
    inspBToken = b.token;
    inspCToken = c.token;

    const { rows: cli } = await query(
      `INSERT INTO clients (name, address, phone) VALUES ($1, 'Kawasan Industri Cibitung', '021-888123') RETURNING id`,
      [`PT Batch Test ${stamp}`]
    );
    clientId = cli[0].id;
    const { rows: loc } = await query(
      `INSERT INTO client_locations (client_id, name, address, city) VALUES ($1, 'Plant 1', 'Jl. Industri No. 1', 'Cibitung') RETURNING id`,
      [clientId]
    );
    locationId = loc[0].id;
    const { rows: cnt } = await query(
      `INSERT INTO client_contacts (client_id, name, phone, is_primary) VALUES ($1, 'Bp Rifqi', '081234567890', true) RETURNING id`,
      [clientId]
    );
    contactId = cnt[0].id;

    const createOrderRes = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO',
        poNumber: `PO-BATCH-${stamp}`,
        inspectionTypeCode: 'BERKALA',
        serviceType: 'PEMERIKSAAN_BERKALA',
        clientId,
        locationId,
        contactId,
        units: [
          { categoryId: 1, name: 'Genset', serialNumber: `SN-B1-${stamp}`, quantity: 1 },
          { categoryId: 1, name: 'Genset', serialNumber: `SN-B2-${stamp}`, quantity: 1 },
          { categoryId: 2, name: 'Lift', serialNumber: `SN-B3-${stamp}`, quantity: 1 },
          { categoryId: 2, name: 'Hydrant', serialNumber: `SN-B4-${stamp}`, quantity: 1 },
          { categoryId: 2, name: 'Alarm', serialNumber: `SN-B5-${stamp}`, quantity: 1 }
        ]
      })
      .expect(201);
    orderId = createOrderRes.body.order.id;

    const detailRes = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set(auth(marketingToken))
      .expect(200);
    unitIds = detailRes.body.objects.map((o) => o.id);
    expect(unitIds).toHaveLength(5);

    const o2 = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO',
        poNumber: `PO-BATCH-2-${stamp}`,
        inspectionTypeCode: 'BERKALA',
        serviceType: 'PEMERIKSAAN_BERKALA',
        clientId,
        locationId,
        contactId,
        units: [{ categoryId: 1, name: 'Forklift', serialNumber: `SN-O2-${stamp}`, quantity: 1 }]
      })
      .expect(201);
    order2Id = o2.body.order.id;
    const o2Det = await request(app).get(`/api/v1/orders/${order2Id}`).set(auth(marketingToken)).expect(200);
    order2UnitId = o2Det.body.objects[0].id;

    const o3 = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO',
        poNumber: `PO-BATCH-3-${stamp}`,
        inspectionTypeCode: 'BERKALA',
        serviceType: 'PEMERIKSAAN_BERKALA',
        clientId,
        locationId,
        contactId,
        units: [{ categoryId: 1, name: 'Crane', serialNumber: `SN-O3-${stamp}`, quantity: 1 }]
      })
      .expect(201);
    order3Id = o3.body.order.id;
    const o3Det = await request(app).get(`/api/v1/orders/${order3Id}`).set(auth(marketingToken)).expect(200);
    order3UnitId = o3Det.body.objects[0].id;
  });

  afterAll(async () => {
    const oids = [orderId, order2Id, order3Id].filter(Boolean);
    if (oids.length) {
      await query('DELETE FROM notifications WHERE body LIKE $1 OR title LIKE $1', [`%PO-BATCH%${stamp}%`]).catch(() => {});
      await query('DELETE FROM bap_documents WHERE order_id = ANY($1::uuid[])', [oids]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE inspection_id IN (SELECT id FROM inspections WHERE order_id = ANY($1::uuid[]))', [oids]).catch(() => {});
      await query('DELETE FROM inspections WHERE order_id = ANY($1::uuid[])', [oids]).catch(() => {});
      await query('DELETE FROM inspection_activity_history WHERE activity_id IN (SELECT id FROM inspection_activities WHERE order_id = ANY($1::uuid[]))', [oids]).catch(() => {});
      await query('DELETE FROM inspection_activity_inspectors WHERE activity_id IN (SELECT id FROM inspection_activities WHERE order_id = ANY($1::uuid[]))', [oids]).catch(() => {});
      await query('DELETE FROM inspection_activities WHERE order_id = ANY($1::uuid[])', [oids]).catch(() => {});
      await query('DELETE FROM assignments WHERE order_id = ANY($1::uuid[])', [oids]).catch(() => {});
      await query('DELETE FROM order_status_history WHERE order_id = ANY($1::uuid[])', [oids]).catch(() => {});
      await query('DELETE FROM order_revisions WHERE order_id = ANY($1::uuid[])', [oids]).catch(() => {});
      await query('DELETE FROM order_objects WHERE order_id = ANY($1::uuid[])', [oids]).catch(() => {});
      await query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [oids]).catch(() => {});
    }
    if (clientId) {
      await query('DELETE FROM test_objects WHERE client_id = $1', [clientId]).catch(() => {});
      await query('DELETE FROM client_locations WHERE client_id = $1', [clientId]).catch(() => {});
      await query('DELETE FROM client_contacts WHERE client_id = $1', [clientId]).catch(() => {});
      await query('DELETE FROM clients WHERE id = $1', [clientId]).catch(() => {});
    }
    if (createdUserIds.length) {
      await query('DELETE FROM notifications WHERE user_id = ANY($1::uuid[])', [createdUserIds]).catch(() => {});
      await query('DELETE FROM refresh_tokens WHERE user_id = ANY($1::uuid[])', [createdUserIds]).catch(() => {});
      await query('DELETE FROM inspectors WHERE user_id = ANY($1::uuid[])', [createdUserIds]).catch(() => {});
      await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]).catch(() => {});
    }
  });

  it('1. Rejects batch scheduling for non-authorized roles and inspector board access', async () => {
    await request(app)
      .post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(adminKantorToken))
      .send({ objectIds: unitIds, plannedDate: '2027-01-12' })
      .expect(403);

    await request(app)
      .post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(pimpinanToken))
      .send({ objectIds: unitIds, plannedDate: '2027-01-12' })
      .expect(403);

    await request(app)
      .post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(inspAToken))
      .send({ objectIds: unitIds, plannedDate: '2027-01-12' })
      .expect(403);

    await request(app)
      .get('/api/v1/schedules/board')
      .set(auth(inspAToken))
      .expect(403);
  });

  it('keeps unscheduled units outside team assignments even when the Booking is shared', async () => {
    const selected = unitIds.slice(0, 2);
    await request(app).post(`/api/v1/orders/${orderId}/activities/batch`).set(auth(marketingToken))
      .send({ objectIds: selected, plannedDate: '2027-01-10', inspectorIds: [inspA.id, inspB.id] }).expect(200);
    const dashboard = await request(app).get('/api/v1/dashboard/summary').set(auth(inspAToken)).expect(200);
    expect(dashboard.body.assignedUnits.filter(u => u.order_id === orderId)).toHaveLength(2);
    await request(app).post('/api/v1/inspections/start').set(auth(inspAToken))
      .send({ orderId, objectId: unitIds[2] }).expect(403);
    await request(app).post('/api/v1/bap/prepare').set(auth(inspBToken))
      .send({ orderId, objectId: unitIds[2] }).expect(403);
    await request(app).get('/api/v1/bap').set(auth(inspAToken)).expect(200);
    expect((await query('SELECT id FROM bap_documents WHERE order_id=$1', [orderId])).rows).toHaveLength(0);
  });

  it('2. Batch schedules 5 units with multi-day range, TENTATIF status, and unassigned team (?)', async () => {
    const res = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(marketingToken))
      .send({
        objectIds: unitIds,
        plannedDate: '2027-01-12',
        plannedEndDate: '2027-01-13',
        confirmationStatus: 'TENTATIF',
        inspectorIds: [],
        notes: 'Menunggu konfirmasi jam'
      })
      .expect(200);

    expect(res.body.updatedCount).toBe(5);
    expect(res.body.activities).toHaveLength(5);

    const boardRes = await request(app)
      .get('/api/v1/schedules/board')
      .set(auth(marketingToken))
      .expect(200);

    const row = boardRes.body.items.find((it) => it.orderId === orderId);
    expect(row).toBeTruthy();
    expect(row.plannedDate).toBe('2027-01-12');
    expect(row.plannedEndDate).toBe('2027-01-13');
    expect(row.confirmationStatus).toBe('TENTATIF');
    expect(row.totalUnits).toBe(5);
    expect(row.inspectors).toEqual([]);
    const dashboard = await request(app).get('/api/v1/dashboard/summary').set(auth(marketingToken)).expect(200);
    expect(dashboard.body.metrics.unassignedSchedules).toBe(boardRes.body.summary.unassignedCount);
    expect(dashboard.body.metrics.unassignedSchedules).toBeGreaterThan(0);
    expect(row.unitSummaries.find((u) => u.name === 'Genset')?.count).toBe(2);
  });

  it('3. Rejects assigning team without plannedDate', async () => {
    await request(app)
      .post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(marketingToken))
      .send({
        objectIds: unitIds,
        plannedDate: '',
        inspectorIds: [inspA.id]
      })
      .expect(409);
  });

  it('4. Batch assigns 2-inspector team [A, B], sends 1 grouped notification each, and includes both in board & Surat Tugas', async () => {
    await query('DELETE FROM notifications WHERE user_id = ANY($1::uuid[])', [[inspA.id, inspB.id]]);

    const res = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(marketingToken))
      .send({
        objectIds: unitIds,
        plannedDate: '2027-01-12',
        plannedEndDate: '2027-01-13',
        plannedStartTime: '09:00',
        confirmationStatus: 'CONFIRMED',
        inspectorIds: [inspA.id, inspB.id]
      })
      .expect(200);

    expect(res.body.updatedCount).toBe(5);
    const { rows: teamRows } = await query(
      `SELECT count(*)::int AS cnt FROM inspection_activity_inspectors iai
       JOIN inspection_activities ia ON ia.id = iai.activity_id
       WHERE ia.order_id = $1`,
      [orderId]
    );
    expect(teamRows[0].cnt).toBe(10);

    const { rows: actRows } = await query(
      'SELECT inspector_id FROM inspection_activities WHERE order_id = $1',
      [orderId]
    );
    expect(actRows.every((r) => r.inspector_id === null)).toBe(true);

    const { rows: notifRows } = await query(
      `SELECT user_id, count(*)::int AS cnt FROM notifications
       WHERE user_id = ANY($1::uuid[]) AND type = 'ASSIGNMENT_NEW'
       GROUP BY user_id`,
      [[inspA.id, inspB.id]]
    );
    expect(notifRows.find((r) => r.user_id === inspA.id)?.cnt).toBe(1);
    expect(notifRows.find((r) => r.user_id === inspB.id)?.cnt).toBe(1);

    const boardRes = await request(app)
      .get('/api/v1/schedules/board')
      .set(auth(marketingToken))
      .expect(200);
    const row = boardRes.body.items.find((it) => it.orderId === orderId);
    expect(row.confirmationStatus).toBe('CONFIRMED');
    expect(row.plannedStartTime).toBe('09:00');
    expect(row.inspectors.map((i) => i.id).sort()).toEqual([inspA.id, inspB.id].sort());
    expect(row.inspectors.map((i) => i.initials).sort()).toEqual(['FN', 'HD']);

    const pdfRes = await request(app)
      .get(`/api/v1/orders/${orderId}/assignment-letter.pdf`)
      .set(auth(marketingToken))
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
  });

  it('5. Both team members see all 5 units in dashboard and agenda; outsider does not', async () => {
    const [sumA, sumB, sumC, agA] = await Promise.all([
      request(app).get('/api/v1/dashboard/summary').set(auth(inspAToken)).expect(200),
      request(app).get('/api/v1/dashboard/summary').set(auth(inspBToken)).expect(200),
      request(app).get('/api/v1/dashboard/summary').set(auth(inspCToken)).expect(200),
      request(app).get('/api/v1/schedules/activities').set(auth(inspAToken)).expect(200)
    ]);

    expect(sumA.body.assignedUnits.filter((u) => u.order_id === orderId)).toHaveLength(5);
    expect(sumB.body.assignedUnits.filter((u) => u.order_id === orderId)).toHaveLength(5);
    expect(sumC.body.assignedUnits.filter((u) => u.order_id === orderId)).toHaveLength(0);
    expect(agA.body.items.filter((a) => a.order_id === orderId)).toHaveLength(5);
  });

  it('6. Allows same-day visit at different time, blocks exact overlapping date+time', async () => {
    await request(app)
      .post(`/api/v1/orders/${order2Id}/activities/batch`)
      .set(auth(marketingToken))
      .send({
        objectIds: [order2UnitId],
        plannedDate: '2027-01-12',
        plannedStartTime: '14:00',
        confirmationStatus: 'CONFIRMED',
        inspectorIds: [inspA.id, inspB.id]
      })
      .expect(200);

    await request(app)
      .post(`/api/v1/orders/${order3Id}/activities/batch`)
      .set(auth(marketingToken))
      .send({
        objectIds: [order3UnitId],
        plannedDate: '2027-01-12',
        plannedStartTime: '14:00',
        confirmationStatus: 'CONFIRMED',
        inspectorIds: [inspA.id]
      })
      .expect(409);
  });

  it('7. Enforces claim-on-start on inspections/start and bap/prepare, blocking outsider and other teammate', async () => {
    const actsRes = await request(app)
      .get(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .expect(200);
    const [act1, act2, act3] = actsRes.body.activities;

    await request(app).post('/api/v1/bap/prepare').set(auth(adminKantorToken))
      .send({ orderId, activityId: act1.id }).expect(409);

    // Inspector B claims Unit 1 by starting inspection
    await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspBToken))
      .send({ activityId: act1.id })
      .expect((res) => {
        if (![200, 201].includes(res.status)) {
          throw new Error(`Expected 200/201, got ${res.status}: ${JSON.stringify(res.body)}`);
        }
      });

    // Teammate A cannot steal Unit 1 once claimed by B
    await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspAToken))
      .send({ activityId: act1.id })
      .expect(403);

    // Inspector A claims Unit 2 by preparing BAP; BAP carries A's name
    const bapRes = await request(app)
      .post('/api/v1/bap/prepare')
      .set(auth(inspAToken))
      .send({ orderId, activityId: act2.id })
      .expect((res) => {
        if (![200, 201].includes(res.status)) {
          throw new Error(`Expected 200/201, got ${res.status}: ${JSON.stringify(res.body)}`);
        }
      });
    expect(bapRes.body.bap.inspector_name).toBe(inspA.full_name);

    for (const act of [act1, act2]) {
      await request(app).post(`/api/v1/orders/${orderId}/activities/${act.id}/assign`)
        .set(auth(marketingToken)).send({ inspectorIds: [inspA.id, inspB.id] }).expect(409);
    }
    await request(app).post('/api/v1/inspections/start').set(auth(inspBToken))
      .send({ orderId, objectId: act2.object_id }).expect(403);

    // Outsider C cannot start unclaimed Unit 3
    await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspCToken))
      .send({ activityId: act3.id })
      .expect(403);
  });

  it('serializes concurrent starts, including older clients, and keeps the field serial per inspection', async () => {
    const summary = async token => (await request(app).get('/api/v1/dashboard/summary').set(auth(token)).expect(200)).body;
    const unit = (await summary(inspAToken)).assignedUnits.find(u => u.order_id === orderId && u.team_available);
    expect(unit).toBeTruthy();
    const metrics = (await summary(marketingToken)).metrics;
    const board = await request(app).get('/api/v1/schedules/board').set(auth(marketingToken)).expect(200);
    expect(metrics.unassignedSchedules).toBe(board.body.summary.unassignedCount);
    expect(metrics.awaitingScheduleOrders).toBe(board.body.summary.unscheduledCount);
    const tokens = [inspAToken, inspBToken];
    const starts = await Promise.all(tokens.map((token, idx) => request(app)
      .post('/api/v1/inspections/start').set(auth(token))
      .send(idx ? { activityId: unit.activity_id } : { orderId, objectId: unit.object_id })));
    const winner = starts.findIndex(res => res.status < 300);
    expect(winner).toBeGreaterThanOrEqual(0);
    const other = tokens[1 - winner];
    expect(starts[1 - winner].status).toBe(403);
    const id = starts[winner].body.inspection.id;
    expect((await summary(other)).assignedUnits.some(u => u.activity_id === unit.activity_id)).toBe(false);
    const prepare = token => request(app).post('/api/v1/bap/prepare').set(auth(token)).send({ orderId, objectId: unit.object_id });
    await prepare(other).expect(403);
    await request(app).put(`/api/v1/inspections/${id}/draft`).set(auth(other))
      .send({ generalData: { serial_number: 'NOT-MINE' } }).expect(403);
    await request(app).put(`/api/v1/inspections/${id}/draft`).set(auth(tokens[winner]))
      .send({ generalData: { serial_number: 'FIELD-003' } }).expect(200);
    const bap = (await prepare(tokens[winner])).body.bap;
    expect(bap.serial_number).toBe('FIELD-003');
    const otherUnit = (await summary(other)).assignedUnits.find(u => u.inspection_id && u.order_id === orderId);
    expect(otherUnit).toBeTruthy();
    const conflict = await request(app).put(`/api/v1/inspections/${otherUnit.inspection_id}/draft`)
      .set(auth(other)).send({ generalData: { serial_number: ' field-003 ' } }).expect(409);
    expect(conflict.body.error.code).toBe('DUPLICATE_UNIT_SERIAL');
    await request(app).get(`/api/v1/bap/${bap.id}`).set(auth(other)).expect(403);
    expect((await prepare(tokens[winner])).body.bap.id).toBe(bap.id);
    const saved = await query(`SELECT i.id, i.activity_id, t.serial_number, b.id AS bap
      FROM inspections i JOIN test_objects t ON t.id=i.object_id LEFT JOIN bap_documents b ON b.inspection_id=i.id
      WHERE i.order_id=$1 AND i.object_id=$2`, [orderId, unit.object_id]);
    expect(saved.rows).toEqual([{ id, activity_id: unit.activity_id, serial_number: unit.serial_number, bap: bap.id }]);
  });

  it('8. Re-batching skips already-running Unit 1 and assigns remaining units cleanly', async () => {
    const res = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(marketingToken))
      .send({
        objectIds: unitIds,
        plannedDate: '2027-01-14',
        confirmationStatus: 'CONFIRMED',
        inspectorIds: [inspA.id]
      })
      .expect(200);

    expect(res.body.skippedCount).toBe(3);
    expect(res.body.updatedCount).toBe(5 - res.body.skippedCount);
  });

  it('keeps untouched automatic drafts reschedulable and fills their BAP with the field serial', async () => {
    const res = await request(app).post(`/api/v1/orders/${orderId}/activities/batch`)
      .set(auth(marketingToken)).send({ objectIds: unitIds, plannedDate: '2027-01-15',
        confirmationStatus: 'CONFIRMED', inspectorIds: [inspA.id] }).expect(200);
    expect(res.body.updatedCount).toBe(2);
    const activity = res.body.activities.find(a => !a.field_work_started && a.bap_id);
    expect(activity).toBeTruthy();
    await request(app).post('/api/v1/inspections/start').set(auth(inspAToken))
      .send({ activityId: activity.id }).expect(r => expect([200, 201]).toContain(r.status));
    await request(app).put(`/api/v1/inspections/${activity.inspection_id}/draft`).set(auth(inspAToken))
      .send({ generalData: { serial_number: 'ACTUAL-004' } }).expect(200);
    const detail = await request(app).get(`/api/v1/bap/${activity.bap_id}`).set(auth(inspAToken)).expect(200);
    expect(detail.body.bap.serial_number).toBe('ACTUAL-004');
  });

  it('accepts only one concurrent registration of the same physical serial on two team units', async () => {
    const units = (await query('SELECT id FROM inspections WHERE order_id=$1 ORDER BY id LIMIT 2', [orderId])).rows;
    const requests = await Promise.all(units.map(async ({id}) => {
      const { rows: [inspection] } = await query('SELECT inspector_id FROM inspections WHERE id=$1', [id]);
      return request(app).put(`/api/v1/inspections/${id}/draft`)
        .set(auth(inspection.inspector_id === inspA.id ? inspAToken : inspBToken))
        .send({ generalData: { serial_number: 'TEAM-CONCURRENT' } });
    }));
    expect(requests.map(r => r.status).sort()).toEqual([200, 409]);
    expect(requests.find(r => r.status === 409).body.error.code).toBe('DUPLICATE_UNIT_SERIAL');
  });

  it('9. Blank serialNumber stores "-" across multiple units without SN-PO placeholder while real SN stays unique', async () => {
    const blankRes = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO',
        poNumber: `PO-BLANK-SN-${stamp}`,
        inspectionTypeCode: 'BERKALA',
        serviceType: 'PEMERIKSAAN_BERKALA',
        clientId,
        locationId,
        contactId,
        units: [{ categoryId: 1, name: 'APAR CO2', serialNumber: '', quantity: 3 }]
      })
      .expect(201);

    const blankOrderId = blankRes.body.order.id;
    try {
      const det = await request(app)
        .get(`/api/v1/orders/${blankOrderId}`)
        .set(auth(marketingToken))
        .expect(200);
      expect(det.body.objects).toHaveLength(3);
      expect(det.body.objects.every((o) => o.serial_number === '-')).toBe(true);
      expect(new Set(det.body.objects.map((o) => o.id)).size).toBe(3);

      // Real serial number uniqueness stays enforced on /objects
      const realSn = `REAL-SN-${stamp}`;
      const firstObj = await request(app)
        .post('/api/v1/objects')
        .set(auth(marketingToken))
        .send({ clientId, categoryId: 1, name: 'Unit Unik', serialNumber: realSn })
        .expect(201);

      await request(app)
        .post('/api/v1/objects')
        .set(auth(marketingToken))
        .send({ clientId, categoryId: 1, name: 'Unit Duplikat', serialNumber: realSn })
        .expect(409);

      // Blank/dash serial numbers are allowed multiple times on /objects too
      const blankObj1 = await request(app)
        .post('/api/v1/objects')
        .set(auth(marketingToken))
        .send({ clientId, categoryId: 1, name: 'Unit Tanpa SN 1', serialNumber: '' })
        .expect(201);
      expect(blankObj1.body.object.serial_number).toBe('-');

      const blankObj2 = await request(app)
        .post('/api/v1/objects')
        .set(auth(marketingToken))
        .send({ clientId, categoryId: 1, name: 'Unit Tanpa SN 2', serialNumber: '-' })
        .expect(201);
      expect(blankObj2.body.object.serial_number).toBe('-');

      await query('DELETE FROM test_objects WHERE id = ANY($1::uuid[])', [
        [firstObj.body.object.id, blankObj1.body.object.id, blankObj2.body.object.id]
      ]);
    } finally {
      await query('DELETE FROM bap_documents WHERE order_id = $1', [blankOrderId]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE inspection_id IN (SELECT id FROM inspections WHERE order_id = $1)', [blankOrderId]).catch(() => {});
      await query('DELETE FROM inspections WHERE order_id = $1', [blankOrderId]).catch(() => {});
      await query('DELETE FROM inspection_activities WHERE order_id = $1', [blankOrderId]).catch(() => {});
      await query('DELETE FROM order_status_history WHERE order_id = $1', [blankOrderId]).catch(() => {});
      await query('DELETE FROM order_revisions WHERE order_id = $1', [blankOrderId]).catch(() => {});
      await query('DELETE FROM order_objects WHERE order_id = $1', [blankOrderId]).catch(() => {});
      await query('DELETE FROM orders WHERE id = $1', [blankOrderId]).catch(() => {});
    }
  });
});
