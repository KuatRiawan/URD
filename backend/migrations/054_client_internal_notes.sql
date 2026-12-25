-- Ensure clients.internal_notes exists on all fresh and upgraded databases
ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS internal_notes text;
