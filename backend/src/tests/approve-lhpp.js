import { expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';

export async function uploadLhppPreview(id, inspector) {
  const url = '/api/v1/lhpp/' + id;
  const auth = 'Bearer ' + inspector;
  const preview = await request(app).get(url + '/pdf').set('Authorization', auth).expect(200);
  await request(app).post(url + '/document').set('Authorization', auth)
    .attach('file', preview.body, 'laporan.pdf').expect(201);
}

// Jalankan proses resmi dengan berkas PDF hasil pratinjau dari data uji.
export async function approveLhpp(id, admin) {
  const url = '/api/v1/lhpp/' + id;
  const call = (method, path, token) => request(app)[method](url + path).set('Authorization', 'Bearer ' + token);
  const blocked = await call('post', '/finalize', admin).send({});
  expect(blocked.status).toBe(409);
  const { body: { lhpp } } = await call('get', '', admin).expect(200);
  const session = sub => jwt.sign({ sub }, env.jwtSecret, { expiresIn: '5m' });
  const inspector = session(lhpp.inspector_id);
  expect(lhpp.inspected_at).toBeTruthy();
  if (lhpp.status !== 'MENUNGGU_REVIEW_ADMIN') {
    await uploadLhppPreview(id, inspector);
    await call('post', '/submit-to-admin', inspector).send({}).expect(200);
  }
  const eligible = await request(app).get('/api/v1/lhpp/eligible-ak3?lhppId=' + id)
    .set('Authorization', 'Bearer ' + admin).expect(200);
  let specialist = eligible.body.items.find(u => u.id !== lhpp.inspector_id);
  if (!specialist) {
    const { rows } = await query(
      `INSERT INTO users (full_name,email,password_hash,role,is_active)
       VALUES ('Spesialis Uji', $1, 'disabled', 'AHLI_K3', true) RETURNING id`, [id + '@example.invalid']);
    specialist = rows[0];
    await query('INSERT INTO inspectors (user_id) VALUES ($1)', [specialist.id]);
    await query(`INSERT INTO inspector_competencies (inspector_id, category_id, certificate_no, valid_from, valid_until)
      VALUES ($1,$2,$3,CURRENT_DATE-1,CURRENT_DATE+30)`, [specialist.id, eligible.body.categoryId, 'QA-' + id]);
  }
  await call('post', '/admin-review', admin)
    .send({ decision: 'APPROVE', specialistAk3Id: specialist.id }).expect(200);
  const result = await call('post', '/ak3-approve', session(specialist.id)).send({}).expect(200);
  expect(result.body.lhpp.ak3_approved_by).toBe(specialist.id);
  const { rows } = await query('SELECT * FROM bap_documents WHERE order_id=$1 AND object_id=$2', [lhpp.order_id, lhpp.object_id]);
  expect(rows).toHaveLength(1);
  return { status: result.status, body: { ...result.body, bap: rows[0] } };
}
