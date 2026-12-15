ALTER TABLE users
 ADD COLUMN signup_source text CONSTRAINT users_signup_source_chk CHECK (signup_source ~ '^[a-z0-9_.-]{1,64}$'),
 ADD COLUMN signup_medium text CONSTRAINT users_signup_medium_chk CHECK (signup_medium ~ '^[a-z0-9_.-]{1,64}$'),
 ADD COLUMN signup_campaign text CONSTRAINT users_signup_campaign_chk CHECK (signup_campaign ~ '^[a-z0-9_.-]{1,64}$'),
 ADD COLUMN signup_ref text CONSTRAINT users_signup_ref_chk CHECK (signup_ref ~ '^[a-z0-9_.-]{1,64}$'),
 ADD COLUMN landing_path text CONSTRAINT users_landing_path_chk CHECK (landing_path LIKE '/%' AND char_length(landing_path)<=256),
 ADD COLUMN referrer_host text CONSTRAINT users_referrer_host_chk CHECK (referrer_host ~ '^[a-z0-9.-]{1,253}$');

CREATE TABLE product_events (
 id uuid DEFAULT gen_random_uuid() CONSTRAINT product_events_pk PRIMARY KEY,
 user_id uuid NOT NULL CONSTRAINT product_events_user_fk REFERENCES users(id) ON DELETE CASCADE,
 name text NOT NULL CONSTRAINT product_events_name_chk CHECK (name ~ '^[a-z_]{1,48}$'),
 props jsonb NOT NULL DEFAULT '{}' CONSTRAINT product_events_props_chk CHECK (jsonb_typeof(props)='object' AND octet_length(props::text)<=1024),
 dedupe_key text CONSTRAINT product_events_dedupe_key_chk CHECK (char_length(dedupe_key)<=200),
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_events_user_name_occurred ON product_events(user_id,name,occurred_at);
CREATE INDEX product_events_name_occurred ON product_events(name,occurred_at);
CREATE UNIQUE INDEX product_events_dedupe ON product_events(name,dedupe_key) WHERE dedupe_key IS NOT NULL;
