-- Brands become editable from the app. 015 created the table and its policies, but
-- nothing wrote to it yet.
--
-- Run in the SQL Editor after 020, BEFORE using a client that creates brands. The
-- sync rules do not change. Safe to re-run.

-- The client does not send organization_uuid (see the same default on products,
-- categories and product_packagings in 015). Without it every new brand would fail
-- with 23502, which the upload connector discards as permanent.
alter table brands alter column organization_uuid set default my_org();

-- 015's unique (organization_uuid, name) also covers soft-deleted rows. Deleting
-- "Bayer" and creating it again would be rejected with 23505, and the connector
-- treats that code as "already applied": the brand would exist on one device only.
--
-- The replacement looks at live rows and ignores case and outer spaces, which is
-- the comparison the client makes before writing (features/brands/domain).
alter table brands drop constraint if exists brands_organization_uuid_name_key;

create unique index if not exists brands_org_live_name_key
  on brands (organization_uuid, lower(btrim(name)))
  where deleted_at is null;
