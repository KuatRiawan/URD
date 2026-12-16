export function documentFilename(type, context, extension) {
  const number = type === 'LHPP' ? context.lhpp_no : context.bap_no;
  const identity = context.batch
    ? context.po_number || context.order_no || context.id
    : number || `Draf-${String(context.id).slice(0, 8)}`;
  const clean = (value, limit) => String(value ?? '')
    .normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-')
    .slice(0, limit).replace(/^-+|-+$/g, '');
  return [
    type, context.batch ? 'Gabungan' : '', clean(context.client_name, 45),
    clean(context.object_name, 55), clean(identity, 70)
  ].filter(Boolean).join('_') + '.' + extension;
}
