DROP TABLE IF EXISTS product_events;
ALTER TABLE users
 DROP COLUMN IF EXISTS signup_source,
 DROP COLUMN IF EXISTS signup_medium,
 DROP COLUMN IF EXISTS signup_campaign,
 DROP COLUMN IF EXISTS signup_ref,
 DROP COLUMN IF EXISTS landing_path,
 DROP COLUMN IF EXISTS referrer_host;
