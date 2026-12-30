package ai

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"syscall"
	"testing"
	"time"

	"github.com/andreypavlenko/jobber/internal/platform/circuitbreaker"
	subModel "github.com/andreypavlenko/jobber/modules/subscriptions/model"
	"github.com/anthropics/anthropic-sdk-go"
	"github.com/anthropics/anthropic-sdk-go/option"
	"github.com/stretchr/testify/require"
)

func TestBudgetGuardTransportFailures(t *testing.T) {
	for _, tc := range []struct {
		name             string
		failure          error
		partial, written bool
		settles          int
	}{
		{name: "DNS", failure: &net.DNSError{Err: "no such host"}, settles: 1},
		{name: "connection refused", failure: &net.OpError{Op: "dial", Err: syscall.ECONNREFUSED}, settles: 1},
		{name: "pre-write deadline", failure: context.DeadlineExceeded, settles: 1},
		{name: "pre-write cancellation", failure: context.Canceled, settles: 1},
		{name: "pre-write reset", failure: syscall.ECONNRESET, settles: 1},
		{name: "reset after partial read", partial: true, failure: syscall.ECONNRESET, settles: 1},
		{name: "cancel after partial read", partial: true, failure: context.Canceled, settles: 1},
		{name: "deadline after partial read", partial: true, failure: context.DeadlineExceeded, settles: 1},
		{name: "waiting for headers", written: true, failure: context.DeadlineExceeded},
		{name: "post-write cancellation", written: true, failure: context.Canceled},
		{name: "post-write reset", written: true, failure: syscall.ECONNRESET},
		{name: "post-write EOF", written: true, failure: io.ErrUnexpectedEOF},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &guardStore{}
			client := NewAnthropicClient("offline")
			client.SetCreditStore(store)
			calls := 0
			base := interviewRoundTripFunc(func(req *http.Request) (*http.Response, error) {
				calls++
				defer req.Body.Close()
				require.Nil(t, req.GetBody)
				require.Greater(t, req.ContentLength, int64(1))
				if tc.partial || tc.written {
					_, err := io.ReadFull(req.Body, make([]byte, 1))
					require.NoError(t, err)
				}
				if tc.written {
					// The transport can take the final byte without polling for EOF.
					_, err := io.ReadFull(req.Body, make([]byte, req.ContentLength-1))
					require.NoError(t, err)
				}
				return nil, fmt.Errorf("transport: %w", tc.failure)
			})
			ctx, params := guardContext(), guardParams()
			_, err := client.budgetedMessage(ctx, params, func() (*anthropic.Message, error) {
				return client.invokeProvider(ctx, params, base)
			})
			require.ErrorIs(t, err, errProviderResponse)
			require.ErrorIs(t, err, tc.failure)
			require.Equal(t, 1, calls)
			require.Equal(t, 1, store.dispatches)
			require.Equal(t, tc.settles, store.settles)
			require.Zero(t, store.actual)
			require.Zero(t, store.releases)
		})
	}
}

func TestBudgetGuardRefusesLateFirstReadAfterCancellation(t *testing.T) {
	store := &guardStore{}
	client := NewAnthropicClient("offline")
	client.SetCreditStore(store)
	ctx, cancel := context.WithCancel(guardContext())
	defer cancel()
	var body io.ReadCloser
	base := interviewRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		body = req.Body
		cancel()
		return nil, ctx.Err()
	})
	params := guardParams()
	_, err := client.budgetedMessage(ctx, params, func() (*anthropic.Message, error) {
		return client.invokeProvider(ctx, params, base)
	})
	require.ErrorIs(t, err, context.Canceled)
	require.ErrorIs(t, err, errNoGeneration)
	require.NotNil(t, body)
	defer body.Close()
	n, err := body.Read(make([]byte, 1))
	require.ErrorIs(t, err, io.ErrClosedPipe)
	require.Zero(t, n)
	require.Equal(t, 1, store.settles)
	require.Zero(t, store.actual)
}

func TestBudgetGuardHTTP2CancellationAfterBodyKeepsReserve(t *testing.T) {
	ctx, cancel := context.WithTimeout(guardContext(), 5*time.Second)
	defer cancel()
	received := make(chan bool, 1)
	server := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(r.Body)
		received <- r.ProtoMajor == 2 && err == nil && len(body) > 0
		cancel()
		<-r.Context().Done()
	}))
	server.EnableHTTP2 = true
	server.StartTLS()
	defer server.Close()
	store := &guardStore{}
	client := NewAnthropicClient("offline")
	client.client = anthropic.NewClient(option.WithAPIKey("offline"), option.WithBaseURL(server.URL))
	client.SetCreditStore(store)
	params := guardParams()
	_, err := client.budgetedMessage(ctx, params, func() (*anthropic.Message, error) {
		return client.invokeProvider(ctx, params, server.Client().Transport)
	})
	require.ErrorIs(t, err, context.Canceled)
	require.True(t, <-received, "expected a complete HTTP/2 request body")
	require.NotErrorIs(t, err, errNoGeneration)
	require.Equal(t, 1, store.dispatches)
	require.Zero(t, store.settles)
	require.Zero(t, store.releases)
}

