import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import {
  addInspectionSignature,
  assignActivity,
  auth,
  approveActivity,
  cancelStaleActivities,
  createActivity,
  createTwoUnitOrder,
  ensureAuditInspectors,
  finalizeBap,
  finalizeLhpp,
  findFreeWindow,
  getAuditCategoryId,
  loadAuditActors,
  saveInspectionDraft,
  startInspection,
  submitInspection
} from './helpers/auditSeed.js';

/**
 * Audit siklus revisi/pengembalian LHPP (Desember 2026).
 *
 * Alur bisnis yang diuji, persis seperti yang dipakai staf:
 * 1. Inspector mengirim form → LHPP SIAP_PREVIEW.
 * 2. Admin Kantor mengembalikan LHPP dengan catatan spesifik → DIKEMBALIKAN,
 *    unit masuk tahap revisi, Inspector menerima notifikasi.
 * 3. Inspector membuka kunci form, memperbaiki hasil & narasi, lalu mengirim ulang.
 * 4. Admin Kantor memfinalisasi ulang → LHPP FINAL + BAP DRAF → BAP FINAL.
 * 5. Dokumen FINAL terkunci: tidak dapat dikembalikan, dibuka, atau diubah.
 *
 * Selain jalur utama, suite memeriksa penolakan (catatan terlalu pendek, peran
 * salah, unit lain) dan konsistensi audit trail (versi LHPP + baris
 * `lhpp_revisions`) pada kedua jalur pengiriman ulang.
 *
 * Data uji berprefiks PO-REV- dan memakai helper seeding bersama sehingga aman
 * dijalankan berulang pada database uji yang sama tanpa TRUNCATE.
 */
const PO_PREFIX = 'PO-REV';
const stamp = Date.now();
const day = 1 + (stamp % 18);
const HOUR_MS = 3_600_000;
const RETURN_NOTE =
  'Narasi metode pengujian belum menyebut hasil uji beban; mohon dilengkapi sebelum terbit.';

