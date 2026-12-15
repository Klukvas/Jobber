package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/andreypavlenko/jobber/modules/funnel/model"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

type insertFunc func(context.Context, model.Event) error

func (f insertFunc) Insert(ctx context.Context, e model.Event) error { return f(ctx, e) }
func TestRecord(t *testing.T) {
	event := model.Event{UserID: "user", Props: model.CheckoutStarted{Product: model.Pro}}
	var nilRecorder *Recorder
	nilRecorder.Record(t.Context(), event)
	source, cancel := context.WithCancel(t.Context())
	cancel()
	called := false
	rec := New(insertFunc(func(ctx context.Context, e model.Event) error {
		called = true
		require.Equal(t, event, e)
		require.NoError(t, ctx.Err())
		deadline, ok := ctx.Deadline()
		require.True(t, ok)
		require.WithinDuration(t, time.Now().Add(300*time.Millisecond), deadline, 100*time.Millisecond)
		<-ctx.Done()
		require.ErrorIs(t, ctx.Err(), context.DeadlineExceeded)
		return errors.New("db unavailable")
	}), zap.NewNop())
	rec.Record(source, event)
	require.True(t, called)
	called = false
	rec.Record(source, model.Event{UserID: "user", Props: model.PaywallViewed{Resource: "private text"}})
	require.False(t, called)
}
