//go:build integration

package e2e

import (
	"net/http"
	"strconv"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestIntegrationAuthOrigin(t *testing.T) {
	const register = "/api/v1/auth/register"
	t.Run("trusted JSON reaches validation", func(t *testing.T) {
		resp := doRequest(t, http.MethodPost, register, struct{}{}, "")
		assertStatus(t, resp, http.StatusBadRequest)
		assertErrorCode(t, resp, "VALIDATION_ERROR")
	})

	t.Run("no origin or referer", func(t *testing.T) {
		resp := doRequest(t, http.MethodPost, register, struct{}{}, "", withoutOrigin)
		assertStatus(t, resp, http.StatusForbidden)
		assertErrorCode(t, resp, "ORIGIN_NOT_ALLOWED")
	})

	t.Run("trusted plain text", func(t *testing.T) {
		resp := doRequest(t, http.MethodPost, register, struct{}{}, "", func(req *http.Request) {
			req.Header.Set("Content-Type", "text/plain")
		})
		assertStatus(t, resp, http.StatusUnsupportedMediaType)
		assertErrorCode(t, resp, "INVALID_CONTENT_TYPE")
	})

	t.Run("referer fallback", func(t *testing.T) {
		resp := doRequest(t, http.MethodPost, register, struct{}{}, "", withoutOrigin, func(req *http.Request) {
			req.Header.Set("Referer", webOrigin+"/register?next=/app")
		})
		assertStatus(t, resp, http.StatusBadRequest)
		assertErrorCode(t, resp, "VALIDATION_ERROR")
	})

	t.Run("configured Store origin reaches login", func(t *testing.T) {
		resp := doRequest(t, http.MethodPost, "/api/v1/auth/login", struct{}{}, "", func(req *http.Request) {
			req.Header.Set("Origin", storeOrigin)
		})
		assertStatus(t, resp, http.StatusBadRequest)
		require.Equal(t, storeOrigin, resp.Header.Get("Access-Control-Allow-Origin"))
		assertErrorCode(t, resp, "VALIDATION_ERROR")
	})
}

func TestIntegrationAuthLegacyCookies(t *testing.T) {
	cleanupAll(t)
	const email = "legacy@example.com"
	seedUser(t, email, "securepass123")
	verifyUserEmail(t, email)

	resp := doRequest(t, http.MethodPost, "/api/v1/auth/login", map[string]string{
		"email": email, "password": "securepass123",
	}, "")
	assertStatus(t, resp, http.StatusOK)
	resp.Body.Close()

	for _, path := range []string{"/api/v1/auth/refresh", "/api/v1/auth/logout"} {
		cookies := resp.Cookies()
		require.NotEmpty(t, cookies)
		resp = doRequest(t, http.MethodPost, path, nil, "", func(req *http.Request) {
			req.Header.Del("Content-Type")
			for _, cookie := range cookies {
				req.AddCookie(cookie)
			}
		})
		assertStatus(t, resp, http.StatusOK)
		resp.Body.Close()
	}
}

func TestIntegrationAuthPreflight(t *testing.T) {
	for _, origin := range []string{webOrigin, storeOrigin, "https://other.test"} {
		t.Run(origin, func(t *testing.T) {
			resp := doRequest(t, http.MethodOptions, "/api/v1/auth/logout", nil, "", func(req *http.Request) {
				req.Header.Del("Content-Type")
				req.Header.Set("Origin", origin)
				req.Header.Set("Access-Control-Request-Method", http.MethodPost)
				req.Header.Set("Access-Control-Request-Headers", "content-type")
			})
			defer resp.Body.Close()
			assertStatus(t, resp, http.StatusNoContent)
			require.Contains(t, resp.Header.Get("Access-Control-Allow-Methods"), "POST")
			require.Contains(t, resp.Header.Get("Access-Control-Allow-Headers"), "Content-Type")
			if origin == webOrigin || origin == storeOrigin {
				require.Equal(t, origin, resp.Header.Get("Access-Control-Allow-Origin"))
				require.Equal(t, "true", resp.Header.Get("Access-Control-Allow-Credentials"))
			} else {
				require.Empty(t, resp.Header.Get("Access-Control-Allow-Origin"))
				require.Empty(t, resp.Header.Get("Access-Control-Allow-Credentials"))
			}
		})
	}
}

func TestIntegrationAuthRateLimit(t *testing.T) {
	// Exhaust only the target bucket. The general limiter must still allow
	// requests through to the email and code limiters.
	for _, tt := range []struct {
		prefix, ip, route string
		limit             int
	}{
		{"test_auth", "192.0.2.10", "register", testAuthLimit},
		{"test_email_send", "192.0.2.11", "forgot-password", testEmailLimit},
		{"test_code_verify", "192.0.2.12", "reset-password", testCodeLimit},
	} {
		t.Run(tt.route, func(t *testing.T) {
			key := "ratelimit:" + tt.prefix + ":" + tt.ip
			require.NoError(t, rdb.Set(t.Context(), key, tt.limit, time.Minute).Err())
			client := func(req *http.Request) { req.Header.Set("X-Forwarded-For", tt.ip) }
			path := "/api/v1/auth/" + tt.route

			resp := doRequest(t, http.MethodPost, path, struct{}{}, "", client, withoutOrigin)
			assertStatus(t, resp, http.StatusForbidden)
			assertErrorCode(t, resp, "ORIGIN_NOT_ALLOWED")

			resp = doRequest(t, http.MethodPost, path, struct{}{}, "", client)
			assertStatus(t, resp, http.StatusTooManyRequests)
			assertErrorCode(t, resp, "RATE_LIMIT_EXCEEDED")
			retryAfter, err := strconv.Atoi(resp.Header.Get("Retry-After"))
			require.NoError(t, err)
			require.Positive(t, retryAfter)
		})
	}
}
