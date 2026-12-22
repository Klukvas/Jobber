package repository

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/andreypavlenko/jobber/modules/auth/model"
	userModel "github.com/andreypavlenko/jobber/modules/users/model"
	"github.com/jackc/pgx/v5"
	"github.com/pashagolub/pgxmock/v4"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRefreshTokenRepository_CreateForLogin(t *testing.T) {
	t.Run("creates refresh token and assigns generated id", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		token := &model.RefreshToken{
			UserID:    "user-123",
			TokenHash: "hash123",
			ExpiresAt: time.Now().Add(24 * time.Hour),
			CreatedAt: time.Now(),
		}

		expectUserLock(mock, "user-123")
		mock.ExpectExec("INSERT INTO refresh_tokens").
			WithArgs(pgxmock.AnyArg(), token.UserID, token.TokenHash, token.ExpiresAt, token.CreatedAt).
			WillReturnResult(pgxmock.NewResult("INSERT", 1))

		mock.ExpectCommit()
		repo := NewRefreshTokenRepository(mock)
		err = repo.CreateForLogin(t.Context(), "current", token)

		require.NoError(t, err)
		assert.NotEmpty(t, token.ID, "Create must assign a generated id")
		require.NoError(t, mock.ExpectationsWereMet())
	})

	t.Run("propagates db error", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		dbErr := errors.New("insert failed")
		expectUserLock(mock, "user-123")
		mock.ExpectExec("INSERT INTO refresh_tokens").
			WithArgs(pgxmock.AnyArg(), "user-123", "hash", pgxmock.AnyArg(), pgxmock.AnyArg()).
			WillReturnError(dbErr)

		mock.ExpectRollback()
		repo := NewRefreshTokenRepository(mock)
		err = repo.CreateForLogin(t.Context(), "current", &model.RefreshToken{
			UserID:    "user-123",
			TokenHash: "hash",
			ExpiresAt: time.Now(),
			CreatedAt: time.Now(),
		})

		assert.ErrorIs(t, err, dbErr)
		assert.NotErrorIs(t, err, userModel.ErrInvalidCredentials)
		require.NoError(t, mock.ExpectationsWereMet())
	})

	t.Run("reset changed the password after verification", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()
		expectUserLock(mock, "user-123")
		mock.ExpectRollback()

		err = NewRefreshTokenRepository(mock).CreateForLogin(t.Context(), "stale", &model.RefreshToken{UserID: "user-123"})
		require.ErrorIs(t, err, userModel.ErrInvalidCredentials)
		require.NoError(t, mock.ExpectationsWereMet())
	})
}

func TestRefreshTokenRepository_GetByTokenHash(t *testing.T) {
	t.Run("returns token successfully", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		expected := &model.RefreshToken{
			ID:        "token-1",
			UserID:    "user-123",
			TokenHash: "hash123",
			ExpiresAt: time.Now().Add(24 * time.Hour),
			CreatedAt: time.Now(),
		}

		rows := pgxmock.NewRows([]string{
			"id", "user_id", "token_hash", "expires_at", "created_at", "revoked_at",
		}).AddRow(expected.ID, expected.UserID, expected.TokenHash, expected.ExpiresAt, expected.CreatedAt, nil)

		mock.ExpectQuery("SELECT id, user_id, token_hash, expires_at, created_at, revoked_at").
			WithArgs(expected.TokenHash).
			WillReturnRows(rows)

		repo := NewRefreshTokenRepository(mock)
		token, err := repo.GetByTokenHash(context.Background(), expected.TokenHash)

		require.NoError(t, err)
		assert.Equal(t, expected.ID, token.ID)
		assert.Equal(t, expected.UserID, token.UserID)
		assert.Equal(t, expected.TokenHash, token.TokenHash)
		assert.Nil(t, token.RevokedAt)
		require.NoError(t, mock.ExpectationsWereMet())
	})

	t.Run("returns not-found error when no rows", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		mock.ExpectQuery("SELECT id, user_id, token_hash, expires_at, created_at, revoked_at").
			WithArgs("nope").
			WillReturnError(pgx.ErrNoRows)

		repo := NewRefreshTokenRepository(mock)
		token, err := repo.GetByTokenHash(context.Background(), "nope")

		assert.Nil(t, token)
		require.Error(t, err)
		assert.Equal(t, "token not found", err.Error())
		require.NoError(t, mock.ExpectationsWereMet())
	})

	t.Run("propagates generic db error", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		mock.ExpectQuery("SELECT id, user_id, token_hash, expires_at, created_at, revoked_at").
			WithArgs("hash").
			WillReturnError(errors.New("db down"))

		repo := NewRefreshTokenRepository(mock)
		token, err := repo.GetByTokenHash(context.Background(), "hash")

		assert.Nil(t, token)
		require.Error(t, err)
		assert.Equal(t, "db down", err.Error())
		require.NoError(t, mock.ExpectationsWereMet())
	})
}

