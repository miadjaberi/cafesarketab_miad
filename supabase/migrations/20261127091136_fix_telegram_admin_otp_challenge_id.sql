alter table public.telegram_otp
  add column if not exists challenge_id uuid;

create unique index if not exists telegram_otp_challenge_id_uidx
  on public.telegram_otp (challenge_id)
  where challenge_id is not null;
