package repository

import (
	"context"
	"encoding/json"

	"github.com/andreypavlenko/jobber/modules/funnel/model"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repository struct{ db *pgxpool.Pool }

func New(db *pgxpool.Pool) *Repository { return &Repository{db} }
func (r *Repository) Insert(ctx context.Context, e model.Event) error {
	props, err := json.Marshal(e.Props)
	if err != nil {
		return err
	}
	_, err = r.db.Exec(ctx, `INSERT INTO product_events(user_id,name,props,dedupe_key)
 VALUES ($1,$2,$3,NULLIF($4,''))
 ON CONFLICT (name,dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`, e.UserID, e.Props.Name(), props, e.DedupeKey)
	return err
}
