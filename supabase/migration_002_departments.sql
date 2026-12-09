-- RigLog migration 002: allow department records, and the record kinds planned next
-- (crew register, certificates, shift drilling reports, hazard log). Run once in the SQL Editor.
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('equipment','plans','records','workorders','ptws','templates','departments','crew','certificates','reports','hazards'));
