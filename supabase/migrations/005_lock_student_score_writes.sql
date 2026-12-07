-- Do not let browser clients create or edit score-bearing exam attempts directly.
-- A trusted exam submission/marking service must validate answers before enabling student writes.
drop policy if exists "students start own exam attempts" on public.exam_attempts;
drop policy if exists "students submit own unsubmitted attempts" on public.exam_attempts;