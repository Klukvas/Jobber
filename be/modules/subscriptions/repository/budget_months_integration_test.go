//go:build integration

package repository

import (
	"context"
	"math"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/andreypavlenko/jobber/internal/platform/ai"
	"github.com/andreypavlenko/jobber/internal/platform/circuitbreaker"
	"github.com/andreypavlenko/jobber/modules/subscriptions/model"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
)

var yearEnd = time.Date(2026, 12, 31, 23, 59, 59, 0, time.UTC)

func setBudgetTime(repo *SubscriptionRepository, at time.Time) {
	repo.budgetClock = func() time.Time { return at }
}

func monthlyAllocation(t *testing.T, pool *pgxpool.Pool, at time.Time) int64 {
	t.Helper()
	var amount int64
	require.NoError(t, pool.QueryRow(t.Context(), `SELECT allocated_nanodollars
		FROM ai_provider_budget_months WHERE provider='anthropic' AND month=$1`, budgetMonth(at)).Scan(&amount))
	return amount
}

func budgetAttempt(owner string, amount int64) model.AIAttempt {
	a := creditAttempt(owner, uuid.NewString(), "generate", 1)
	a.MaxNanodollars = amount
	return a
}

func reserveBudget(t *testing.T, repo *SubscriptionRepository, owner string, amount int64) string {
	t.Helper()
	id, err := repo.ReserveCreditAttempt(t.Context(), budgetAttempt(owner, amount))
	require.NoError(t, err)
	return id
}

func TestIntegrationBudgetMigration(t *testing.T) {
	_, pool, owner := newPreMonthlyCreditFixture(t)
	ctx := t.Context()
	var month time.Time
	require.NoError(t, pool.QueryRow(ctx, `SELECT date_trunc('month',now() AT TIME ZONE 'UTC')::date`).Scan(&month))
	prev := month.Add(-time.Second)
	_, err := pool.Exec(ctx, `INSERT INTO ai_provider_budget(provider,limit_nanodollars,blocked,block_reason)
		VALUES('other',100,true,'response_contract');
		UPDATE ai_provider_budget SET allocated_nanodollars=50000067 WHERE provider='anthropic'`)
	require.NoError(t, err)
	// Seven nanodollars remain after a deleted account. The blocked provider
	// has the opposite discrepancy and must still retain its recorded spend.
	_, err = pool.Exec(ctx, `WITH grant_row AS (
		INSERT INTO credit_grants(user_id,kind,credits) VALUES($1,'free_once',30) RETURNING id
	), op AS (
		INSERT INTO ai_credit_operations(user_id,operation_key,kind,fingerprint,grant_id,credits)
		SELECT $1,'legacy','tailor','fixture',id,1 FROM grant_row RETURNING id
	)
	INSERT INTO ai_credit_attempts(operation_id,stage,model,provider,reserved_nanodollars,actual_nanodollars,state,created_at)
	SELECT op.id,v.stage,'fixture',v.provider,v.reserved,v.actual,v.state,v.created
	FROM op CROSS JOIN (VALUES
		('old','anthropic',100,30,'settled',$2::timestamptz),
		('paid','anthropic',90000000,50000000,'settled',$3::timestamptz),
		('unsent','anthropic',10,NULL,'reserved',$3),
		('unknown','anthropic',20,NULL,'dispatched',$3),
		('free','anthropic',80,0,'settled',$3),
		('cancelled','anthropic',90,NULL,'released',$3),
		('other','other',40,NULL,'dispatched',$3)
	) v(stage,provider,reserved,actual,state,created)`, owner, prev, month)
	require.NoError(t, err)
	applyBudgetMigration(t, pool, "up")
	require.EqualValues(t, 30, monthlyAllocation(t, pool, prev))
	require.EqualValues(t, 50_000_037, monthlyAllocation(t, pool, month))
	require.EqualValues(t, 50_000_067, globalAllocation(t, pool))
	var other int64
	require.NoError(t, pool.QueryRow(ctx, `SELECT m.allocated_nanodollars FROM ai_provider_budget b
		JOIN ai_provider_budget_months m USING(provider) WHERE b.provider='other' AND blocked
		AND block_reason='response_contract' AND m.month=$1`, month).Scan(&other))
	require.EqualValues(t, 40, other)

	repo := NewSubscriptionRepository(pool)
	setBudgetTime(repo, month)
	require.NoError(t, repo.ConfigureAIBudget(ctx, 50_000_100))
	_, err = repo.ReserveCreditAttempt(ctx, budgetAttempt(owner, 64))
	require.ErrorIs(t, err, model.ErrAIBudgetReached)
	reserveBudget(t, repo, owner, 63)
	require.NoError(t, NewSubscriptionRepository(pool).ConfigureAIBudget(ctx, 50_000_100))
	require.EqualValues(t, 50_000_100, monthlyAllocation(t, pool, month))
	require.EqualValues(t, 50_000_130, globalAllocation(t, pool))
}

