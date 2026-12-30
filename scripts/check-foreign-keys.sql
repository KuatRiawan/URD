-- Pair child and parent columns by FK position, including multi-column keys.
DO $$
DECLARE r RECORD; cnt BIGINT; total BIGINT := 0;
BEGIN
  FOR r IN
    SELECT fk.conrelid::regclass AS child, fk.confrelid::regclass AS parent,
           fk.conname,
           string_agg(format('p.%I = c.%I', dst.attname, src.attname), ' AND ') AS matches,
           string_agg(format('c.%I IS NOT NULL', src.attname),
                      CASE WHEN fk.confmatchtype = 'f' THEN ' OR ' ELSE ' AND ' END) AS required
    FROM pg_constraint fk
    CROSS JOIN LATERAL unnest(fk.conkey, fk.confkey) AS pair(child_no, parent_no)
    JOIN pg_attribute src ON src.attrelid=fk.conrelid AND src.attnum=pair.child_no
    JOIN pg_attribute dst ON dst.attrelid=fk.confrelid AND dst.attnum=pair.parent_no
    WHERE fk.contype='f' AND fk.connamespace='public'::regnamespace AND fk.conparentid=0
    GROUP BY fk.oid, fk.conrelid, fk.confrelid, fk.conname, fk.confmatchtype
  LOOP
    EXECUTE format('SELECT count(*) FROM %s c WHERE (%s) AND NOT EXISTS (SELECT FROM %s p WHERE %s)',
                   r.child, r.required, r.parent, r.matches) INTO cnt;
    IF cnt > 0 THEN RAISE WARNING '%: %', r.conname, cnt; END IF;
    total := total + cnt;
  END LOOP;
  PERFORM set_config('urd.orphan_total', total::text, false);
END $$;
SELECT current_setting('urd.orphan_total') AS orphan_total;
