-- each comment keeps its sentiment score, very negative ones are flagged for review
alter table public.game_comments
  add column if not exists sentiment_score integer not null default 0,
  add column if not exists flagged boolean not null default false;