func TestIntegrationBudgetMigrationClampsOverflow(t *testing.T) {
	repo, pool, owner := newPreMonthlyCreditFixture(t)
	ctx := t.Context()
	prev := budgetMonth(yearEnd).AddDate(0, -1, 0)
	// The two December attempts exceed bigint together. The prior month
	// also pushes the sum of the clamped monthly rows beyond bigint.
	_, err := pool.Exec(ctx, `WITH grant_row AS (
		INSERT INTO credit_grants(user_id,kind,credits) VALUES($1,'free_once',30) RETURNING id
	), op AS (
		INSERT INTO ai_credit_operations(user_id,operation_key,kind,fingerprint,grant_id,credits)
		SELECT $1,'legacy','tailor','fixture',id,1 FROM grant_row RETURNING id
	)
	INSERT INTO ai_credit_attempts(operation_id,stage,model,provider,reserved_nanodollars,state,created_at)
	SELECT op.id,v.stage,'fixture','anthropic',v.reserved,'reserved',v.created
	FROM op CROSS JOIN (VALUES
		('old',1,$2::timestamptz),
		('first',4611686018427387904,$3::timestamptz),
		('second',4611686018427387904,$3)
	) v(stage,reserved,created)`, owner, prev, yearEnd)
	require.NoError(t, err)
	applyBudgetMigration(t, pool, "up")
	require.EqualValues(t, 1, monthlyAllocation(t, pool, prev))
	require.EqualValues(t, math.MaxInt64, monthlyAllocation(t, pool, yearEnd))
	require.Zero(t, globalAllocation(t, pool))

	setBudgetTime(repo, yearEnd)
	require.NoError(t, repo.ConfigureAIBudget(ctx, math.MaxInt64))
	other := uuid.NewString()
	seedUser(t, pool, other)
	_, err = repo.ReserveCreditAttempt(ctx, budgetAttempt(other, 1))
	require.ErrorIs(t, err, model.ErrAIBudgetReached)
}

func TestIntegrationBudgetOverflowRollsBack(t *testing.T) {
	for _, tc := range []struct {
		ledger            string
		month, cumulative int64
	}{
		{"monthly", math.MaxInt64, math.MaxInt64},
		{"cumulative", 1, math.MaxInt64},
	} {
		t.Run(tc.ledger, func(t *testing.T) {
			_, pool, _ := newCreditFixture(t)
			ctx := t.Context()
			month := budgetMonth(yearEnd)
			_, err := pool.Exec(ctx, `INSERT INTO ai_provider_budget_months(provider,month,allocated_nanodollars)
				VALUES('anthropic',$1,$2)`, month, tc.month)
			require.NoError(t, err)
			_, err = pool.Exec(ctx, `UPDATE ai_provider_budget SET allocated_nanodollars=$1`, tc.cumulative)
			require.NoError(t, err)
			err = pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
				return adjustBudget(ctx, tx, "anthropic", month, 1)
			})
			require.ErrorContains(t, err, tc.ledger+" allocation overflow")
			require.Equal(t, tc.month, monthlyAllocation(t, pool, month))
			require.Equal(t, tc.cumulative, globalAllocation(t, pool))
		})
	}
}

