package repository

import (
	"context"
	"errors"
	"fmt"

	userModel "github.com/andreypavlenko/jobber/modules/users/model"
	"github.com/jackc/pgx/v5"
)

// Login, refresh rotation and reset serialize on the same row. The next
// operation sees the committed password and credentials of the previous one.
func withLockedUser(ctx context.Context, db PgxDB, userID string, action func(pgx.Tx, string) error) (err error) {
	tx, err := db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin auth transaction: %w", err)
	}
	committed := false
	defer func() {
		if !committed {
			if rollbackErr := tx.Rollback(ctx); rollbackErr != nil && !errors.Is(rollbackErr, pgx.ErrTxClosed) {
				err = errors.Join(err, fmt.Errorf("rollback auth transaction: %w", rollbackErr))
			}
		}
	}()

	var hash string
	if err := tx.QueryRow(ctx, `SELECT password_hash FROM users WHERE id = $1 FOR UPDATE`, userID).Scan(&hash); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return userModel.ErrInvalidCredentials
		}
		return fmt.Errorf("lock user: %w", err)
	}
	if err := action(tx, hash); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit auth transaction: %w", err)
	}
	committed = true
	return nil
}

// CompleteReset writes the users, API token and OAuth tables directly because
// their standalone repository calls cannot share this transaction.
func (r *PasswordResetRepository) CompleteReset(ctx context.Context, userID, tokenID, code, passwordHash string) error {
	return withLockedUser(ctx, r.pool, userID, func(tx pgx.Tx, _ string) error {
		// NOW() would use the transaction start time, before waiting for the lock.
		tag, err := tx.Exec(ctx, `UPDATE password_reset_tokens SET used_at = clock_timestamp()
			WHERE user_id = $1 AND id = $2 AND code = $3 AND used_at IS NULL AND expires_at > clock_timestamp()`,
			userID, tokenID, code)
		if err != nil {
			return fmt.Errorf("consume reset code: %w", err)
		}
		if tag.RowsAffected() != 1 {
			return userModel.ErrInvalidResetToken
		}

		tag, err = tx.Exec(ctx, `UPDATE users SET password_hash = $2, email_verified = true, updated_at = now()
			WHERE id = $1`, userID, passwordHash)
		if err != nil {
			return fmt.Errorf("update password: %w", err)
		}
		if tag.RowsAffected() != 1 {
			return errors.New("password was not updated")
		}

		// Reset proves inbox ownership, so retain the existing cleanup of unused
		// verification codes alongside the remaining reset codes.
		if err := NewPasswordResetRepository(tx).DeleteForUser(ctx, userID); err != nil {
			return fmt.Errorf("delete reset codes: %w", err)
		}
		if err := NewEmailVerificationRepository(tx).DeleteForUser(ctx, userID); err != nil {
			return fmt.Errorf("delete verification codes: %w", err)
		}
		if err := NewRefreshTokenRepository(tx).RevokeAllForUser(ctx, userID); err != nil {
			return fmt.Errorf("revoke refresh tokens: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE api_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, userID); err != nil {
			return fmt.Errorf("revoke API tokens: %w", err)
		}

		// Updating grants locks them before tokens, matching OAuth exchange and
		// invalidating pending codes. A separate statement sees any tokens an
		// exchange committed while we waited for its grant lock.
		if _, err := tx.Exec(ctx, `UPDATE oauth_grants SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, userID); err != nil {
			return fmt.Errorf("revoke OAuth grants: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE oauth_tokens t SET revoked_at = now() FROM oauth_grants g
			WHERE t.grant_id = g.id AND g.user_id = $1 AND t.revoked_at IS NULL`, userID); err != nil {
			return fmt.Errorf("revoke OAuth tokens: %w", err)
		}
		return nil
	})
}
