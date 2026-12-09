-- RigLog migration 008: allow site records (rigs, bases, yards, workshops, plants, vessels).
-- Run once in the SQL Editor.
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('equipment','plans','records','workorders','ptws','templates','departments','crew','certificates','reports','hazards','sites'));
