package service

import (
	"context"
	"time"

	"github.com/andreypavlenko/jobber/modules/funnel/model"
	"go.uber.org/zap"
)

type Store interface {
	Insert(context.Context, model.Event) error
}
type Recorder struct {
	store  Store
	logger *zap.Logger
}

func New(store Store, logger *zap.Logger) *Recorder { return &Recorder{store, logger} }
func (r *Recorder) Record(ctx context.Context, e model.Event) {
	if r == nil || r.store == nil || !e.Valid() {
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 300*time.Millisecond)
	defer cancel()
	if err := r.store.Insert(ctx, e); err != nil && r.logger != nil {
		r.logger.Warn("record product event", zap.String("event", e.Props.Name()), zap.String("user_id", e.UserID), zap.Error(err))
	}
}
