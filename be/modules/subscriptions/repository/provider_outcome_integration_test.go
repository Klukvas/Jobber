//go:build integration

package repository

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"syscall"
	"testing"

	"github.com/andreypavlenko/jobber/internal/platform/ai"
	"github.com/andreypavlenko/jobber/modules/subscriptions/model"
	"github.com/anthropics/anthropic-sdk-go"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
)

const sonnetReserve = 2_015_000_000

func TestIntegrationFifthSonnetAttempt(t *testing.T) {
	rejection := func(status int) error {
		return &anthropic.Error{StatusCode: status, Request: httptest.NewRequest(http.MethodPost, "/", nil), Response: &http.Response{StatusCode: status}}
	}
	for _, tc := range []struct {
		name      string
		failure   error
		pro, keep bool
	}{
		{name: "free rate limited", failure: rejection(429)},
		{name: "pro rate limited", failure: rejection(429), pro: true},
		{name: "overload", failure: rejection(529)},
		{name: "refused", failure: &net.OpError{Op: "dial", Err: syscall.ECONNREFUSED}},
		{name: "pre-send deadline", failure: &net.OpError{Op: "dial", Err: context.DeadlineExceeded}},
		{name: "post-send deadline", failure: context.DeadlineExceeded, keep: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo, pool, owner := newCreditFixture(t)
			ctx := t.Context()
			require.NoError(t, repo.ConfigureAIBudget(ctx, 10_000_000_000))
			if tc.pro {
				applyPaidFixture(t, repo, paidFixture(t, repo, pool, owner), "paid")
			}
			calls := 0
			client := ai.NewTestClient(func(_ context.Context, p anthropic.MessageNewParams) (*anthropic.Message, error) {
				calls++
				require.Equal(t, anthropic.Model("claude-sonnet-5-5"), p.Model)
				require.EqualValues(t, 1500, p.MaxTokens)
				if calls <= 4 {
					return nil, tc.failure
				}
				var result anthropic.Message
				err := json.Unmarshal([]byte(`{"model":"claude-sonnet-5-5","stop_reason":"end_turn","usage":{"input_tokens":100,"output_tokens":20},"content":[{"type":"text","text":"{\"summary\":null,\"experiences\":[],\"skill_order\":null}"}]}`), &result)
				return &result, err
			})
			client.SetCreditStore(repo)
			for i := range 5 {
				// Give every retained liability its own grant so only the global cap can deny call five.
				if tc.keep && i > 0 {
					owner = uuid.NewString()
					seedUser(t, pool, owner)
					require.NoError(t, repo.EnsureFree(ctx, owner))
				}
				work := ai.CreditContext(ctx, func() string { return owner }, uuid.NewString(), "tailor")
				_, err := client.TailorResume(work, "Backend", `{"experiences":[{"id":"e","description":"Built APIs."}]}`, "en")
				if i == 4 {
					if tc.keep {
						require.ErrorIs(t, err, model.ErrAIBudgetReached)
						require.Equal(t, 4, calls)
						require.EqualValues(t, 8_060_000_000, globalAllocation(t, pool))
					} else {
						require.NoError(t, err)
						require.Equal(t, 5, calls)
						require.EqualValues(t, 400_000, globalAllocation(t, pool))
					}
					break
				}
				require.ErrorIs(t, err, tc.failure)
				checkFailedSonnetAttempt(t, repo, pool, work, i+1, tc.pro, tc.keep)
			}
		})
	}
}

func checkFailedSonnetAttempt(t *testing.T, repo *SubscriptionRepository, pool *pgxpool.Pool, work context.Context, count int, pro, keep bool) {
	t.Helper()
	ctx := t.Context()
	op, _, ok := ai.CurrentCreditOperation(work)
	require.True(t, ok)
	require.NoError(t, repo.RejectCreditOperation(ctx, op))
	balance, err := repo.CreditBalance(ctx, op.UserID)
	require.NoError(t, err)
	require.Zero(t, balance.Used)
	if pro {
		require.Equal(t, "pro", balance.Kind)
	}
	var cost int64
	if keep {
		cost = sonnetReserve
	}
	require.Equal(t, cost, balance.SpendAllocatedNanodollars)
	require.Equal(t, int64(count)*cost, globalAllocation(t, pool))
	var state string
	var actual *int64
	var reserved int64
	require.NoError(t, pool.QueryRow(ctx, `SELECT a.state,a.actual_nanodollars,a.reserved_nanodollars
					FROM ai_credit_attempts a JOIN ai_credit_operations o ON o.id=a.operation_id
					WHERE o.operation_key=$1 AND a.dispatched_at IS NOT NULL`, op.Key).Scan(&state, &actual, &reserved))
	require.EqualValues(t, sonnetReserve, reserved)
	if keep {
		require.Equal(t, "dispatched", state)
		require.Nil(t, actual)
	} else {
		require.Equal(t, "settled", state)
		require.NotNil(t, actual)
		require.Zero(t, *actual)
	}
}

func TestIntegrationZeroSettlementPreservesPaidStageAndDispatch(t *testing.T) {
	repo, pool, owner := newCreditFixture(t)
	ctx := t.Context()
	a := creditAttempt(owner, uuid.NewString(), "generate", 7)
	id, err := repo.ReserveCreditAttempt(ctx, a)
	require.NoError(t, err)
	require.NoError(t, repo.DispatchCreditAttempt(ctx, id))
	require.NoError(t, repo.SettleCreditAttempt(ctx, id, 10_000_000))
	a.Stage = "audit"
	id, err = repo.ReserveCreditAttempt(ctx, a)
	require.NoError(t, err)
	require.NoError(t, repo.DispatchCreditAttempt(ctx, id))
	require.NoError(t, repo.SettleCreditAttempt(ctx, id, 0))
	require.NoError(t, repo.SettleCreditAttempt(ctx, id, 0))
	require.ErrorIs(t, repo.SettleCreditAttempt(ctx, id, 1), model.ErrAIOperationConflict)
	require.NoError(t, repo.RejectCreditOperation(ctx, a.Operation))
	_, err = repo.ReserveCreditAttempt(ctx, a)
	require.ErrorIs(t, err, model.ErrAIOperationConflict)
	balance, err := repo.CreditBalance(ctx, owner)
	require.NoError(t, err)
	require.Zero(t, balance.Used)
	require.EqualValues(t, 10_000_000, balance.SpendAllocatedNanodollars)
	require.EqualValues(t, 10_000_000, globalAllocation(t, pool))
}
