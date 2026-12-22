//go:build integration

package e2e

import (
	"context"
	"net/http"
	"net/url"
	"testing"
	"time"

	authModel "github.com/andreypavlenko/jobber/modules/auth/model"
	authRepo "github.com/andreypavlenko/jobber/modules/auth/repository"
	authService "github.com/andreypavlenko/jobber/modules/auth/service"
	"github.com/andreypavlenko/jobber/modules/oauth"
	userModel "github.com/andreypavlenko/jobber/modules/users/model"
	userRepo "github.com/andreypavlenko/jobber/modules/users/repository"
	"github.com/stretchr/testify/require"
)

const (
	resetOldPassword   = "before-reset"
	resetNewPassword   = "after-reset"
	resetMCPInitialize = `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"reset-e2e","version":"1"}}}`
)

func resetAccount(t *testing.T, email string) (*oauthFixture, string) {
	t.Helper()
	id := seedUser(t, email, resetOldPassword)
	verifyUserEmail(t, email)
	tokens := loginUser(t, email, resetOldPassword)["tokens"].(map[string]any)
	// Use TestMain's latest schema and a real login cookie for OAuth consent.
	f := oauthFixtureForUser(t, pool, jwtManager, id, tokens["access_token"].(string))
	return f, tokens["refresh_token"].(string)
}

func requestResetCode(t *testing.T, email, id string) string {
	t.Helper()
	resp := doRequest(t, http.MethodPost, "/api/v1/auth/forgot-password", map[string]string{"email": email}, "")
	assertStatus(t, resp, http.StatusAccepted)
	resp.Body.Close()
	var code string
	require.NoError(t, pool.QueryRow(t.Context(), `SELECT code FROM password_reset_tokens WHERE user_id=$1 AND used_at IS NULL`, id).Scan(&code))
	return code
}

func resetCodeExchange(client oauth.Client, code string) url.Values {
	return url.Values{"grant_type": {"authorization_code"}, "client_id": {client.ID}, "code": {code},
		"redirect_uri": {oauthCallback}, "code_verifier": {oauthVerifier}, "resource": {oauthIssuer + "/api/mcp"}}
}

func resetOAuthRefresh(client oauth.Client, tokens oauth.TokenResponse) url.Values {
	return url.Values{"grant_type": {"refresh_token"}, "client_id": {client.ID}, "refresh_token": {tokens.RefreshToken}}
}

func requireInvalidGrant(t *testing.T, f *oauthFixture, values url.Values) {
	t.Helper()
	resp := f.request("POST", "/api/oauth/token", values.Encode(), "application/x-www-form-urlencoded", "")
	require.Equal(t, http.StatusBadRequest, resp.Code)
	require.Contains(t, resp.Body.String(), "invalid_grant")
}

func requireMCPStatus(t *testing.T, f *oauthFixture, status int, tokens ...string) {
	t.Helper()
	for _, token := range tokens {
		require.Equal(t, status, f.request("POST", "/api/mcp", resetMCPInitialize, "application/json", token).Code)
	}
}

func requireRefreshStatus(t *testing.T, token string, status int) {
	t.Helper()
	resp := doRequest(t, http.MethodPost, "/api/v1/auth/refresh", map[string]string{"refresh_token": token}, "")
	assertStatus(t, resp, status)
	resp.Body.Close()
}

