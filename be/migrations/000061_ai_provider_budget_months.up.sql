BEGIN ISOLATION LEVEL READ COMMITTED;
LOCK TABLE ai_provider_budget, ai_credit_attempts IN SHARE ROW EXCLUSIVE MODE;

-- Keep provider liability independent of user-owned attempts that cascade on deletion.
CREATE TABLE ai_provider_budget_months (
    provider TEXT NOT NULL REFERENCES ai_provider_budget(provider),
    month DATE NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
    allocated_nanodollars BIGINT NOT NULL DEFAULT 0 CHECK (allocated_nanodollars >= 0),
    PRIMARY KEY (provider, month)
);

-- Valid individual attempts can exceed bigint in aggregate. Saturate before
-- narrowing so an oversized month cannot admit more spend.
INSERT INTO ai_provider_budget_months (provider, month, allocated_nanodollars)
SELECT provider, date_trunc('month', created_at AT TIME ZONE 'UTC')::date,
       LEAST(SUM(COALESCE(actual_nanodollars, reserved_nanodollars))::numeric,
             9223372036854775807)::bigint
FROM ai_credit_attempts
WHERE state <> 'released'
GROUP BY 1, 2;

-- Deleted attempts have no recoverable timestamp. Charge only a positive
-- remainder to the migration month, preserving all known costs in their months.
WITH recorded AS (
    SELECT provider, LEAST(SUM(allocated_nanodollars)::numeric, 9223372036854775807)::bigint AS total
    FROM ai_provider_budget_months
    GROUP BY provider
)
INSERT INTO ai_provider_budget_months (provider, month, allocated_nanodollars)
SELECT b.provider, date_trunc('month', statement_timestamp() AT TIME ZONE 'UTC')::date,
       b.allocated_nanodollars - COALESCE(r.total, 0)
FROM ai_provider_budget b
LEFT JOIN recorded r USING (provider)
WHERE b.allocated_nanodollars > COALESCE(r.total, 0)
ON CONFLICT (provider, month) DO UPDATE SET allocated_nanodollars =
    LEAST(ai_provider_budget_months.allocated_nanodollars::numeric + EXCLUDED.allocated_nanodollars,
          9223372036854775807)::bigint;
COMMIT;
