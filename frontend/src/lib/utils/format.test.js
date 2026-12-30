import { describe, expect, it } from 'vitest';
import { formatBookingRef } from './format.js';

describe('formatBookingRef', () => {
  it('joins PO number and Booking number with slash when both exist and differ', () => {
    expect(formatBookingRef('PO-TEST-001', 'ORD/202612/0014')).toBe('PO-TEST-001 / ORD/202612/0014');
  });

  it('returns Booking number directly when PO number is empty or null', () => {
    expect(formatBookingRef('', 'ORD/202612/0014')).toBe('ORD/202612/0014');
    expect(formatBookingRef(null, 'ORD/202612/0014')).toBe('ORD/202612/0014');
    expect(formatBookingRef('   ', 'ORD/202612/0014')).toBe('ORD/202612/0014');
  });

  it('does not duplicate identical values and handles empty inputs', () => {
    expect(formatBookingRef('ORD/202612/0014', 'ORD/202612/0014')).toBe('ORD/202612/0014');
    expect(formatBookingRef('', '')).toBe('-');
  });
});
