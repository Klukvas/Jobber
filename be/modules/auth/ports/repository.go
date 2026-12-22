package ports

import (
	"context"

	"github.com/andreypavlenko/jobber/modules/auth/model"
)

// RefreshTokenRepository defines the interface for refresh token data access
type RefreshTokenRepository interface {
	CreateForLogin(ctx context.Context, verifiedHash string, token *model.RefreshToken) error
	Rotate(ctx context.Context, oldHash string, token *model.RefreshToken) error
	GetByTokenHash(ctx context.Context, tokenHash string) (*model.RefreshToken, error)
	Revoke(ctx context.Context, tokenHash string) error
	RevokeAllForUser(ctx context.Context, userID string) error
	DeleteExpired(ctx context.Context) error
}