func TestIntegrationResetCredentials(t *testing.T) {
	cleanupAll(t)
	ctx := t.Context()
	const email = "reset@example.com"
	f, first := resetAccount(t, email)
	second := loginUser(t, email, resetOldPassword)["tokens"].(map[string]any)["refresh_token"].(string)
	require.NotEqual(t, first, second)
	days := 30
	expiring, _, err := f.pat.Create(ctx, f.userID, "temporary", &days)
	require.NoError(t, err)
	permanent, _, err := f.pat.Create(ctx, f.userID, "permanent", nil)
	require.NoError(t, err)
	a, codeA := f.consent(t)
	b, codeB := f.consent(t)
	pairA := f.exchange(t, resetCodeExchange(a, codeA))
	pairB := f.exchange(t, resetCodeExchange(b, codeB))
	pending := f.authorize(t, a)
	require.NotEmpty(t, pending)
	requireMCPStatus(t, f, http.StatusOK, expiring, permanent, pairA.AccessToken, pairB.AccessToken)

	other, otherSession := resetAccount(t, "unaffected@example.com")
	otherPAT, _, err := other.pat.Create(ctx, other.userID, "unaffected", nil)
	require.NoError(t, err)
	otherPair := other.exchange(t, resetCodeExchange(a, other.authorize(t, a)))

	_, err = pool.Exec(ctx, `INSERT INTO google_calendar_tokens (user_id, token_blob, token_nonce) VALUES ($1,'blob','nonce')`, f.userID)
	require.NoError(t, err)
	_, err = pool.Exec(ctx, `INSERT INTO shared_stats (id,user_id,token,snapshot) VALUES (gen_random_uuid(),$1,'share','{}')`, f.userID)
	require.NoError(t, err)
	_, err = pool.Exec(ctx, `UPDATE users SET email_verified=false WHERE id=$1`, f.userID)
	require.NoError(t, err)
	code := requestResetCode(t, email, f.userID)
	_, err = pool.Exec(ctx, `INSERT INTO password_reset_tokens (user_id,code,expires_at,created_at)
		VALUES ($1,'000000',now()+interval '5 minutes',now()-interval '1 minute')`, f.userID)
	require.NoError(t, err)
	body := map[string]string{"email": email, "code": code, "password": resetNewPassword}
	resp := doRequest(t, http.MethodPost, "/api/v1/auth/reset-password", body, "")
	assertStatus(t, resp, http.StatusOK)
	require.Empty(t, resp.Cookies())
	require.NotContains(t, readBody(t, resp), "token")

	var verified, preserved bool
	var unused, sessions, grants, tokens int
	require.NoError(t, pool.QueryRow(ctx, `SELECT email_verified,
		EXISTS(SELECT FROM google_calendar_tokens WHERE user_id=$1 AND token_blob='blob' AND token_nonce='nonce')
		AND EXISTS(SELECT FROM shared_stats WHERE user_id=$1 AND token='share' AND snapshot='{}'::jsonb),
		(SELECT count(*) FROM password_reset_tokens WHERE user_id=$1 AND used_at IS NULL),
		(SELECT count(*) FROM refresh_tokens WHERE user_id=$1 AND revoked_at IS NULL),
		(SELECT count(*) FROM oauth_grants WHERE user_id=$1 AND revoked_at IS NOT NULL),
		(SELECT count(*) FROM oauth_tokens t JOIN oauth_grants g ON g.id=t.grant_id WHERE g.user_id=$1 AND t.revoked_at IS NOT NULL)
		FROM users WHERE id=$1`, f.userID).Scan(&verified, &preserved, &unused, &sessions, &grants, &tokens))
	require.True(t, verified)
	require.True(t, preserved)
	require.Zero(t, unused)
	require.Zero(t, sessions)
	require.Equal(t, 2, grants)
	require.Equal(t, 4, tokens)
	// Stateless access JWTs keep only their original, bounded lifetime.
	claims, err := jwtManager.ValidateAccessToken(f.cookie)
	require.NoError(t, err)
	require.Equal(t, f.userID, claims.UserID)
	require.LessOrEqual(t, claims.ExpiresAt.Sub(claims.IssuedAt.Time), 15*time.Minute)
	requireRefreshStatus(t, first, http.StatusUnauthorized)
	requireRefreshStatus(t, second, http.StatusUnauthorized)
	requireMCPStatus(t, f, http.StatusUnauthorized, expiring, permanent, pairA.AccessToken, pairB.AccessToken)
	requireInvalidGrant(t, f, resetOAuthRefresh(a, pairA))
	requireInvalidGrant(t, f, resetOAuthRefresh(b, pairB))
	requireInvalidGrant(t, f, resetCodeExchange(a, pending))

	requireRefreshStatus(t, otherSession, http.StatusOK)
	requireMCPStatus(t, other, http.StatusOK, otherPAT, otherPair.AccessToken)
	other.exchange(t, resetOAuthRefresh(a, otherPair))
	resp = doRequest(t, http.MethodPost, "/api/v1/auth/reset-password", body, "")
	assertStatus(t, resp, http.StatusBadRequest)
	assertErrorCode(t, resp, "INVALID_RESET_TOKEN")
	resp = doRequest(t, http.MethodPost, "/api/v1/auth/login", map[string]string{"email": email, "password": resetOldPassword}, "")
	assertStatus(t, resp, http.StatusUnauthorized)
	assertErrorCode(t, resp, "INVALID_CREDENTIALS")
	f.cookie = loginUser(t, email, resetNewPassword)["tokens"].(map[string]any)["access_token"].(string)
	reconnected := f.exchange(t, resetCodeExchange(a, f.authorize(t, a)))
	requireMCPStatus(t, f, http.StatusOK, reconnected.AccessToken)
}

