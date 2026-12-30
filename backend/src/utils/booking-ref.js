export function formatBookingRef(poNumber, orderNo) {
  const po = String(poNumber || '').trim();
  const ord = String(orderNo || '').trim();
  if (po && ord && po.toLowerCase() !== ord.toLowerCase()) {
    return `${po} / ${ord}`;
  }
  return po || ord || '-';
}
