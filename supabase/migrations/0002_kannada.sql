-- Kannada (kn) joins Hindi and English as a profile language.
-- A new migration, per rule 10: 0001_init.sql is applied and stays unchanged.

alter table public.profiles drop constraint if exists profiles_language_check;
alter table public.profiles
  add constraint profiles_language_check check (language in ('hi', 'en', 'kn'));
