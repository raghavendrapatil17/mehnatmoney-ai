-- Tamil (ta), Telugu (te), Marathi (mr) and Bengali (bn) join Hindi, Kannada and English as profile languages.
-- A new migration, per rule 10: earlier migrations are applied and stay unchanged.

alter table public.profiles drop constraint if exists profiles_language_check;
alter table public.profiles
  add constraint profiles_language_check check (language in ('hi', 'en', 'kn', 'ta', 'te', 'mr', 'bn'));
