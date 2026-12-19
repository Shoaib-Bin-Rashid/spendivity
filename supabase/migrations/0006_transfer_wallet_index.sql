-- Burst-scale performance index for wallet update/delete transfer checks
CREATE INDEX IF NOT EXISTS transactions_owner_transfer_wallet
  ON public.transactions (user_id, transfer_wallet_id)
  WHERE transfer_wallet_id IS NOT NULL;
