package repository

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/andreypavlenko/jobber/modules/subscriptions/model"
	"github.com/jackc/pgx/v5"
)

// Read the clock after both locks. A transaction waiting across midnight
// must reserve against the new month even though now() still sees the old one.
func (r *SubscriptionRepository) budgetTime(ctx context.Context, tx pgx.Tx) (time.Time, error) {
	if r.budgetClock != nil {
		return r.budgetClock().UTC().Truncate(time.Microsecond), nil
	}
	var now time.Time
	err := tx.QueryRow(ctx, "SELECT clock_timestamp()").Scan(&now)
	return now.UTC(), err
}

func budgetMonth(at time.Time) time.Time {
	at = at.UTC()
	return time.Date(at.Year(), at.Month(), 1, 0, 0, 0, 0, time.UTC)
}

// The permanent provider row serializes first reservations even when there
// is no monthly row yet. Only admission may open a new month.
func openBudgetMonth(ctx context.Context, tx pgx.Tx, month time.Time) (int64, error) {
	var allocated int64
	err := tx.QueryRow(ctx, `SELECT allocated_nanodollars FROM ai_provider_budget_months
		WHERE provider='anthropic' AND month=$1`, month).Scan(&allocated)
	if errors.Is(err, pgx.ErrNoRows) {
		_, err = tx.Exec(ctx, `INSERT INTO ai_provider_budget_months(provider, month) VALUES ('anthropic',$1)`, month)
	}
	return allocated, err
}

// Check both sums in numeric before adding in bigint. Unlike a historical
// backfill, a live adjustment must be exact or roll back with the attempt.
func adjustBudget(ctx context.Context, tx pgx.Tx, provider string, month time.Time, delta int64) error {
	tag, err := tx.Exec(ctx, `UPDATE ai_provider_budget_months
		SET allocated_nanodollars=allocated_nanodollars+$3
		WHERE provider=$1 AND month=$2
		AND allocated_nanodollars::numeric + $3::bigint BETWEEN 0 AND 9223372036854775807`, provider, month, delta)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("monthly allocation overflow, underflow or missing row: %w", model.ErrAIBudgetReached)
	}
	tag, err = tx.Exec(ctx, `UPDATE ai_provider_budget
		SET allocated_nanodollars=allocated_nanodollars+$2
		WHERE provider=$1
		AND allocated_nanodollars::numeric + $2::bigint BETWEEN 0 AND 9223372036854775807`, provider, delta)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("cumulative allocation overflow, underflow or missing row: %w", model.ErrAIBudgetReached)
	}
	return nil
}
