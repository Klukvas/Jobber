package repository

import (
	"context"
	"errors"
	"time"

	"github.com/andreypavlenko/jobber/modules/auth/model"
	userModel "github.com/andreypavlenko/jobber/modules/users/model"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// RefreshTokenRepository implements ports.RefreshTokenRepository
type RefreshTokenRepository struct {
	pool PgxDB
}

// NewRefreshTokenRepository creates a new refresh token repository
func NewRefreshTokenRepository(pool PgxDB) *RefreshTokenRepository {
	return &RefreshTokenRepository{pool: pool}
}

// CreateForLogin checks that a concurrent reset hasn't replaced the verified hash.
func (r *RefreshTokenRepository) CreateForLogin(ctx context.Context, verifiedHash string, token *model.RefreshToken) error {
	return withLockedUser(ctx, r.pool, token.UserID, func(tx pgx.Tx, currentHash string) error {
		if currentHash != verifiedHash {
			return userModel.ErrInvalidCredentials
		}
		return insertRefreshToken(ctx, tx, token)
	})
}

// Rotate consumes the old token only if the replacement can be persisted.
func (r *RefreshTokenRepository) Rotate(ctx context.Context, oldHash string, token *model.RefreshToken) error {
	return withLockedUser(ctx, r.pool, token.UserID, func(tx pgx.Tx, _ string) error {
		tag, err := tx.Exec(ctx, `UPDATE refresh_tokens SET revoked_at = clock_timestamp()
			WHERE user_id = $1 AND token_hash = $2 AND revoked_at IS NULL AND expires_at > clock_timestamp()`,
			token.UserID, oldHash)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return model.ErrInvalidRefreshToken
		}
		if tag.RowsAffected() != 1 {
			return errors.New("multiple refresh tokens matched rotation")
		}
		return insertRefreshToken(ctx, tx, token)
	})
}

func insertRefreshToken(ctx context.Context, tx pgx.Tx, token *model.RefreshToken) error {
	query := `
		INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at)
		VALUES ($1, $2, $3, $4, $5)
	`

	token.ID = uuid.New().String()

	tag, err := tx.Exec(ctx, query,
		token.ID,
		token.UserID,
		token.TokenHash,
		token.ExpiresAt,
		token.CreatedAt,
	)

	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errors.New("refresh token was not stored")
	}
	return nil
}

// GetByTokenHash retrieves a refresh token by its hash
func (r *RefreshTokenRepository) GetByTokenHash(ctx context.Context, tokenHash string) (*model.RefreshToken, error) {
	query := `
		SELECT id, user_id, token_hash, expires_at, created_at, revoked_at
		FROM refresh_tokens
		WHERE token_hash = $1
	`

	token := &model.RefreshToken{}
	err := r.pool.QueryRow(ctx, query, tokenHash).Scan(
		&token.ID,
		&token.UserID,
		&token.TokenHash,
		&token.ExpiresAt,
		&token.CreatedAt,
		&token.RevokedAt,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("token not found")
		}
		return nil, err
	}

	return token, nil
}

// Revoke revokes a refresh token
func (r *RefreshTokenRepository) Revoke(ctx context.Context, tokenHash string) error {
	query := `
		UPDATE refresh_tokens
		SET revoked_at = $2
		WHERE token_hash = $1 AND revoked_at IS NULL
	`

	_, err := r.pool.Exec(ctx, query, tokenHash, time.Now().UTC())
	return err
}

// RevokeAllForUser revokes all refresh tokens for a user
func (r *RefreshTokenRepository) RevokeAllForUser(ctx context.Context, userID string) error {
	query := `
		UPDATE refresh_tokens
		SET revoked_at = $2
		WHERE user_id = $1 AND revoked_at IS NULL
	`

	_, err := r.pool.Exec(ctx, query, userID, time.Now().UTC())
	return err
}

// DeleteExpired deletes expired refresh tokens
func (r *RefreshTokenRepository) DeleteExpired(ctx context.Context) error {
	query := `
		DELETE FROM refresh_tokens
		WHERE expires_at < $1
	`

	_, err := r.pool.Exec(ctx, query, time.Now().UTC())
	return err
}
