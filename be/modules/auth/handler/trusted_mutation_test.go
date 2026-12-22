package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	httpPlatform "github.com/andreypavlenko/jobber/internal/platform/http"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	testOrigin  = "https://cursopus.com"
	storeOrigin = "chrome-extension://koegfmmcpedfgnjnohcaieecdoflmlab"
)

func assertGuardError(t *testing.T, w *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	require.Equal(t, status, w.Code, w.Body.String())
	var response httpPlatform.ErrorResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &response))
	assert.Equal(t, code, response.ErrorCode)
	assert.NotEmpty(t, response.ErrorMessage)
}

func TestAuthGuardBeforeEndpointMiddleware(t *testing.T) {
	router := setupTestRouter()
	calls := 0
	downstream := func(c *gin.Context) {
		calls++
		c.AbortWithStatus(http.StatusNoContent)
	}
	h := &AuthHandler{}
	h.RegisterRoutes(router.Group("/api/v1"), AuthRouteConfig{
		AllowedOrigins:   testOrigin,
		AuthMiddleware:   downstream,
		RateLimiter:      downstream,
		EmailRateLimiter: downstream,
		CodeRateLimiter:  downstream,
	})

	for _, route := range []string{
		"register", "login", "verify-email", "resend-verification",
		"forgot-password", "reset-password", "refresh", "logout",
	} {
		t.Run(route, func(t *testing.T) {
			path := "/api/v1/auth/" + route
			req := httptest.NewRequest(http.MethodPost, path, nil)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			assertGuardError(t, w, http.StatusForbidden, "ORIGIN_NOT_ALLOWED")
			assert.Zero(t, calls)

			req = httptest.NewRequest(http.MethodPost, path, nil)
			req.Header.Set("Origin", testOrigin)
			if route == "refresh" || route == "logout" {
				req.Header.Set("Content-Type", "text/plain")
			}
			w = httptest.NewRecorder()
			router.ServeHTTP(w, req)
			assertGuardError(t, w, http.StatusUnsupportedMediaType, "INVALID_CONTENT_TYPE")
			assert.Zero(t, calls)
		})
	}
}

func TestTrustedMutationSource(t *testing.T) {
	const referer = testOrigin + "/app/jobs?view=board"
	for _, tt := range []struct {
		name              string
		origins, referers []string
		allowed           bool
	}{
		{"web", []string{testOrigin}, nil, true},
		{"store", []string{storeOrigin}, nil, true},
		{"origin takes precedence", []string{testOrigin}, []string{"https://other.test"}, true},
		{"referer", nil, []string{referer}, true},
		{"referer with configured port", nil, []string{"http://localhost:3000/login"}, true},
		{"no headers", nil, nil, false},
		{"wildcard", []string{"*"}, nil, false},
		{"untrusted", []string{"https://other.test"}, []string{referer}, false},
		{"null", []string{"null"}, []string{referer}, false},
		{"empty", []string{""}, []string{referer}, false},
		{"path in origin", []string{referer}, []string{referer}, false},
		{"duplicate origin", []string{testOrigin, testOrigin}, []string{referer}, false},
		{"combined origins", []string{testOrigin + ", " + testOrigin}, nil, false},
		{"duplicate referer", nil, []string{referer, referer}, false},
		{"empty referer", nil, []string{""}, false},
		{"relative referer", nil, []string{"/app"}, false},
		{"malformed referer", nil, []string{testOrigin + "/%zz"}, false},
		{"referer with userinfo", nil, []string{"https://user@cursopus.com/login"}, false},
		{"referer wrong scheme", nil, []string{"http://cursopus.com/login"}, false},
		{"referer wrong host", nil, []string{"https://cursopus.com.other.test/login"}, false},
		{"referer wrong port", nil, []string{"http://localhost:3001/login"}, false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			router := setupTestRouter()
			calls := 0
			router.POST("/auth/login", trustedMutation("*, "+testOrigin+", "+storeOrigin+", http://localhost:3000", "/auth"), func(c *gin.Context) {
				calls++
				c.Status(http.StatusNoContent)
			})
			req := httptest.NewRequest(http.MethodPost, "/auth/login", strings.NewReader("{}"))
			req.Host = "cursopus.com"
			req.Header.Set("X-Forwarded-Host", "cursopus.com")
			req.Header.Set("X-Forwarded-Proto", "https")
			req.Header.Set("Authorization", "Bearer fixture")
			req.Header.Set("Content-Type", "application/json; charset=utf-8")
			for _, value := range tt.origins {
				req.Header.Add("Origin", value)
			}
			for _, value := range tt.referers {
				req.Header.Add("Referer", value)
			}

			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			if tt.allowed {
				assert.Equal(t, http.StatusNoContent, w.Code)
				assert.Equal(t, 1, calls)
			} else {
				assertGuardError(t, w, http.StatusForbidden, "ORIGIN_NOT_ALLOWED")
				assert.Zero(t, calls)
			}
		})
	}
}

func TestTrustedMutationContentType(t *testing.T) {
	for _, tt := range []struct {
		name, route, body               string
		contentTypes                    []string
		unknownLength, chunked, allowed bool
	}{
		{name: "JSON", route: "/login", body: "{}", contentTypes: []string{"application/json"}, allowed: true},
		{name: "JSON with charset", route: "/refresh", body: "{}", contentTypes: []string{"Application/JSON; charset=utf-8"}, allowed: true},
		{name: "legacy refresh", route: "/refresh", allowed: true},
		{name: "legacy logout", route: "/logout", allowed: true},
		{name: "body without type", route: "/refresh", body: "{}"},
		{name: "unknown length", route: "/logout", unknownLength: true},
		{name: "chunked", route: "/refresh", chunked: true},
		{name: "empty header", route: "/logout", contentTypes: []string{""}},
		{name: "plain text", route: "/login", body: "{}", contentTypes: []string{"text/plain"}},
		{name: "invalid parameter", route: "/refresh", contentTypes: []string{"application/json; charset"}},
		{name: "duplicate", route: "/logout", contentTypes: []string{"application/json", "application/json"}},
		{name: "combined", route: "/login", contentTypes: []string{"application/json, text/plain"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			router := setupTestRouter()
			calls := 0
			path := "/auth" + tt.route
			router.POST(path, trustedMutation(testOrigin, "/auth"), func(c *gin.Context) {
				calls++
				c.Status(http.StatusNoContent)
			})
			req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(tt.body))
			req.Header.Set("Origin", testOrigin)
			for _, value := range tt.contentTypes {
				req.Header.Add("Content-Type", value)
			}
			if tt.unknownLength {
				req.ContentLength = -1
			}
			if tt.chunked {
				req.TransferEncoding = []string{"chunked"}
			}

			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			if tt.allowed {
				assert.Equal(t, http.StatusNoContent, w.Code)
				assert.Equal(t, 1, calls)
			} else {
				assertGuardError(t, w, http.StatusUnsupportedMediaType, "INVALID_CONTENT_TYPE")
				assert.Zero(t, calls)
			}
		})
	}
}
