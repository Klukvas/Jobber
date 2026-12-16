package admin

import (
	"testing"
	"time"

	funnel "github.com/andreypavlenko/jobber/modules/funnel/model"
	events "github.com/andreypavlenko/jobber/modules/funnel/repository"
	"github.com/stretchr/testify/require"
)

func TestIntegrationSignupCohorts(t *testing.T) {
	pool := isolatedPool(t)
	applyMigration(t, pool, "000060_funnel_analytics.up.sql")
	ctx := t.Context()
	// Summer midnight Monday in Kyiv is Sunday 21:00 UTC. Set the database
	// session to a third zone so accidental session-local casts are visible.
	conn, err := pool.Acquire(ctx)
	require.NoError(t, err)
	defer conn.Release()
	_, err = conn.Exec(ctx, `SET TIME ZONE 'America/New_York'`)
	require.NoError(t, err)
	_, err = conn.Exec(ctx, `INSERT INTO users(id,email,name,created_at,email_verified,signup_source,is_test) VALUES
 ($1,'m@example.org','M','2026-07-05 21:00:00',true,'blog',false),
 ($2,'s@example.org','S','2026-07-05 20:59:59',false,null,false),
 (gen_random_uuid(),'test@example.org','T','2026-07-05 21:00:01',false,'test',true),
 (gen_random_uuid(),'old@example.org','O','2025-01-01',false,'blog',false)`, testUser, testGrant)
	require.NoError(t, err)
	_, err = conn.Exec(ctx, `INSERT INTO product_events(user_id,name,occurred_at) VALUES
 ($1,'tailor_completed','2026-07-06 00:01:00+03'),($1,'paywall_viewed','2026-07-06 00:02:00+03'),
 ($1,'checkout_started','2026-07-06 00:02:01+03')`, testUser)
	require.NoError(t, err)
	_, err = conn.Exec(ctx, `INSERT INTO credit_grants(user_id,kind,credits,provider,mode,transaction_id,subscription_id,customer_id,product_id,created_at,period_start,period_end,revoked_at)
 VALUES ($1,'pro',500,'creem','live','tx','sub','customer','p','2026-07-05 20:59+00','2026-07-05','2026-08-05','2026-07-06'),
 ($2,'manual_pro',500,'','','','','','','2026-07-05 20:59+00','2026-07-05','2026-07-25',null)`, testUser, testGrant)
	require.NoError(t, err)
	asOf := time.Date(2026, 7, 5, 21, 2, 0, 0, time.UTC)
	repo := NewRepository(conn)
	result, err := repo.cohortsAt(ctx, 8, false, asOf)
	require.NoError(t, err)
	monday := Cohort{Source: "blog", Week: "2026-07-06", Signups: 1, Verified: 1, Activated: 1, Activated24h: 1, Paywall: 1, Paid: 1}
	sunday := Cohort{Source: "unknown", Week: "2026-06-29", Signups: 1}
	require.ElementsMatch(t, []Cohort{monday, sunday}, result.Weekly)
	monday.Signups = 2
	monday.Week = ""
	sunday.Week = ""
	require.ElementsMatch(t, []Cohort{monday, sunday}, result.Totals)
	withTests, err := repo.cohortsAt(ctx, 8, true, asOf)
	require.NoError(t, err)
	require.Contains(t, withTests.Weekly, Cohort{Source: "test", Week: "2026-07-06", Signups: 1})
	_, err = conn.Exec(ctx, `DELETE FROM product_events WHERE name='tailor_completed'`)
	require.NoError(t, err)
	_, err = conn.Exec(ctx, `INSERT INTO product_events(user_id,name,occurred_at)
 SELECT id,'tailor_completed',(created_at AT TIME ZONE 'UTC') +
 CASE WHEN id=$1 THEN interval '23 hours' ELSE interval '25 hours' END
 FROM users WHERE id IN ($1,$2)`, testUser, testGrant)
	require.NoError(t, err)
	later, err := repo.cohortsAt(ctx, 8, false, asOf.Add(26*time.Hour))
	require.NoError(t, err)
	for _, rows := range [][]Cohort{later.Weekly, later.Totals} {
		require.Len(t, rows, 2)
		for _, row := range rows {
			require.EqualValues(t, 1, row.Activated)
			if row.Source == "blog" {
				require.EqualValues(t, 1, row.Activated24h)
			} else {
				require.Zero(t, row.Activated24h)
			}
		}
	}
}

func TestIntegrationFunnelMigrationAndDedupe(t *testing.T) {
	pool := isolatedPool(t)
	ctx := t.Context()
	fixtureUsers(t, pool)
	applyMigration(t, pool, "000060_funnel_analytics.up.sql")
	repository := events.New(pool)
	event := funnel.Event{UserID: testUser, DedupeKey: "proposal-id", Props: funnel.TailorCompleted{}}
	for range 2 {
		require.NoError(t, repository.Insert(ctx, event))
		require.NoError(t, repository.Insert(ctx, funnel.Event{UserID: testUser, Props: funnel.CheckoutStarted{Product: funnel.Pro}}))
	}
	var count int
	require.NoError(t, pool.QueryRow(ctx, `SELECT count(*) FROM product_events`).Scan(&count))
	require.Equal(t, 3, count)
	applyMigration(t, pool, "000060_funnel_analytics.down.sql")
	var removed bool
	require.NoError(t, pool.QueryRow(ctx, `SELECT to_regclass('product_events') IS NULL`).Scan(&removed))
	require.True(t, removed)
	applyMigration(t, pool, "000060_funnel_analytics.up.sql")
	require.NoError(t, repository.Insert(ctx, event))
}
