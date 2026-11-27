create table contact_messages (
  id uuid primary key default gen_random_uuid(),
  name varchar(120) not null,
  email varchar(254) not null,
  subject varchar(200) not null,
  message text not null,
  status varchar(10) not null default 'new' check (status in ('new','read','replied')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_contact_messages_status on contact_messages(status);
create index idx_contact_messages_created_at on contact_messages(created_at desc);

create trigger contact_messages_updated_at before update on contact_messages
for each row execute function public.set_updated_at_column();