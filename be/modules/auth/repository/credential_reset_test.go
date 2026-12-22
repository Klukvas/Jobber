package repository

import (
	"errors"
	"testing"

	userModel "github.com/andreypavlenko/jobber/modules/users/model"
	"github.com/pashagolub/pgxmock/v4"
	"github.com/stretchr/testify/require"
)

const lockUserSQL = `SELECT password_hash FROM users WHERE id = \$1 FOR UPDATE`

func expectUserLock(mock pgxmock.PgxPoolIface, userID string) {
	mock.ExpectBegin()
	mock.ExpectQuery(lockUserSQL).WithArgs(userID).
		WillReturnRows(pgxmock.NewRows([]string{"password_hash"}).AddRow("current"))
}

func TestPasswordResetRepository_CompleteReset(t *testing.T) {
	dbErr := errors.New("db failure")
	steps := []struct {
		name, sql string
		args      []any
	}{
		{"consume", `UPDATE password_reset_tokens SET used_at = .* WHERE user_id = \$1 AND id = \$2 AND code = \$3 AND used_at IS NULL AND expires_at > clock_timestamp`, []any{"u", "id", "123456"}},
		{"password", `UPDATE users SET password_hash = \$2, email_verified = true, .* WHERE id = \$1`, []any{"u", "new"}},
		{"reset codes", `DELETE FROM password_reset_tokens WHERE user_id = \$1 AND used_at IS NULL`, []any{"u"}},
		{"verification codes", `DELETE FROM email_verification_tokens WHERE user_id = \$1 AND used_at IS NULL`, []any{"u"}},
		{"sessions", `UPDATE refresh_tokens SET revoked_at = \$2 WHERE user_id = \$1 AND revoked_at IS NULL`, []any{"u", pgxmock.AnyArg()}},
		{"personal tokens", `UPDATE api_tokens SET revoked_at = .* WHERE user_id = \$1 AND revoked_at IS NULL$`, []any{"u"}},
		{"grants", `UPDATE oauth_grants SET revoked_at = .* WHERE user_id = \$1 AND revoked_at IS NULL`, []any{"u"}},
		{"OAuth tokens", `UPDATE oauth_tokens t SET revoked_at = .* FROM oauth_grants g WHERE t.grant_id = g.id AND g.user_id = \$1 AND t.revoked_at IS NULL`, []any{"u"}},
	}
	cases := []string{"success", "begin", "lock", "unused code missing", "multiple codes", "missing user update", "commit"}
	for _, step := range steps {
		cases = append(cases, step.name)
	}
	for _, name := range cases {
		t.Run(name, func(t *testing.T) {
			mock, err := pgxmock.NewPool()
			require.NoError(t, err)
			defer mock.Close()
			want := dbErr
			switch name {
			case "begin":
				mock.ExpectBegin().WillReturnError(dbErr)
			case "lock":
				mock.ExpectBegin()
				mock.ExpectQuery(lockUserSQL).WithArgs("u").WillReturnError(dbErr)
			default:
				expectUserLock(mock, "u")
				for _, step := range steps {
					exec := mock.ExpectExec(step.sql).WithArgs(step.args...)
					if step.name == name {
						exec.WillReturnError(dbErr)
						break
					}
					if step.name == "consume" && (name == "unused code missing" || name == "multiple codes") {
						var rows int64
						if name == "multiple codes" {
							rows = 2
						}
						exec.WillReturnResult(pgxmock.NewResult("UPDATE", rows))
						want = userModel.ErrInvalidResetToken
						break
					}
					if step.name == "password" && name == "missing user update" {
						exec.WillReturnResult(pgxmock.NewResult("UPDATE", 0))
						break
					}
					exec.WillReturnResult(pgxmock.NewResult("UPDATE", 1))
				}
			}
			if name == "success" {
				mock.ExpectCommit()
				want = nil
			} else if name != "begin" {
				if name == "commit" {
					mock.ExpectCommit().WillReturnError(dbErr)
				}
				mock.ExpectRollback()
			}

			err = NewPasswordResetRepository(mock).CompleteReset(t.Context(), "u", "id", "123456", "new")
			if name == "missing user update" {
				require.ErrorContains(t, err, "password was not updated")
			} else {
				require.ErrorIs(t, err, want)
			}
			require.NoError(t, mock.ExpectationsWereMet())
		})
	}
}
