//go:build integration

package repository

import (
	"sync"
	"testing"

	"github.com/andreypavlenko/jobber/modules/subscriptions/model"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
)

func globalAllocation(t *testing.T, pool *pgxpool.Pool) int64 {
	t.Helper()
	var allocated int64
	require.NoError(t, pool.QueryRow(t.Context(), `SELECT allocated_nanodollars FROM ai_provider_budget WHERE provider='anthropic'`).Scan(&allocated))
	return allocated
}

func TestIntegrationBudgetWarningsAfterCommitAndRearm(t *testing.T) {
	repo, pool, owner := newCreditFixture(t)
	ctx := t.Context()
	var seen []int
	report := func(percent int, allocated, limit int64) {
		require.EqualValues(t, 100, limit)
		require.Equal(t, allocated, globalAllocation(t, pool), "callback must see committed liability")
		seen = append(seen, percent)
	}
	repo = repo.WithBudgetWarning(report)
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	reserve := func(amount int64) string {
		t.Helper()
		a := creditAttempt(owner, uuid.NewString(), "generate", 1)
		a.MaxNanodollars = amount
		id, err := repo.ReserveCreditAttempt(ctx, a)
		require.NoError(t, err)
		return id
	}
	first := reserve(80)
	require.Equal(t, []int{50, 80}, seen)
	repo = NewSubscriptionRepository(pool).WithBudgetWarning(report)
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	reserve(1)
	require.Equal(t, []int{50, 80}, seen)
	require.NoError(t, repo.DispatchCreditAttempt(ctx, first))
	require.NoError(t, repo.SettleCreditAttempt(ctx, first, 49))
	second := reserve(30)
	require.Equal(t, []int{50, 80, 80}, seen)
	require.NoError(t, repo.ReleaseCreditAttempt(ctx, second))
	// Expiry and replacement happen in one transaction. No committed dip below 50%.
	_, err := pool.Exec(ctx, `UPDATE ai_credit_attempts SET created_at=now()-interval '6 minutes' WHERE state='reserved'`)
	require.NoError(t, err)
	reserve(31)
	require.Equal(t, []int{50, 80, 80, 80}, seen)
}

func TestIntegrationBudgetWarningsIgnoreUncommittedCrossings(t *testing.T) {
	repo, pool, owner := newCreditFixture(t)
	ctx := t.Context()
	var seen []int
	repo = repo.WithBudgetWarning(func(percent int, _, _ int64) { seen = append(seen, percent) })
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	a := creditAttempt(owner, uuid.NewString(), "generate", 1)
	a.MaxNanodollars = 101
	_, err := repo.ReserveCreditAttempt(ctx, a)
	require.ErrorIs(t, err, model.ErrAIBudgetReached)
	_, err = pool.Exec(ctx, `CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql AS $$
	BEGIN RAISE EXCEPTION 'rollback fixture'; END $$;
	CREATE CONSTRAINT TRIGGER fail_commit AFTER INSERT ON ai_credit_attempts
	DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_commit()`)
	require.NoError(t, err)
	a.MaxNanodollars = 90
	_, err = repo.ReserveCreditAttempt(ctx, a)
	require.ErrorContains(t, err, "rollback fixture")
	require.Zero(t, globalAllocation(t, pool))
	require.Empty(t, seen)
}

func TestIntegrationBudgetWarningsConcurrentRepositories(t *testing.T) {
	repo, pool, owner := newCreditFixture(t)
	ctx := t.Context()
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	second, err := pgxpool.NewWithConfig(ctx, pool.Config())
	require.NoError(t, err)
	t.Cleanup(second.Close)
	var mu sync.Mutex
	var seen []int
	report := func(percent int, _, _ int64) {
		mu.Lock()
		defer mu.Unlock()
		seen = append(seen, percent)
	}
	repos := []*SubscriptionRepository{repo.WithBudgetWarning(report), NewSubscriptionRepository(second).WithBudgetWarning(report)}
	errs := make(chan error, 10)
	for i := range 10 {
		go func() {
			a := creditAttempt(owner, uuid.NewString(), "generate", 1)
			a.MaxNanodollars = 10
			_, err := repos[i%2].ReserveCreditAttempt(ctx, a)
			errs <- err
		}()
	}
	for range 10 {
		require.NoError(t, <-errs)
	}
	require.ElementsMatch(t, []int{50, 80}, seen)
}