func TestIntegrationBudgetCrossMonthAdjustments(t *testing.T) {
	_, pool, owner := newCreditFixture(t)
	ctx := t.Context()
	cfg := pool.Config()
	cfg.ConnConfig.RuntimeParams["timezone"] = "America/Los_Angeles"
	local, err := pgxpool.NewWithConfig(ctx, cfg)
	require.NoError(t, err)
	t.Cleanup(local.Close)
	repo := NewSubscriptionRepository(local)
	setBudgetTime(repo, yearEnd)
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	paid := reserveBudget(t, repo, owner, 40)
	zero := reserveBudget(t, repo, owner, 30)
	release := reserveBudget(t, repo, owner, 20)
	abort := reserveBudget(t, repo, owner, 10)
	require.NoError(t, repo.DispatchCreditAttempt(ctx, paid))
	require.NoError(t, repo.DispatchCreditAttempt(ctx, abort))
	next := yearEnd.Add(time.Second)
	setBudgetTime(repo, next)
	current := reserveBudget(t, repo, owner, 60)
	var created time.Time
	require.NoError(t, pool.QueryRow(ctx, "SELECT created_at FROM ai_credit_attempts WHERE id=$1", current).Scan(&created))
	require.True(t, next.Equal(created))
	require.NoError(t, repo.ConfigureAIBudget(ctx, 90))
	require.ErrorIs(t, repo.DispatchCreditAttempt(ctx, zero), model.ErrAIBudgetReached)
	require.NoError(t, repo.DispatchCreditAttempt(ctx, current))
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	require.NoError(t, repo.DispatchCreditAttempt(ctx, zero))
	check := func(old int64) {
		t.Helper()
		require.Equal(t, old, monthlyAllocation(t, pool, yearEnd))
		require.EqualValues(t, 60, monthlyAllocation(t, pool, next))
		require.Equal(t, old+60, globalAllocation(t, pool))
	}
	check(100)
	require.NoError(t, repo.SettleCreditAttempt(ctx, paid, 7))
	require.NoError(t, repo.SettleCreditAttempt(ctx, paid, 7))
	check(67)
	require.NoError(t, repo.SettleCreditAttempt(ctx, zero, 0))
	require.NoError(t, repo.SettleCreditAttempt(ctx, zero, 0))
	check(37)
	require.NoError(t, repo.ReleaseCreditAttempt(ctx, release))
	check(17)
	require.NoError(t, repo.AbortUnsentCreditAttempt(ctx, abort))
	check(7)
}

func TestIntegrationBudgetUnknownStaysInReservationMonth(t *testing.T) {
	repo, pool, owner := newCreditFixture(t)
	ctx := t.Context()
	setBudgetTime(repo, yearEnd)
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	id := reserveBudget(t, repo, owner, 100)
	require.NoError(t, repo.DispatchCreditAttempt(ctx, id))
	next := yearEnd.Add(24 * time.Hour)
	setBudgetTime(repo, next)
	reserveBudget(t, repo, owner, 100)
	balance, err := repo.CreditBalance(ctx, owner)
	require.NoError(t, err)
	require.EqualValues(t, 3_000_000_000, balance.SpendLimitNanodollars)
	require.EqualValues(t, 200, balance.SpendAllocatedNanodollars)
	require.EqualValues(t, 100, monthlyAllocation(t, pool, yearEnd))
	require.EqualValues(t, 100, monthlyAllocation(t, pool, next))
	require.EqualValues(t, 200, globalAllocation(t, pool))
}

func TestIntegrationBudgetMixedMonthRecovery(t *testing.T) {
	for _, path := range []string{"balance", "reserve"} {
		t.Run(path, func(t *testing.T) {
			repo, pool, owner := newCreditFixture(t)
			ctx := t.Context()
			require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
			setBudgetTime(repo, yearEnd)
			old := reserveBudget(t, repo, owner, 90)
			next := yearEnd.Add(time.Second)
			setBudgetTime(repo, next)
			recent := reserveBudget(t, repo, owner, 30)
			sent := reserveBudget(t, repo, owner, 20)
			require.NoError(t, repo.DispatchCreditAttempt(ctx, sent))
			setBudgetTime(repo, next.Add(6*time.Minute))
			if path == "balance" {
				balance, err := repo.CreditBalance(ctx, owner)
				require.NoError(t, err)
				require.EqualValues(t, 20, balance.SpendAllocatedNanodollars)
				require.EqualValues(t, 0, monthlyAllocation(t, pool, yearEnd))
				require.EqualValues(t, 20, monthlyAllocation(t, pool, next))
			}
			_, err := repo.ReserveCreditAttempt(ctx, budgetAttempt(owner, 81))
			require.ErrorIs(t, err, model.ErrAIBudgetReached)
			reserveBudget(t, repo, owner, 80)
			require.Zero(t, monthlyAllocation(t, pool, yearEnd))
			require.EqualValues(t, 100, monthlyAllocation(t, pool, next))
			require.EqualValues(t, 100, globalAllocation(t, pool))
			for _, id := range []string{old, recent} {
				require.ErrorIs(t, repo.DispatchCreditAttempt(ctx, id), model.ErrAIOperationConflict)
			}
		})
	}
}

