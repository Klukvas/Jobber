package service

import (
	"testing"

	"github.com/getsentry/sentry-go"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
	"go.uber.org/zap/zaptest/observer"
)

func TestBudgetWarningLogger(t *testing.T) {
	core, logs := observer.New(zap.DebugLevel)
	report := BudgetWarningLogger(zap.New(core), false)
	report("2027-01", 50, 5, 10)
	report("2027-01", 80, 8, 10)
	entries := logs.All()
	require.Len(t, entries, 2)
	for i, level := range []int{50, 80} {
		require.Equal(t, []string{"warn", "error"}[i], entries[i].Level.String())
		require.Equal(t, map[string]any{
			"provider": "anthropic", "budget_month": "2027-01", "threshold_percent": int64(level),
			"allocated_nanodollars": int64(level / 10), "limit_nanodollars": int64(10),
		}, entries[i].ContextMap())
	}
}

func TestBudgetWarningsSentry(t *testing.T) {
	var events []*sentry.Event
	client, err := sentry.NewClient(sentry.ClientOptions{
		Dsn: "https://public@example.invalid/1",
		BeforeSend: func(event *sentry.Event, _ *sentry.EventHint) *sentry.Event {
			events = append(events, event)
			return nil
		},
	})
	require.NoError(t, err)
	defer client.Close()
	hub := sentry.CurrentHub()
	hub.PushScope()
	defer hub.PopScope()
	hub.BindClient(client)
	hub.Scope().SetTag("request", "private")
	BudgetWarningLogger(zap.NewNop(), false)("2027-01", 50, 5, 10)
	require.Empty(t, events)
	report := BudgetWarningLogger(zap.NewNop(), true)
	report("2027-01", 50, 5, 10)
	report("2027-01", 80, 8, 10)
	require.Len(t, events, 2)
	for i, level := range []sentry.Level{sentry.LevelWarning, sentry.LevelError} {
		require.Equal(t, level, events[i].Level)
		require.Nil(t, events[i].Request)
		require.Equal(t, map[string]string{
			"provider": "anthropic", "budget_month": "2027-01", "threshold_percent": []string{"50", "80"}[i],
			"allocated_nanodollars": []string{"5", "8"}[i], "limit_nanodollars": "10",
		}, events[i].Tags)
	}
}