func TestBudgetGuardSDKResponses(t *testing.T) {
	const rejection = `{"type":"error","error":{"type":"invalid_request_error","message":"fixture"}}`
	for _, tc := range []struct {
		name      string
		status    int
		body      string
		truncated bool
		settles   int
	}{
		{"invalid request", 400, rejection, false, 1},
		{"authentication", 401, rejection, false, 1},
		{"rate limited", 429, rejection, false, 1},
		{"overloaded", 529, rejection, false, 1},
		{"malformed rate limit", 429, "upstream error", false, 1},
		{"truncated overload", 529, "{", true, 1},
		{"request timeout", 408, rejection, false, 0},
		{"server error", 500, rejection, false, 0},
		{"unavailable", 503, "upstream error", false, 0},
		{"gateway timeout", 504, rejection, false, 0},
		{"broken success", 200, "{", true, 0},
		{"missing usage", 200, `{"model":"claude-sonnet-5-5"}`, false, 0},
		{"invalid usage", 200, `{"model":"claude-sonnet-5-5","usage":{"input_tokens":"5","output_tokens":1}}`, false, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var calls atomic.Int32
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls.Add(1)
				w.Header().Set("Content-Type", "application/json")
				if tc.truncated {
					w.Header().Set("Content-Length", "1024")
				}
				w.WriteHeader(tc.status)
				_, _ = io.WriteString(w, tc.body)
			}))
			defer server.Close()
			client := NewAnthropicClient("offline")
			client.client = anthropic.NewClient(option.WithAPIKey("offline"), option.WithBaseURL(server.URL))
			store := &guardStore{}
			client.SetCreditStore(store)
			ctx := CreditContext(t.Context(), func() string { return "owner" }, "", "tailor")
			params := guardParams()
			params.MaxTokens = 1500
			_, err := client.callGroundedAPI(ctx, params)
			require.ErrorIs(t, err, errProviderResponse)
			require.EqualValues(t, 1, calls.Load())
			require.EqualValues(t, 2_015_000_000, store.reserved)
			require.Equal(t, tc.settles, store.settles)
			require.Zero(t, store.actual)
			require.Zero(t, store.releases)
			require.Zero(t, store.blocks)
		})
	}
}

type settlementStore struct {
	guardStore
	check func(context.Context) error
}

func (s *settlementStore) SettleCreditAttempt(ctx context.Context, id string, actual int64) error {
	if err := s.guardStore.SettleCreditAttempt(ctx, id, actual); err != nil {
		return err
	}
	return s.check(ctx)
}

func TestZeroSettlementPreservesFailuresAndReleasesSourceFirst(t *testing.T) {
	ctx, cancel := context.WithCancel(guardContext())
	defer cancel()
	released := false
	settlementErr := errors.New("settlement unavailable")
	releaseErr := errors.New("source rollback failed")
	providerErr := &net.OpError{Op: "dial", Err: context.DeadlineExceeded}
	store := &settlementStore{check: func(cleanup context.Context) error {
		require.True(t, released)
		require.NoError(t, cleanup.Err())
		deadline, ok := cleanup.Deadline()
		require.True(t, ok)
		require.WithinDuration(t, time.Now().Add(3*time.Second), deadline, time.Second)
		return settlementErr
	}}
	client := NewTestClient(func(context.Context, anthropic.MessageNewParams) (*anthropic.Message, error) {
		cancel()
		return nil, fmt.Errorf("provider: %w", providerErr)
	})
	client.SetCreditStore(store)
	prepare := func() (func() error, error) {
		return func() error { released = true; return releaseErr }, nil
	}
	_, err := client.budgetedPreparedMessage(ctx, guardParams(), prepare, func(func() error) (*anthropic.Message, error) {
		return client.invokeProvider(ctx, guardParams(), nil)
	})
	for _, want := range []error{errProviderResponse, providerErr, releaseErr, settlementErr} {
		require.ErrorIs(t, err, want)
	}
	require.Equal(t, 1, store.settles)
	require.Zero(t, store.actual)
	require.Zero(t, store.releases)
}