// Hold a token row until reset has locked the user and grant and reached its
// last update. PostgreSQL's wait graph gives a barrier independent of bcrypt speed.
func TestIntegrationResetInFlight(t *testing.T) {
	for _, outcome := range []string{"rollback", "commit"} {
		t.Run(outcome, func(t *testing.T) {
			cleanupAll(t)
			ctx, cancel := context.WithTimeout(t.Context(), 15*time.Second)
			defer cancel()
			const email = "in-flight@example.com"
			f, session := resetAccount(t, email)
			pat, _, err := f.pat.Create(ctx, f.userID, "permanent", nil)
			require.NoError(t, err)
			client, code := f.consent(t)
			pair := f.exchange(t, resetCodeExchange(client, code))
			pending := f.authorize(t, client)
			resetCode := requestResetCode(t, email, f.userID)
			svc := authService.NewAuthService(authService.AuthServiceConfig{
				UserRepo:          userRepo.NewUserRepository(pool),
				TokenRepo:         authRepo.NewRefreshTokenRepository(pool),
				PasswordResetRepo: authRepo.NewPasswordResetRepository(pool),
				JWTManager:        jwtManager,
				AccessExpiry:      15 * time.Minute,
				RefreshExpiry:     7 * 24 * time.Hour,
			})

			blocker, err := pool.Begin(ctx)
			require.NoError(t, err)
			defer blocker.Rollback(ctx) //nolint:errcheck
			var grantID string
			require.NoError(t, blocker.QueryRow(ctx, `SELECT t.grant_id FROM oauth_tokens t
				JOIN oauth_grants g ON g.id=t.grant_id WHERE g.user_id=$1 AND t.kind='access' FOR UPDATE OF t`,
				f.userID).Scan(&grantID))
			pid := int32(blocker.Conn().PgConn().PID())
			waitForBlocked := func(want int) {
				t.Helper()
				// Include waiters queued behind another waiter on the same row.
				require.Eventually(t, func() bool {
					var count int
					err := pool.QueryRow(ctx, `WITH RECURSIVE blocked(pid) AS (
						SELECT $1::int UNION
						SELECT a.pid FROM pg_stat_activity a JOIN blocked b ON b.pid=ANY(pg_blocking_pids(a.pid))
						WHERE a.datname=current_database()
					) SELECT count(*)-1 FROM blocked`, pid).Scan(&count)
					return err == nil && count == want
				}, 5*time.Second, 20*time.Millisecond)
			}
			run := func(fn func() error) <-chan error {
				done := make(chan error, 1)
				go func() { done <- fn() }()
				return done
			}
			result := func(done <-chan error) error {
				t.Helper()
				select {
				case err := <-done:
					return err
				case <-ctx.Done():
					t.Fatal("timed out waiting for auth operation")
					return ctx.Err()
				}
			}
			resetCtx, stopReset := context.WithCancel(ctx)
			defer stopReset()
			reset := run(func() error { return svc.ResetPassword(resetCtx, email, resetCode, resetNewPassword) })
			waitForBlocked(1)
			if outcome == "rollback" {
				stopReset()
				require.ErrorContains(t, result(reset), "revoke OAuth tokens")
				require.NoError(t, blocker.Rollback(ctx))
				var attempts int
				require.NoError(t, pool.QueryRow(ctx, `SELECT attempts FROM password_reset_tokens
					WHERE user_id=$1 AND code=$2 AND used_at IS NULL`, f.userID, resetCode).Scan(&attempts))
				require.Equal(t, 1, attempts)
				loginUser(t, email, resetOldPassword)
				requireRefreshStatus(t, session, http.StatusOK)
				requireMCPStatus(t, f, http.StatusOK, pat, pair.AccessToken)
				f.exchange(t, resetOAuthRefresh(client, pair))
				f.exchange(t, resetCodeExchange(client, pending))
				require.NoError(t, svc.ResetPassword(ctx, email, resetCode, resetNewPassword))
				return
			}

			login := run(func() error {
				_, _, err := svc.Login(ctx, &authModel.LoginRequest{Email: email, Password: resetOldPassword})
				return err
			})
			refresh := run(func() error {
				_, err := svc.RefreshTokens(ctx, session)
				return err
			})
			exchange := run(func() error {
				_, err := f.service.Token(ctx, oauth.ExchangeRequest{
					Kind: "authorization_code", ClientID: client.ID, Credential: pending,
					RedirectURI: oauthCallback, Verifier: oauthVerifier,
				})
				return err
			})
			// A second request can read the original unused code before the
			// first reset commits. Only one transaction may consume it.
			replay := run(func() error { return svc.ResetPassword(ctx, email, resetCode, "another-password") })
			waitForBlocked(5)
			require.NoError(t, blocker.Rollback(ctx))
			require.NoError(t, result(reset))
			require.ErrorIs(t, result(login), userModel.ErrInvalidCredentials)
			require.ErrorIs(t, result(refresh), authModel.ErrInvalidRefreshToken)
			require.ErrorIs(t, result(exchange), oauth.ErrInvalidGrant)
			require.ErrorIs(t, result(replay), userModel.ErrInvalidResetToken)
			assertOAuthGrantRevoked(t, f, grantID)
			var active int
			require.NoError(t, pool.QueryRow(ctx, `SELECT count(*) FROM refresh_tokens WHERE user_id=$1 AND revoked_at IS NULL`, f.userID).Scan(&active))
			require.Zero(t, active)
		})
	}
}