func TestIntegrationBudgetInvalidLedgerRollsBackRelease(t *testing.T) {
	for _, corrupt := range []string{
		"DELETE FROM ai_provider_budget_months",
		"UPDATE ai_provider_budget_months SET allocated_nanodollars=9",
		"UPDATE ai_provider_budget SET allocated_nanodollars=9",
	} {
		t.Run(corrupt, func(t *testing.T) {
			repo, pool, owner := newCreditFixture(t)
			ctx := t.Context()
			id := reserveBudget(t, repo, owner, 10)
			_, err := pool.Exec(ctx, corrupt)
			require.NoError(t, err)
			require.ErrorIs(t, repo.ReleaseCreditAttempt(ctx, id), model.ErrAIBudgetReached)
			var state string
			require.NoError(t, pool.QueryRow(ctx, "SELECT state FROM ai_credit_attempts WHERE id=$1", id).Scan(&state))
			require.Equal(t, "reserved", state)
		})
	}
}

func TestIntegrationBudgetRolloverKeepsOpenCircuit(t *testing.T) {
	repo, _, owner := newCreditFixture(t)
	setBudgetTime(repo, yearEnd)
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusTooManyRequests)
		_, _ = w.Write([]byte(`{"type":"error","error":{"type":"rate_limit_error","message":"fixture"}}`))
	}))
	defer server.Close()
	t.Setenv("ANTHROPIC_BASE_URL", server.URL)
	client := ai.NewAnthropicClient("offline")
	client.SetCreditStore(repo)
	invoke := func(ctx context.Context) error {
		work := ai.CreditContext(ctx, func() string { return owner }, uuid.NewString(), "tailor")
		_, err := client.TailorResume(work, "Backend", `{"experiences":[{"id":"e","description":"Built APIs."}]}`, "en")
		op, _, ok := ai.CurrentCreditOperation(work)
		require.True(t, ok)
		require.NoError(t, repo.RejectCreditOperation(ctx, op))
		return err
	}
	for range 5 {
		require.Error(t, invoke(t.Context()))
	}
	require.EqualValues(t, 5, calls.Load())
	setBudgetTime(repo, yearEnd.Add(time.Second))
	reserveBudget(t, repo, owner, 1)
	require.ErrorIs(t, invoke(t.Context()), circuitbreaker.ErrCircuitOpen)
	require.EqualValues(t, 5, calls.Load())
}

func TestIntegrationBudgetTimestampAfterProviderLock(t *testing.T) {
	repo, pool, owner := newCreditFixture(t)
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	blocker, err := pool.Begin(ctx)
	require.NoError(t, err)
	defer blocker.Rollback(context.Background())
	_, _, err = lockCreditBudget(ctx, blocker)
	require.NoError(t, err)

	type result struct {
		id  string
		err error
	}
	done := make(chan result, 1)
	go func() {
		id, err := repo.ReserveCreditAttempt(ctx, budgetAttempt(owner, 1))
		done <- result{id, err}
	}()
	// Observe the waiter from the blocking connection so the lower bound is
	// strictly later than the reservation transaction's start time.
	require.Eventually(t, func() bool {
		var waiting bool
		err := blocker.QueryRow(ctx, `SELECT EXISTS (
			SELECT 1 FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))
		)`).Scan(&waiting)
		return err == nil && waiting
	}, 3*time.Second, 10*time.Millisecond)
	var lowerBound time.Time
	require.NoError(t, blocker.QueryRow(ctx, "SELECT clock_timestamp()").Scan(&lowerBound))
	require.NoError(t, blocker.Commit(ctx))
	reservation := <-done
	require.NoError(t, reservation.err)
	var created time.Time
	require.NoError(t, pool.QueryRow(ctx, "SELECT created_at FROM ai_credit_attempts WHERE id=$1", reservation.id).Scan(&created))
	require.False(t, created.Before(lowerBound))
	require.EqualValues(t, 1, monthlyAllocation(t, pool, created))
}
