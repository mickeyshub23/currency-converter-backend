create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  name varchar(120) not null,
  email varchar(254) not null unique,
  password text not null,
  role varchar(10) not null default 'user' check (role in ('admin','staff','user')),
  is_active boolean not null default true,
  email_verified boolean not null default false,
  failed_login_attempts integer not null default 0 check (failed_login_attempts >= 0),
  lock_until timestamptz default null,
  last_login_at timestamptz default null,
  email_verification_token text default null,
  email_verification_expires_at timestamptz default null,
  otp_hash text default null,
  otp_expires_at timestamptz default null,
  otp_attempts integer not null default 0 check (otp_attempts >= 0),
  last_otp_sent_at timestamptz default null,
  refresh_token_hash text default null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_users_email on users(email);
create index idx_users_role on users(role);
create index idx_users_created_at on users(created_at desc);

create or replace function public.set_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger users_updated_at before update on users
for each row execute function public.set_updated_at_column();