-- Backfill hash for legacy plaintext portal tokens and remove plaintext bearer secret.
UPDATE client_portal_tokens
SET token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex'),
    token = NULL
WHERE token_hash IS NULL AND token IS NOT NULL;
