-- Pre-alarm, follow-ups, wallpaper and extra challenges, as one JSON document the phone validates on reading.
alter table public.alarms add column options text check (length(options) <= 20000);
-- Which code or photo saved on the phone a challenge refers to. The code and the photo are never uploaded.
alter table public.challenges add column ref text check (length(ref) <= 60);
