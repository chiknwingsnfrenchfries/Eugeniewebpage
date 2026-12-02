-- City of the property, asked separately on the home valuation forms
-- (the first lead left it out of the address field).
-- Run in Supabase → SQL Editor. The site keeps working before and after:
-- if the column is missing, the city is added to property_address instead.

alter table public.leads
  add column if not exists property_city text;

-- The existing insert-only policy (allow_public_insert) covers the new column.

notify pgrst, 'reload schema';
