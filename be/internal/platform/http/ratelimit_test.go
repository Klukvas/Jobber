package http

import (
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

func setupRateLimitTest(t *testing.T) (*miniredis.Miniredis, *redis.Client) {
	t.Helper()
	mr := miniredis.RunT(t)
	rdb := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	return mr, rdb
}

func TestAbortRateLimit(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, test := range []struct {
		name     string
		standard bool
		body     string
	}{
		{"standard", true, `{"error_code":"RATE_LIMIT_EXCEEDED","error_message":"Too many requests, please try again later"}`},
		{"legacy", false, `{"code":"RATE_LIMIT_EXCEEDED","message":"Too many requests, please try again later"}`},
	} {
		t.Run(test.name, func(t *testing.T) {
			response := httptest.NewRecorder()
			ctx, _ := gin.CreateTestContext(response)
			abortRateLimit(ctx, RateLimitConfig{StandardErrorResponse: test.standard}, 42)
			require.Equal(t, http.StatusTooManyRequests, response.Code)
			require.Equal(t, "42", response.Header().Get("Retry-After"))
			require.JSONEq(t, test.body, response.Body.String())
			require.True(t, ctx.IsAborted())
		})
	}
}

func TestRateLimitMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	cfg := RateLimitConfig{
		MaxRequests: 3,
		Window:      1 * time.Minute,
		KeyPrefix:   "test",
	}

	t.Run("allows requests under limit", func(t *testing.T) {
		_, rdb := setupRateLimitTest(t)

		router := gin.New()
		router.Use(RateLimitMiddleware(rdb, cfg, logger))
		router.GET("/ping", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"message": "pong"})
		})

		for i := range cfg.MaxRequests {
			req := httptest.NewRequest(http.MethodGet, "/ping", nil)
			req.RemoteAddr = "192.168.1.1:1234"
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)

			assert.Equal(t, http.StatusOK, w.Code, "request %d should be allowed", i+1)
		}
	})

	t.Run("blocks requests over limit", func(t *testing.T) {
		_, rdb := setupRateLimitTest(t)

		router := gin.New()
		router.Use(RateLimitMiddleware(rdb, cfg, logger))
		router.GET("/ping", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"message": "pong"})
		})

		// Exhaust the limit
		for range cfg.MaxRequests {
			req := httptest.NewRequest(http.MethodGet, "/ping", nil)
			req.RemoteAddr = "192.168.1.1:1234"
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			require.Equal(t, http.StatusOK, w.Code)
		}

		// Next request should be blocked
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.RemoteAddr = "192.168.1.1:1234"
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusTooManyRequests, w.Code)
	})

	t.Run("standard error reports remaining window rounded up", func(t *testing.T) {
		mr, rdb := setupRateLimitTest(t)
		router := gin.New()
		router.Use(RateLimitMiddleware(rdb, RateLimitConfig{
			MaxRequests:           1,
			Window:                time.Minute,
			KeyPrefix:             "auth",
			StandardErrorResponse: true,
		}, logger))
		router.GET("/ping", func(c *gin.Context) { c.Status(http.StatusOK) })
		send := func() *httptest.ResponseRecorder {
			w := httptest.NewRecorder()
			router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/ping", nil))
			return w
		}

		first := send()
		require.Equal(t, http.StatusOK, first.Code)
		assert.Empty(t, first.Header().Get("Retry-After"))
		mr.FastForward(12500 * time.Millisecond)
		blocked := send()
		require.Equal(t, http.StatusTooManyRequests, blocked.Code)
		assert.JSONEq(t, `{"error_code":"RATE_LIMIT_EXCEEDED","error_message":"Too many requests, please try again later"}`, blocked.Body.String())
		assert.Equal(t, "48", blocked.Header().Get("Retry-After"))
		mr.FastForward(48 * time.Second)
		assert.Equal(t, http.StatusOK, send().Code)
	})

	t.Run("different IPs have independent limits", func(t *testing.T) {
		_, rdb := setupRateLimitTest(t)

		router := gin.New()
		router.Use(RateLimitMiddleware(rdb, cfg, logger))
		router.GET("/ping", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"message": "pong"})
		})

		// Exhaust limit for IP1
		for range cfg.MaxRequests {
			req := httptest.NewRequest(http.MethodGet, "/ping", nil)
			req.RemoteAddr = "10.0.0.1:1234"
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			require.Equal(t, http.StatusOK, w.Code)
		}

		// IP2 should still be allowed
		req := httptest.NewRequest(http.MethodGet, "/ping", nil)
		req.RemoteAddr = "10.0.0.2:5678"
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusOK, w.Code)
	})
}

func TestUserRateLimitMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)
	logger := zap.NewNop()

	cfg := RateLimitConfig{
		MaxRequests: 2,
		Window:      1 * time.Minute,
		KeyPrefix:   "user-test",
	}

	t.Run("uses user_id when present in context", func(t *testing.T) {
		mr, rdb := setupRateLimitTest(t)

		router := gin.New()
		// Simulate auth middleware setting user_id
		router.Use(func(c *gin.Context) {
			c.Set("user_id", "user-abc")
			c.Next()
		})
		router.Use(UserRateLimitMiddleware(rdb, cfg, logger))
		router.GET("/api", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"ok": true})
		})

		// Exhaust limit
		for range cfg.MaxRequests {
			req := httptest.NewRequest(http.MethodGet, "/api", nil)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			require.Equal(t, http.StatusOK, w.Code)
		}

		// Next request should be blocked
		req := httptest.NewRequest(http.MethodGet, "/api", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusTooManyRequests, w.Code)

		// Verify the key used contains user_id
		keys := mr.Keys()
		found := false
		for _, k := range keys {
			if k == "ratelimit:user-test:user:user-abc" {
				found = true
				break
			}
		}
		assert.True(t, found, "expected Redis key with user_id, got keys: %v", keys)
	})

	t.Run("falls back to IP when no user_id", func(t *testing.T) {
		mr, rdb := setupRateLimitTest(t)

		router := gin.New()
		// No auth middleware — user_id not set
		router.Use(UserRateLimitMiddleware(rdb, cfg, logger))
		router.GET("/api", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"ok": true})
		})

		req := httptest.NewRequest(http.MethodGet, "/api", nil)
		req.RemoteAddr = "172.16.0.1:9999"
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusOK, w.Code)

		// Verify the key used contains the IP, not "user:"
		keys := mr.Keys()
		found := false
		for _, k := range keys {
			if k == "ratelimit:user-test:172.16.0.1" {
				found = true
				break
			}
		}
		assert.True(t, found, "expected Redis key with IP fallback, got keys: %v", keys)
	})

	t.Run("safe type assertion on non-string user_id", func(t *testing.T) {
		mr, rdb := setupRateLimitTest(t)

		router := gin.New()
		// Set user_id as non-string type
		router.Use(func(c *gin.Context) {
			c.Set("user_id", 12345)
			c.Next()
		})
		router.Use(UserRateLimitMiddleware(rdb, cfg, logger))
		router.GET("/api", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"ok": true})
		})

		req := httptest.NewRequest(http.MethodGet, "/api", nil)
		req.RemoteAddr = "10.0.0.5:4321"
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusOK, w.Code)

		// Should fall back to IP since type assertion to string fails
		keys := mr.Keys()
		found := false
		for _, k := range keys {
			if k == "ratelimit:user-test:10.0.0.5" {
				found = true
				break
			}
		}
		assert.True(t, found, "expected Redis key with IP fallback on non-string user_id, got keys: %v", keys)
	})
}

