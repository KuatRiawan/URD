import crypto from 'node:crypto';
import { query } from '../database/pool.js';

export const DEFAULT_CALIBRATION_TOOLS = [
  {
    code: 'UTM-NDT-01',
    name: 'Ultrasonic Thickness Gauge Digital',
    brand: 'Olympus 38DL PLUS',
    serialNo: 'OL-38DL-99281',
    category: 'PUBT / PAA',
    certNo: 'KAL-2026-0081/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - PT Sucofindo',
    calibratedAt: '2026-01-14',
    validUntil: '2027-01-14'
  },
  {
    code: 'IR-THERM-02',
    name: 'Infrared Thermal Imager Camera',
    brand: 'Fluke Ti480 PRO',
    serialNo: 'FLK-480-77120',
    category: 'ILP / PTP',
    certNo: 'KAL-2026-0112/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - Balai Metrologi',
    calibratedAt: '2026-02-20',
    validUntil: '2027-02-20'
  },
  {
    code: 'EARTH-TEST-03',
    name: 'Digital Earth Ground Clamp Tester',
    brand: 'Kyoritsu 4200',
    serialNo: 'KYO-4200-3319',
    category: 'ILP',
    certNo: 'KAL-2025-0944/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - PT Kalibrasi Presisi',
    calibratedAt: '2025-11-30',
    validUntil: '2026-11-30'
  },
  {
    code: 'SOUND-LUX-04',
    name: 'Integrating Sound Level & Lux Meter',
    brand: 'Rion NL-52 / Lutron',
    serialNo: 'RN-NL52-5501',
    category: 'LTK',
    certNo: 'KAL-2026-0205/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - Balai Hiperkes',
    calibratedAt: '2026-03-10',
    validUntil: '2027-03-10'
  },
  {
    code: 'PITOT-FLOW-05',
    name: 'Hydrant Pitot Pressure & Flow Gauge',
    brand: 'DwyerInstruments',
    serialNo: 'DWY-PT-1180',
    category: 'IPK',
    certNo: 'KAL-2026-0150/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - PT Sucofindo',
    calibratedAt: '2026-01-25',
    validUntil: '2027-01-25'
  },
  {
    code: 'TACH-LASER-06',
    name: 'Digital Laser Tachometer & Vibration Meter',
    brand: 'Hioki FT3406 / Lutron VB-8206SD',
    serialNo: 'HIO-3406-8842',
    category: 'EES / PTP / PAA',
    certNo: 'KAL-2025-1012/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - Balai Metrologi',
    calibratedAt: '2025-12-18',
    validUntil: '2026-12-18'
  }
];

function resolveCalibrationStage(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined || daysRemaining > 90) return null;
  if (daysRemaining <= 0) return 'H0';
  if (daysRemaining <= 14) return 'H14';
  if (daysRemaining <= 30) return 'H30';
  if (daysRemaining <= 60) return 'H60';
  return 'H90';
}

export function enrichCalibrationTool(tool, now = new Date()) {
  const validUntilDate = tool.validUntil ? new Date(tool.validUntil) : null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  let daysRemaining = null;
  let validityStatus = 'VALID';

  if (validUntilDate && !Number.isNaN(validUntilDate.getTime())) {
    daysRemaining = Math.ceil((validUntilDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (daysRemaining < 0) {
      validityStatus = 'EXPIRED';
    } else if (daysRemaining <= 30) {
      validityStatus = 'EXPIRING_SOON';
    }
  }

  return {
    ...tool,
    daysRemaining,
    validityStatus,
    stage: resolveCalibrationStage(daysRemaining)
  };
}

export async function getStoredCalibrationTools(db = null) {
  const runner = db?.query ? db.query.bind(db) : query;
  const { rows } = await runner(`SELECT value FROM system_settings WHERE key = 'calibration_tools'`);
  if (rows[0]?.value?.items && Array.isArray(rows[0].value.items)) {
    return rows[0].value.items;
  }
  return [...DEFAULT_CALIBRATION_TOOLS];
}

export async function getCalibrationTools(db = null, now = new Date()) {
  const items = await getStoredCalibrationTools(db);
  return items
    .map((tool) => enrichCalibrationTool(tool, now))
    .sort((a, b) => {
      if (a.daysRemaining === null && b.daysRemaining === null) return 0;
      if (a.daysRemaining === null) return 1;
      if (b.daysRemaining === null) return -1;
      return a.daysRemaining - b.daysRemaining;
    });
}

export function summarizeCalibrationTools(tools = []) {
  const list = Array.isArray(tools) ? tools : [];
  let expired = 0;
  let expiring30d = 0;
  let expiring90d = 0;
  let valid = 0;

  for (const tool of list) {
    const days = tool.daysRemaining;
    if (days === null || days === undefined) {
      valid += 1;
    } else if (days < 0) {
      expired += 1;
    } else if (days <= 30) {
      expiring30d += 1;
      expiring90d += 1;
    } else if (days <= 90) {
      expiring90d += 1;
      valid += 1;
    } else {
      valid += 1;
    }
  }

  return {
    total: list.length,
    expired,
    expiring30d,
    expiring90d,
    valid,
    needsAttention: expired + expiring30d
  };
}

export function calibrationDispatchUuid(code, validUntil) {
  const seed = `KALIBRASI|${String(code || '').trim().toUpperCase()}|${String(validUntil || '').trim()}`;
  const hex = crypto.createHash('sha256').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