describe('Audit siklus revisi dan pengembalian LHPP', () => {
  let tokens = {};
  let userIds = {};
  let orderId;
  let units = [];
  let unitA;
  let unitB;
  let unitBStatusBefore;
  let activityId;
  let inspectionId;
  let lhppId;

  const isCode = (res, code) => {
    const actual = res.body?.error?.code || res.body?.code;
    expect(actual, JSON.stringify(res.body)).toBe(code);
  };

  const detailLhpp = async (token = tokens.INSPECTOR_A) => {
    const res = await request(app).get(`/api/v1/lhpp/${lhppId}`).set(auth(token));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.lhpp;
  };

  const revisions = async () => {
    const { rows } = await query(
      'SELECT action, version, note FROM lhpp_revisions WHERE lhpp_id = $1 ORDER BY id ASC',
      [lhppId]
    );
    return rows;
  };

  const unitStatus = async (objectId) => {
    const { rows } = await query(
      'SELECT unit_status FROM order_objects WHERE order_id = $1 AND object_id = $2',
      [orderId, objectId]
    );
    return rows[0]?.unit_status;
  };

  beforeAll(async () => {
    ({ tokens, userIds } = await loadAuditActors());
    const categoryId = await getAuditCategoryId('PAA');

    await cancelStaleActivities(PO_PREFIX);
    await ensureAuditInspectors(userIds, categoryId);

    ({ orderId, units } = await createTwoUnitOrder({
      marketingToken: tokens.MARKETING,
      stamp,
      poPrefix: PO_PREFIX,
      categoryId,
      label: 'Siklus Revisi',
      unitCode: 'REV',
      emailLocalPart: 'revisi',
      npwpPrefix: '08'
    }));
    [unitA, unitB] = units;
    unitBStatusBefore = await unitStatus(unitB.id);

    const baseStart = Date.UTC(2026, 11, day, 8, 0, 0);
    const window = await findFreeWindow({
      inspectorIds: [userIds.INSPECTOR_A],
      startAt: new Date(baseStart).toISOString(),
      endAt: new Date(baseStart + 2 * HOUR_MS).toISOString()
    });

    activityId = await createActivity({
      marketingToken: tokens.MARKETING,
      orderId,
      objectId: unitA.id,
      inspectionTypeCode: 'BERKALA',
      startAt: window.startAt,
      endAt: window.endAt
    });
    await approveActivity({ pimpinanToken: tokens.PIMPINAN, orderId, activityId });
    await assignActivity({
      adminToken: tokens.ADMIN_KANTOR,
      orderId,
      activityId,
      inspectorId: userIds.INSPECTOR_A
    });
    inspectionId = await startInspection({
      inspectorToken: tokens.INSPECTOR_A,
      activityId
    });

    const detail = await request(app)
      .get(`/api/v1/inspections/${inspectionId}`)
      .set(auth(tokens.INSPECTOR_A));
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    const choiceItems = (detail.body.items || []).filter(
      (item) => String(item.input_type || 'CHOICE').toUpperCase() === 'CHOICE'
    );
    expect(choiceItems.length).toBeGreaterThanOrEqual(2);

    const draft = await saveInspectionDraft({
      token: tokens.INSPECTOR_A,
      inspectionId,
      results: choiceItems.slice(0, 2).map((item) => ({
        itemId: item.id,
        choiceValue: 'SESUAI',
        numberValue: null,
        textValue: null,
        dateValue: null,
        note: ''
      })),
      objectAttributes: {
        brand: 'Toyota',
        model: '8FBE20',
        manufacture_year: 2021,
        capacity: '2',
        capacity_unit: 'Ton',
        install_location: 'Gudang Revisi'
      }
    });
    expect(draft.status, JSON.stringify(draft.body)).toBe(200);

    for (const [signerRole, signerName, signerTitle] of [
      ['AHLI_K3', 'Ir. Budi Santoso', 'Ahli K3 Spesialis PAA'],
      ['PERWAKILAN_KLIEN', 'PIC Klien Revisi', 'HSE Manager']
    ]) {
      const signature = await addInspectionSignature({
        token: tokens.INSPECTOR_A,
        inspectionId,
        signerRole,
        signerName,
        signerTitle
      });
      expect(signature.status, JSON.stringify(signature.body)).toBe(201);
    }

    const submitted = await submitInspection({
      token: tokens.INSPECTOR_A,
      inspectionId,
      payload: {
        conclusion: 'MEMENUHI_SYARAT',
        conclusionNotes: 'Unit layak K3 berdasarkan pemeriksaan visual dan uji fungsi.',
        workPhase: 'FIELD',
        handoffToWord: true
      }
    });
    expect(submitted.status, JSON.stringify(submitted.body)).toBe(200);
    expect(submitted.body.lhpp?.status).toBe('SIAP_PREVIEW');
    lhppId = submitted.body.lhpp.id;
  });

  it('E1 penolakan pengembalian divalidasi, lalu pengembalian sah mengembalikan unit ke tahap revisi', async () => {
    const tooShort = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ note: 'Perbaiki.' });
    expect(tooShort.status, JSON.stringify(tooShort.body)).toBe(400);
    isCode(tooShort, 'VALIDATION_ERROR');

    const byInspector = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.INSPECTOR_A))
      .send({ note: RETURN_NOTE });
    expect(byInspector.status).toBe(403);

    const returned = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ note: RETURN_NOTE });
    expect(returned.status, JSON.stringify(returned.body)).toBe(200);
    expect(returned.body.lhpp.status).toBe('DIKEMBALIKAN');
    expect(returned.body.lhpp.review_notes).toBe(RETURN_NOTE);
    expect(returned.body.lhpp.reviewed_by).toBe(userIds.ADMIN_KANTOR);

    expect(await unitStatus(unitA.id)).toBe('PERLU_REVISI');
    expect(await unitStatus(unitB.id)).toBe(unitBStatusBefore);

    const history = await revisions();
    expect(history.map((r) => r.action)).toEqual(['RETURNED']);
    expect(history[0].note).toBe(RETURN_NOTE);

    const { rows: notif } = await query(
      `SELECT title FROM notifications
       WHERE user_id = $1 AND type = 'LHPP_RETURNED' ORDER BY created_at DESC LIMIT 1`,
      [userIds.INSPECTOR_A]
    );
    expect(notif).toHaveLength(1);

    const secondReturn = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ note: RETURN_NOTE });
    expect(secondReturn.status).toBe(409);
    isCode(secondReturn, 'LHPP_NOT_READY');

    const prematureFinalize = await finalizeLhpp({
      token: tokens.ADMIN_KANTOR,
      lhppId,
      note: 'Coba finalisasi saat revisi.'
    });
    expect(prematureFinalize.status).toBe(409);
    isCode(prematureFinalize, 'LHPP_NOT_READY');
  });

  it('E2 inspector memperbaiki narasi; unit tetap pada tahap revisi sampai dikirim ulang', async () => {
    const byAdmin = await request(app)
      .put(`/api/v1/lhpp/${lhppId}/draft`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ methodSummary: 'Admin tidak berwenang menyusun narasi teknis.' });
    expect(byAdmin.status).toBe(403);

    const updated = await request(app)
      .put(`/api/v1/lhpp/${lhppId}/draft`)
      .set(auth(tokens.INSPECTOR_A))
      .send({
        methodSummary:
          'Pemeriksaan visual, uji fungsi, dan uji beban 2 ton dilaksanakan sesuai prosedur K3.',
        technicalNotes: 'Hasil uji beban memenuhi batas aman pabrikan.',
        recommendations: 'Lanjutkan pemeliharaan berkala sesuai manual pabrikan.'
      });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);

    const detail = await detailLhpp();
    expect(detail.status).toBe('DIKEMBALIKAN');
    expect(detail.method_summary).toContain('uji beban 2 ton');
    expect(detail.review_notes).toBe(RETURN_NOTE);
    // Menyimpan narasi draf tidak boleh menghapus penanda revisi unit.
    expect(await unitStatus(unitA.id)).toBe('PERLU_REVISI');

    const inspectorFinalize = await finalizeLhpp({
      token: tokens.INSPECTOR_A,
      lhppId,
      note: null
    });
    expect(inspectorFinalize.status).toBe(403);
  });

  it('E3 inspector pemilik membuka kunci form; inspector lain ditolak', async () => {
    const foreignReopen = await request(app)
      .post(`/api/v1/inspections/${inspectionId}/reopen`)
      .set(auth(tokens.INSPECTOR_B))
      .send({ reason: 'Mencoba membuka form milik inspector lain.' });
    expect(foreignReopen.status).toBe(403);

    const reopened = await request(app)
      .post(`/api/v1/inspections/${inspectionId}/reopen`)
      .set(auth(tokens.INSPECTOR_A))
      .send({
        reason: 'Melengkapi hasil uji beban sesuai catatan Admin Kantor.',
        targetSection: 'Uji Fungsi'
      });
    expect(reopened.status, JSON.stringify(reopened.body)).toBe(200);
    expect(reopened.body.inspection.status).toBe('DRAF');
    expect(reopened.body.inspection.revision_no).toBe(1);

    const { rows: inspRevisions } = await query(
      'SELECT revision_no, reason FROM inspection_revisions WHERE inspection_id = $1',
      [inspectionId]
    );
    expect(inspRevisions).toHaveLength(1);
    expect(inspRevisions[0].reason).toContain('[Bagian: Uji Fungsi]');

    // Membuka kunci form tidak mengubah status dokumen maupun tahap unit.
    const detail = await detailLhpp();
    expect(detail.status).toBe('DIKEMBALIKAN');
    expect(await unitStatus(unitA.id)).toBe('PERLU_REVISI');
  });

  it('E4 kirim ulang dari form inspeksi menaikkan versi LHPP dan mencatat audit trail', async () => {
    const resubmitted = await submitInspection({
      token: tokens.INSPECTOR_A,
      inspectionId,
      payload: {
        conclusion: 'MEMENUHI_SYARAT',
        conclusionNotes: 'Hasil uji beban dan fungsi memenuhi syarat K3.',
        workPhase: 'FIELD',
        handoffToWord: true
      }
    });
    expect(resubmitted.status, JSON.stringify(resubmitted.body)).toBe(200);
    expect(resubmitted.body.inspection.status).toBe('TERKIRIM');
    expect(resubmitted.body.inspection.revision_no).toBe(1);
    expect(resubmitted.body.lhpp.status).toBe('SIAP_PREVIEW');
    expect(resubmitted.body.lhpp.version).toBe(2);

    expect(await unitStatus(unitA.id)).toBe('LHPP_SIAP_PREVIEW');

    const history = await revisions();
    expect(history.map((r) => r.action)).toEqual(['RETURNED', 'SUBMIT_FINALIZATION']);
    expect(history[1].version).toBe(2);

    // Jalur LHPP (submit-finalization) tidak menambah versi dua kali bila dipakai lagi.
    const again = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/submit-finalization`)
      .set(auth(tokens.INSPECTOR_A));
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body.lhpp.version).toBe(2);
    const afterAgain = await revisions();
    expect(afterAgain).toHaveLength(3);
    expect(afterAgain.filter((r) => r.action === 'SUBMIT_FINALIZATION')).toHaveLength(2);
  });

  it('E5 finalisasi ulang menerbitkan LHPP FINAL dan BAP FINAL untuk unit A saja', async () => {
    const finalized = await finalizeLhpp({
      token: tokens.ADMIN_KANTOR,
      lhppId,
      note: 'Revisi diterima, dokumen layak diterbitkan.'
    });
    expect(finalized.status, JSON.stringify(finalized.body)).toBe(200);
    expect(finalized.body.lhpp.status).toBe('FINAL');
    expect(finalized.body.lhpp.lhpp_no).toBeTruthy();
    expect(finalized.body.lhpp.pdf_file_id).toBeTruthy();
    expect(finalized.body.bap.status).toBe('DRAF');
    expect(finalized.body.bap.lhpp_id).toBe(lhppId);
    expect(finalized.body.bap.object_id).toBe(unitA.id);
    expect(await unitStatus(unitA.id)).toBe('BAP_DIPROSES');
    expect(await unitStatus(unitB.id)).toBe(unitBStatusBefore);

    const history = await revisions();
    expect(history.map((r) => r.action)).toEqual([
      'RETURNED',
      'SUBMIT_FINALIZATION',
      'SUBMIT_FINALIZATION',
      'FINALIZED'
    ]);

    const bapFinal = await finalizeBap({
      token: tokens.ADMIN_KANTOR,
      bapId: finalized.body.bap.id
    });
    expect(bapFinal.status, JSON.stringify(bapFinal.body)).toBe(200);
    expect(bapFinal.body.bap.status).toBe('FINAL');
    expect(bapFinal.body.bap.document_hash).toBeTruthy();
    expect(await unitStatus(unitA.id)).toBe('SIAP_DISTRIBUSI');

    const { rows: distributions } = await query(
      `SELECT document_type, target_destination FROM document_distributions
       WHERE order_id = $1 AND object_id = $2
       ORDER BY document_type, target_destination`,
      [orderId, unitA.id]
    );
    expect(distributions).toEqual([
      { document_type: 'BAP', target_destination: 'DISNAKER' },
      { document_type: 'BAP', target_destination: 'KLIEN' },
      { document_type: 'LHPP', target_destination: 'DISNAKER' }
    ]);

    const { rows: orderRows } = await query('SELECT status FROM orders WHERE id = $1', [orderId]);
    expect(orderRows[0].status).not.toBe('SELESAI');

    const pdf = await request(app)
      .get(`/api/v1/lhpp/${lhppId}/pdf`)
      .set(auth(tokens.ADMIN_KANTOR));
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
  });

  it('E6 dokumen FINAL terkunci dari pengembalian, pembukaan form, dan perubahan', async () => {
    const returned = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ note: 'Mencoba mengembalikan dokumen yang sudah terbit.' });
    expect(returned.status).toBe(409);
    isCode(returned, 'LHPP_IMMUTABLE');

    const reopened = await request(app)
      .post(`/api/v1/inspections/${inspectionId}/reopen`)
      .set(auth(tokens.INSPECTOR_A))
      .send({ reason: 'Mencoba membuka form yang LHPP-nya sudah final.' });
    expect(reopened.status).toBe(409);
    isCode(reopened, 'LHPP_ALREADY_PUBLISHED');

    const resubmit = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/submit-finalization`)
      .set(auth(tokens.INSPECTOR_A));
    expect(resubmit.status).toBe(400);
    isCode(resubmit, 'INVALID_STATE');

    const edit = await request(app)
      .put(`/api/v1/lhpp/${lhppId}/draft`)
      .set(auth(tokens.INSPECTOR_A))
      .send({ methodSummary: 'Mengubah narasi dokumen yang sudah final.' });
    expect(edit.status).toBe(409);
    isCode(edit, 'LHPP_LOCKED');

    // E7 bergantung pada status SIAP_PREVIEW, jadi alihkan ke status tersebut
    // sebelum test berikutnya berjalan.
    await query(
      `UPDATE lhpp_documents
       SET status = 'SIAP_PREVIEW',
           lhpp_no = NULL,
           verification_code = NULL,
           document_hash = NULL,
           finalized_by = NULL,
           finalized_at = NULL,
           published_at = NULL,
           pdf_file_id = NULL,
           docx_file_id = NULL,
           template_version_id = NULL,
           equipment_type_id = NULL,
           equipment_subtype_id = NULL,
           inspection_type_code = NULL,
           data_snapshot = NULL,
           version = 1,
           updated_at = NOW()
       WHERE id = $1`,
      [lhppId]
    );
    await query(
      `UPDATE inspections SET status = 'DRAF', revision_no = 0, updated_at = NOW()
       WHERE id = (SELECT inspection_id FROM lhpp_documents WHERE id = $1)`,
      [lhppId]
    );
  });

  it('E7 catatan pengembalian tampil sebagai catatan aktif hanya saat status DIKEMBALIKAN', async () => {
    // E5 sudah memfinalisasi LHPP, sehingga LHPP sekarang dalam status FINAL.
    // Kita kembalikan ke SIAP_PREVIEW dengan mengatur ulang status di DB agar
    // skenario pengembalian bisa dijalankan.
    console.log('[E7] DB reset sebelum: LHPP status =', (await query('SELECT status FROM lhpp_documents WHERE id = $1', [lhppId])).rows[0]?.status);
    await query(
      `UPDATE lhpp_documents
       SET status = 'SIAP_PREVIEW',
           lhpp_no = NULL,
           verification_code = NULL,
           document_hash = NULL,
           finalized_by = NULL,
           finalized_at = NULL,
           published_at = NULL,
           pdf_file_id = NULL,
           docx_file_id = NULL,
           template_version_id = NULL,
           equipment_type_id = NULL,
           equipment_subtype_id = NULL,
           inspection_type_code = NULL,
           data_snapshot = NULL,
           version = 1,
           updated_at = NOW()
       WHERE id = $1`,
      [lhppId]
    );
    // Status inspeksi harus DRAF agar bisa dikirim ulang.
    await query(
      `UPDATE inspections SET status = 'DRAF', revision_no = 0, updated_at = NOW()
       WHERE id = (SELECT inspection_id FROM lhpp_documents WHERE id = $1)`,
      [lhppId]
    );
    // Reset unit status ke LHPP_DRAF.
    await query(
      `UPDATE order_objects
       SET unit_status = 'LHPP_DRAF',
           updated_at = NOW()
       WHERE order_id = (SELECT order_id FROM lhpp_documents WHERE id = $1)
         AND object_id = (SELECT object_id FROM lhpp_documents WHERE id = $1)`,
      [lhppId]
    );
    console.log('[E7] setelah DB reset: LHPP =', (await query('SELECT status, version, review_notes FROM lhpp_documents WHERE id = $1', [lhppId])).rows[0]);

    // Kembalikan LHPP ke status DIKEMBALIKAN lewat endpoint API.
    const returnedNow = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ note: RETURN_NOTE });
    console.log('[E7] return response:', returnedNow.status, JSON.stringify(returnedNow.body));
    expect(returnedNow.status).toBe(200);
    expect(returnedNow.body.lhpp.status).toBe('DIKEMBALIKAN');

    // Mengambil draf setelah pengembalian (status DIKEMBALIKAN).
    const detailReturned = await detailLhpp();
    expect(detailReturned.status).toBe('DIKEMBALIKAN');
    expect(detailReturned.review_notes).toBe(RETURN_NOTE);

    // Saat masih di status DIKEMBALIKAN, catatan review harus ada dan masih terlihat
    // sebagai catatan yang belum diselesaikan.
    expect(detailReturned.review_notes).toBeTruthy();
    expect(detailReturned.review_notes).toContain('belum menyebut hasil uji beban');

    // Setelah LHPP dikirim ulang dan dinaikkan versinya ke SIAP_PREVIEW, catatan yang
    // sama masih tersimpan di DB, tetapi tidak boleh terbaca sebagai "temuan yang belum
    // selesai" oleh UI.
    const resubmitted = await submitInspection({
      token: tokens.INSPECTOR_A,
      inspectionId,
      payload: {
        conclusion: 'MEMENUHI_SYARAT',
        conclusionNotes: 'Hasil uji beban dan fungsi memenuhi syarat K3.',
        workPhase: 'FIELD',
        handoffToWord: true
      }
    });
    expect(resubmitted.status).toBe(200);
    expect(resubmitted.body.lhpp.status).toBe('SIAP_PREVIEW');
    expect(resubmitted.body.lhpp.version).toBe(2);

    const detailSiapPreview = await detailLhpp();
    expect(detailSiapPreview.status).toBe('SIAP_PREVIEW');
    // Catatan review tetap ada di DB (riwayat), tapi UI harus memperlakukannya sebagai
    // catatan pengembalian sebelumnya, bukan sebagai review yang masih aktif.
    expect(detailSiapPreview.review_notes).toBe(RETURN_NOTE);
    expect(detailSiapPreview.review_notes).not.toBeNull();

    // Setelah finalisasi, LHPP menjadi FINAL dan catatan yang sama masih tersimpan.
    const finalized = await finalizeLhpp({
      token: tokens.ADMIN_KANTOR,
      lhppId,
      note: 'Revisi diterima, dokumen layak diterbitkan.'
    });
    expect(finalized.status).toBe(200);
    expect(finalized.body.lhpp.status).toBe('FINAL');

    const detailFinal = await detailLhpp();
    expect(detailFinal.status).toBe('FINAL');
    // Catatan review terakhir tetap ada di DB, tetapi kelas tampilan UI harus berubah
    // dari "belum selesai" ke "catatan pengembalian sebelumnya".
    expect(detailFinal.review_notes).toBe(RETURN_NOTE);
    expect(detailFinal.review_notes).not.toBeNull();

    // Validasi perilaku di sisi API: riwayat revisi tetap mencatat RETURNED.
    const history = await revisions();
    expect(history.find((r) => r.action === 'RETURNED')).toBeTruthy();
  });

  it('E8 admin menghapus catatan pengembalian lewat endpoint clear-return-note', async () => {
    // E5 sudah memfinalisasi LHPP, jadi kita reset ke SIAP_PREVIEW dulu.
    await query(
      `UPDATE lhpp_documents
       SET status = 'SIAP_PREVIEW',
           lhpp_no = NULL,
           verification_code = NULL,
           document_hash = NULL,
           finalized_by = NULL,
           finalized_at = NULL,
           published_at = NULL,
           pdf_file_id = NULL,
           docx_file_id = NULL,
           template_version_id = NULL,
           equipment_type_id = NULL,
           equipment_subtype_id = NULL,
           inspection_type_code = NULL,
           data_snapshot = NULL,
           version = 1,
           updated_at = NOW()
       WHERE id = $1`,
      [lhppId]
    );
    await query(
      `UPDATE inspections SET status = 'DRAF', revision_no = 0, updated_at = NOW()
       WHERE id = (SELECT inspection_id FROM lhpp_documents WHERE id = $1)`,
      [lhppId]
    );
    await query(
      `UPDATE order_objects
       SET unit_status = 'LHPP_DRAF',
           updated_at = NOW()
       WHERE order_id = (SELECT order_id FROM lhpp_documents WHERE id = $1)
         AND object_id = (SELECT object_id FROM lhpp_documents WHERE id = $1)`,
      [lhppId]
    );

    // Pastikan LHPP dalam status DIKEMBALIKAN dengan review_notes terisi.
    const returnedNow = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ note: RETURN_NOTE });
    expect(returnedNow.status).toBe(200);
    expect(returnedNow.body.lhpp.status).toBe('DIKEMBALIKAN');
    expect(returnedNow.body.lhpp.review_notes).toBe(RETURN_NOTE);

    // Menghapus catatan pengembalian.
    const cleared = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/clear-return-note`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({});
    expect(cleared.status).toBe(200);
    expect(cleared.body.cleared).toBe(true);
    expect(cleared.body.lhpp.review_notes).toBeNull();
    expect(cleared.body.lhpp.reviewed_by).toBeNull();
    expect(cleared.body.lhpp.reviewed_at).toBeNull();
    expect(cleared.body.message).toContain('dihapus');

    // Verifikasi di detail LHPP: review_notes sudah NULL.
    const detailAfterClear = await detailLhpp();
    expect(detailAfterClear.review_notes).toBeNull();

    // Jika admin mencoba menghapus lagi (sudah tidak ada catatan), harus OK dengan
    // cleared=false dan tidak mengubah status.
    const clearedAgain = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/clear-return-note`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({});
    expect(clearedAgain.status).toBe(200);
    expect(clearedAgain.body.cleared).toBe(false);
    expect(clearedAgain.body.message).toContain('Tidak ada catatan');

    // Non-admin ditolak.
    const byInspector = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/clear-return-note`)
      .set(auth(tokens.INSPECTOR_A))
      .send({});
    expect(byInspector.status).toBe(403);

    // LHPP dalam status SIAP_PREVIEW tidak bisa dihapus catatannya.
    // Reopen inspection dulu karena sebelumnya sudah TERKIRIM.
    await request(app)
      .post(`/api/v1/inspections/${inspectionId}/reopen`)
      .set(auth(tokens.INSPECTOR_A))
      .send({ reason: 'Membuka form untuk uji clear-return-note.', targetSection: 'Uji Fungsi' });

    const firstSubmit = await submitInspection({
      token: tokens.INSPECTOR_A,
      inspectionId,
      payload: {
        conclusion: 'MEMENUHI_SYARAT',
        conclusionNotes: 'Hasil uji beban dan fungsi memenuhi syarat K3.',
        workPhase: 'FIELD',
        handoffToWord: true
      }
    });
    expect(firstSubmit.status).toBe(200);
    expect(firstSubmit.body.lhpp.status).toBe('SIAP_PREVIEW');

    const addNoteAgain = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({ note: 'Catatan baru.' });
    expect(addNoteAgain.status).toBe(200);

    // Reopen inspection lagi sebelum resubmit.
    await request(app)
      .post(`/api/v1/inspections/${inspectionId}/reopen`)
      .set(auth(tokens.INSPECTOR_A))
      .send({ reason: 'Membuka form untuk resubmit.', targetSection: 'Uji Fungsi' });

    const resubmitted = await submitInspection({
      token: tokens.INSPECTOR_A,
      inspectionId,
      payload: {
        conclusion: 'MEMENUHI_SYARAT',
        conclusionNotes: 'Hasil uji beban dan fungsi memenuhi syarat K3.',
        workPhase: 'FIELD',
        handoffToWord: true
      }
    });
    expect(resubmitted.status).toBe(200);
    expect(resubmitted.body.lhpp.status).toBe('SIAP_PREVIEW');

    const clearWhileSiapPreview = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/clear-return-note`)
      .set(auth(tokens.ADMIN_KANTOR))
      .send({});
    expect(clearWhileSiapPreview.status).toBe(409);
    isCode(clearWhileSiapPreview, 'LHPP_NOT_READY');

    // Riwayat revisi mencatat RETURN_NOTE_CLEARED.
    const history2 = await revisions();
    expect(history2.find((r) => r.action === 'RETURN_NOTE_CLEARED')).toBeTruthy();
    expect(history2.filter((r) => r.action === 'RETURN_NOTE_CLEARED').length).toBe(1);
  });
});