func TestRefreshTokenRepository_Revoke(t *testing.T) {
	t.Run("revokes token successfully", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		mock.ExpectExec("UPDATE refresh_tokens").
			WithArgs("hash123", pgxmock.AnyArg()).
			WillReturnResult(pgxmock.NewResult("UPDATE", 1))

		repo := NewRefreshTokenRepository(mock)
		err = repo.Revoke(context.Background(), "hash123")

		require.NoError(t, err)
		require.NoError(t, mock.ExpectationsWereMet())
	})

	t.Run("propagates db error", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		mock.ExpectExec("UPDATE refresh_tokens").
			WithArgs("hash123", pgxmock.AnyArg()).
			WillReturnError(errors.New("boom"))

		repo := NewRefreshTokenRepository(mock)
		err = repo.Revoke(context.Background(), "hash123")

		assert.Error(t, err)
		require.NoError(t, mock.ExpectationsWereMet())
	})
}

func TestRefreshTokenRepository_Rotate(t *testing.T) {
	dbErr := errors.New("db failure")
	for _, tt := range []struct {
		name                 string
		rows                 int64
		revokeErr, insertErr error
	}{
		{name: "commits rotation", rows: 1},
		{name: "already revoked or expired"},
		{name: "multiple matching tokens", rows: 2},
		{name: "failed revocation", revokeErr: dbErr},
		{name: "failed insert restores old token", rows: 1, insertErr: dbErr},
	} {
		t.Run(tt.name, func(t *testing.T) {
			mock, err := pgxmock.NewPool()
			require.NoError(t, err)
			defer mock.Close()
			token := model.NewRefreshToken("user-123", "new", time.Now().Add(time.Hour))
			expectUserLock(mock, token.UserID)
			revoke := mock.ExpectExec(`UPDATE refresh_tokens SET revoked_at = .* WHERE user_id = .+ AND token_hash = .+ AND revoked_at IS NULL AND expires_at > clock_timestamp`).
				WithArgs(token.UserID, "old")
			if tt.revokeErr != nil {
				revoke.WillReturnError(tt.revokeErr)
			} else {
				revoke.WillReturnResult(pgxmock.NewResult("UPDATE", tt.rows))
			}
			if tt.rows == 1 {
				insert := mock.ExpectExec("INSERT INTO refresh_tokens").
					WithArgs(pgxmock.AnyArg(), token.UserID, token.TokenHash, token.ExpiresAt, token.CreatedAt)
				if tt.insertErr != nil {
					insert.WillReturnError(tt.insertErr)
				} else {
					insert.WillReturnResult(pgxmock.NewResult("INSERT", 1))
				}
			}
			success := tt.rows == 1 && tt.insertErr == nil
			if success {
				mock.ExpectCommit()
			} else {
				mock.ExpectRollback()
			}
			err = NewRefreshTokenRepository(mock).Rotate(t.Context(), "old", token)
			switch {
			case success:
				require.NoError(t, err)
			case tt.insertErr != nil || tt.revokeErr != nil:
				require.ErrorIs(t, err, dbErr)
				require.NotErrorIs(t, err, model.ErrInvalidRefreshToken)
			case tt.rows > 1:
				require.Error(t, err)
				require.NotErrorIs(t, err, model.ErrInvalidRefreshToken)
			default:
				require.ErrorIs(t, err, model.ErrInvalidRefreshToken)
			}
			require.NoError(t, mock.ExpectationsWereMet())
		})
	}
}

func TestRefreshTokenRepository_RevokeAllForUser(t *testing.T) {
	t.Run("revokes all tokens for user successfully", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		mock.ExpectExec("UPDATE refresh_tokens").
			WithArgs("user-123", pgxmock.AnyArg()).
			WillReturnResult(pgxmock.NewResult("UPDATE", 3))

		repo := NewRefreshTokenRepository(mock)
		err = repo.RevokeAllForUser(context.Background(), "user-123")

		require.NoError(t, err)
		require.NoError(t, mock.ExpectationsWereMet())
	})
}

func TestRefreshTokenRepository_DeleteExpired(t *testing.T) {
	t.Run("deletes expired tokens successfully", func(t *testing.T) {
		mock, err := pgxmock.NewPool()
		require.NoError(t, err)
		defer mock.Close()

		mock.ExpectExec("DELETE FROM refresh_tokens").
			WithArgs(pgxmock.AnyArg()).
			WillReturnResult(pgxmock.NewResult("DELETE", 5))

		repo := NewRefreshTokenRepository(mock)
		err = repo.DeleteExpired(context.Background())

		require.NoError(t, err)
		require.NoError(t, mock.ExpectationsWereMet())
	})
}

func TestRefreshToken_IsValid(t *testing.T) {
	t.Run("returns true for valid token", func(t *testing.T) {
		token := &model.RefreshToken{ExpiresAt: time.Now().Add(24 * time.Hour), RevokedAt: nil}
		assert.True(t, token.IsValid())
	})

	t.Run("returns false for expired token", func(t *testing.T) {
		token := &model.RefreshToken{ExpiresAt: time.Now().Add(-24 * time.Hour), RevokedAt: nil}
		assert.False(t, token.IsValid())
	})

	t.Run("returns false for revoked token", func(t *testing.T) {
		revokedAt := time.Now()
		token := &model.RefreshToken{ExpiresAt: time.Now().Add(24 * time.Hour), RevokedAt: &revokedAt}
		assert.False(t, token.IsValid())
	})
}
