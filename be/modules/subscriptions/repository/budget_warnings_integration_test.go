//go:build integration

package repository

import (
	"sync"
	"testing"
	"time"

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
	now := yearEnd.Add(-time.Hour)
	setBudgetTime(repo, now)
	report := func(month string, percent int, allocated, limit int64) {
		require.Equal(t, now.Format("2006-01"), month)
		require.EqualValues(t, 100, limit)
		require.Equal(t, allocated, monthlyAllocation(t, pool, now), "callback must see committed liability")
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
	setBudgetTime(repo, now)
	require.NoError(t, repo.ConfigureAIBudget(ctx, 100))
	reserve(1)
	require.Equal(t, []int{50, 80}, seen)
	require.NoError(t, repo.DispatchCreditAttempt(ctx, first))
	require.NoError(t, repo.SettleCreditAttempt(ctx, first, 49))
	second := reserve(30)
	require.Equal(t, []int{50, 80, 80}, seen)
	require.NoError(t, repo.ReleaseCreditAttempt(ctx, second))
	// Expiry and replacement happen in one transaction. No committed dip below 50%.
	now = now.Add(6 * time.Minute)
	setBudgetTime(repo, now)
	reserve(31)
	require.Equal(t, []int{50, 80, 80, 80}, seen)
	now = yearEnd.Add(time.Second)
	setBudgetTime(repo, now)
	reserve(80)
	require.Equal(t, []int{50, 80, 80, 80, 50, 80}, seen)
}

func TestIntegrationBudgetWarningsIgnoreUncommittedCrossings(t *testing.T) {
	repo, pool, owner := newCreditFixture(t)
	ctx := t.Context()
	var seen []int
	repo = repo.WithBudgetWarning(func(_ string, percent int, _, _ int64) { seen = append(seen, percent) })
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
	owners := []string{owner}
	for range 19 {
		user := uuid.NewString()
		seedUser(t, pool, user)
		owners = append(owners, user)
	}
	for i, now := range []time.Time{yearEnd, yearEnd.Add(time.Second)} {
		var mu sync.Mutex
		var seen []int
		report := func(month string, percent int, _, _ int64) {
			mu.Lock()
			defer mu.Unlock()
			if month != now.Format("2006-01") {
				t.Errorf("unexpected budget month %s", month)
			}
			seen = append(seen, percent)
		}
		repos := []*SubscriptionRepository{repo.WithBudgetWarning(report), NewSubscriptionRepository(second).WithBudgetWarning(report)}
		for _, r := range repos {
			setBudgetTime(r, now)
		}
		errs := make(chan error, len(owners))
		for j, user := range owners {
			go func() {
				a := creditAttempt(user, uuid.NewString(), "generate", 1)
				a.MaxNanodollars = 10
				_, err := repos[j%2].ReserveCreditAttempt(ctx, a)
				errs <- err
			}()
		}
		var admitted int
		for range owners {
			if err := <-errs; err == nil {
				admitted++
			} else {
				require.ErrorIs(t, err, model.ErrAIBudgetReached)
			}
		}
		require.Equal(t, 10, admitted)
		require.EqualValues(t, 100, monthlyAllocation(t, pool, now))
		require.EqualValues(t, (i+1)*100, globalAllocation(t, pool))
		require.ElementsMatch(t, []int{50, 80}, seen)
	}
}