func TestCleanupFailureCannotMakeUnknownUsageFree(t *testing.T) {
	store := &guardStore{}
	client := NewTestClient(func(context.Context, anthropic.MessageNewParams) (*anthropic.Message, error) {
		return nil, context.Canceled
	})
	client.SetCreditStore(store)
	prepare := func() (func() error, error) {
		return func() error { return &net.OpError{Op: "dial", Err: syscall.ECONNREFUSED} }, nil
	}
	ctx := guardContext()
	_, err := client.budgetedPreparedMessage(ctx, guardParams(), prepare, func(func() error) (*anthropic.Message, error) {
		return client.invokeProvider(ctx, guardParams(), nil)
	})
	require.ErrorIs(t, err, context.Canceled)
	require.ErrorIs(t, err, syscall.ECONNREFUSED)
	require.Zero(t, store.settles)
}

func TestBudgetGuardRejectionsStillOpenBreaker(t *testing.T) {
	store := &guardStore{}
	client := NewAnthropicClient("offline")
	client.SetCreditStore(store)
	rejection := &anthropic.Error{StatusCode: 429, Request: httptest.NewRequest(http.MethodPost, "/", nil), Response: &http.Response{StatusCode: 429}}
	client.callAPIFunc = func(context.Context, anthropic.MessageNewParams) (*anthropic.Message, error) {
		return nil, fmt.Errorf("rejected: %w", rejection)
	}
	invoke := func() error {
		ctx := CreditContext(t.Context(), func() string { return "owner" }, "", "tailor")
		params := guardParams()
		params.MaxTokens = 1500
		_, err := client.callGroundedAPI(ctx, params)
		return err
	}
	for range 5 {
		require.Equal(t, circuitbreaker.StateClosed, client.breaker.State())
		err := invoke()
		require.ErrorIs(t, err, rejection)
		require.ErrorIs(t, err, errProviderResponse)
		require.False(t, errors.Is(err, subModel.ErrAIBudgetReached))
	}
	require.ErrorIs(t, invoke(), circuitbreaker.ErrCircuitOpen)
	require.EqualValues(t, 2_015_000_000, store.reserved)
	require.Equal(t, 5, store.dispatches)
	require.Equal(t, 5, store.settles)
	require.Zero(t, store.actual)
}

func TestInterviewProviderOutcomeAfterDispatch(t *testing.T) {
	for _, tc := range []struct {
		name             string
		cancelAfterWrite bool
		wantSettles      int
	}{
		{name: "rejected", wantSettles: 1},
		{name: "cancelled while awaiting headers", cancelAfterWrite: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			parent := InterviewCreditContext(t.Context(), "owner", "receipt", "plan", "first")
			ctx, cancel := context.WithTimeout(parent, 3*time.Second)
			defer cancel()
			reject := make(chan struct{})
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				// An early response can seal the body before net/http's final EOF
				// check, preventing the successful write callback this test requires.
				select {
				case <-ctx.Done():
					return
				case <-reject:
					w.WriteHeader(429)
					_, _ = io.WriteString(w, "invalid JSON")
				}
			}))
			defer server.Close()
			client := NewAnthropicClient("offline")
			client.client = anthropic.NewClient(option.WithAPIKey("offline"), option.WithBaseURL(server.URL))
			store := &guardStore{}
			client.SetCreditStore(store)
			var writes atomic.Int32
			_, err := client.Interview(ctx, "plan", []byte("{}"), func() error {
				n := writes.Add(1)
				if tc.cancelAfterWrite {
					cancel()
				} else if n == 1 {
					close(reject)
				}
				return nil
			})
			require.Error(t, err)
			if tc.cancelAfterWrite {
				require.ErrorIs(t, err, context.Canceled)
			}
			require.EqualValues(t, 1, writes.Load())
			require.Equal(t, 1, store.dispatches)
			require.Equal(t, tc.wantSettles, store.settles)
			require.Zero(t, store.actual)
			require.Zero(t, store.releases)
		})
	}
}

func TestBudgetGuardPreInvocationFailures(t *testing.T) {
	for _, phase := range []string{"before dispatch", "preparation failed", "cancelled during preparation"} {
		t.Run(phase, func(t *testing.T) {
			ctx, cancel := context.WithCancel(guardContext())
			defer cancel()
			store := &guardStore{}
			client := NewAnthropicClient("offline")
			client.SetCreditStore(store)
			if phase == "before dispatch" {
				cancel()
			}
			prepare := func() (func() error, error) {
				if phase == "preparation failed" {
					return nil, errors.New("source unavailable")
				}
				cancel()
				return func() error { return nil }, nil
			}
			_, err := client.budgetedPreparedMessage(ctx, guardParams(), prepare, func(func() error) (*anthropic.Message, error) {
				t.Fatal("unexpected provider invocation")
				return nil, nil
			})
			if phase == "preparation failed" {
				require.ErrorIs(t, err, ErrInterviewPreparationFailed)
			} else {
				require.ErrorIs(t, err, context.Canceled)
			}
			require.NotErrorIs(t, err, errProviderResponse)
			require.Equal(t, phase != "before dispatch", store.dispatches == 1)
			require.Equal(t, 1, store.releases)
			require.Zero(t, store.settles)
		})
	}
}
