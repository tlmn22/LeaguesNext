-- FB постод mention (tag) хийх лиг/баг/тоглогчийн Facebook хаяг
-- Supabase SQL Editor дээр нэг удаа ажиллуулна. Давтан ажиллуулахад аюулгүй.
CREATE TABLE IF NOT EXISTS public."fb_links" (
  "kind" varchar(10) NOT NULL CHECK ("kind" IN ('league','team','player')),
  "ref_id" int NOT NULL,
  "url" varchar(255) NOT NULL,
  "updated_by" int DEFAULT NULL,
  "updated_at" timestamp without time zone DEFAULT public.app_now(),
  PRIMARY KEY ("kind", "ref_id")
);
ALTER TABLE public."fb_links" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."fb_links" FROM anon, authenticated;