func TestClientIPIdentity(t *testing.T) {
	tests := []struct {
		name     string
		clientIP string
		want     string
	}{
		{"IPv4 stays as is", "203.0.113.7", "203.0.113.7"},
		{"IPv6 becomes its /64", "2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"},
		{"IPv6 spelling does not matter", "2001:0DB8:1:2:3:4:5:6", "2001:db8:1:2::/64"},
		{"IPv6 already at the /64 boundary", "2001:db8:1:2::", "2001:db8:1:2::/64"},
		{"IPv6 loopback", "::1", "::/64"},
		{"IPv4-mapped IPv6 is the IPv4 client", "::ffff:203.0.113.7", "203.0.113.7"},
		{"zone is dropped", "fe80::1%eth0", "fe80::/64"},
		{"unparsable string stays as is", "not-an-ip", "not-an-ip"},
		{"empty string stays as is", "", ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assert.Equal(t, tt.want, clientIPIdentity(tt.clientIP))
		})
	}
}

func TestRateLimit_CountsIPv6ClientsPerSubnet(t *testing.T) {
	gin.SetMode(gin.TestMode)

	cfg := RateLimitConfig{
		MaxRequests: 2,
		Window:      1 * time.Minute,
		KeyPrefix:   "test",
	}

	middlewares := map[string]func(*redis.Client, RateLimitConfig, *zap.Logger) gin.HandlerFunc{
		"client IP limiter":        RateLimitMiddleware,
		"user limiter IP fallback": UserRateLimitMiddleware,
	}

	for name, middleware := range middlewares {
		t.Run(name, func(t *testing.T) {
			mr, rdb := setupRateLimitTest(t)

			router := gin.New()
			router.Use(middleware(rdb, cfg, zap.NewNop()))
			router.GET("/ping", func(c *gin.Context) {
				c.JSON(http.StatusOK, gin.H{"message": "pong"})
			})

			send := func(remoteAddr string) int {
				req := httptest.NewRequest(http.MethodGet, "/ping", nil)
				req.RemoteAddr = remoteAddr
				w := httptest.NewRecorder()
				router.ServeHTTP(w, req)
				return w.Code
			}

			// Every address of one /64 spends the same budget
			require.Equal(t, http.StatusOK, send("[2001:db8:1:2::a]:1234"))
			require.Equal(t, http.StatusOK, send("[2001:db8:1:2:ffff::b]:1234"))
			assert.Equal(t, http.StatusTooManyRequests, send("[2001:db8:1:2::c]:1234"))

			// The neighbouring /64 still has its own budget
			assert.Equal(t, http.StatusOK, send("[2001:db8:1:3::a]:1234"))

			assert.ElementsMatch(t, []string{
				"ratelimit:test:2001:db8:1:2::/64",
				"ratelimit:test:2001:db8:1:3::/64",
			}, mr.Keys())
		})
	}
}

func TestRateLimitMiddleware_BoundsTheRedisCall(t *testing.T) {
	gin.SetMode(gin.TestMode)

	// A listener that accepts and never answers: the call would hang for the
	// client's own (much longer) timeouts without the limiter's bound.
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	t.Cleanup(func() { _ = listener.Close() })
	go func() {
		for {
			conn, acceptErr := listener.Accept()
			if acceptErr != nil {
				return
			}
			t.Cleanup(func() { _ = conn.Close() })
		}
	}()
	rdb := redis.NewClient(&redis.Options{Addr: listener.Addr().String(), ReadTimeout: 10 * time.Second})
	t.Cleanup(func() { _ = rdb.Close() })

	router := gin.New()
	router.Use(RateLimitMiddleware(rdb, RateLimitConfig{MaxRequests: 1, Window: time.Minute, KeyPrefix: "slow"}, zap.NewNop()))
	router.GET("/ping", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"ok": true}) })

	started := time.Now()
	req := httptest.NewRequest(http.MethodGet, "/ping", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code, "an unresponsive Redis must fail open")
	assert.Less(t, time.Since(started), 2*time.Second, "the limiter must not wait out the client's timeout")
}
