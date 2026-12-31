-- Candidate for the next managed migration. Fixture only until reviewed and tracked.
-- Do not execute on startup or add to an existing migration.
create index growth_searches_brand_idx on public.growth_searches (brand);
create index growth_searches_campaign_idx on public.growth_searches (campaign);
create index growth_research_log_search_id_idx on public.growth_research_log (search_id);
create index creative_social_review_brief_idx on public.creative_social_review (brief);
create index creative_social_review_kit_idx on public.creative_social_review (kit);
create index growth_listing_jobs_brand_idx on growth_listings.jobs (brand);
