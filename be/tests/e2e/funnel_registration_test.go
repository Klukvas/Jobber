//go:build integration

package e2e

import (
	"net/http"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestIntegrationRegisterAttribution(t *testing.T) {
	cleanupAll(t)
	for _, tc := range []struct {
		email                string
		attribution          any
		source, medium, path string
	}{
		{"campaign@example.org", map[string]string{"utm_source": "REDDIT", "utm_medium": "Social", "landing_path": "/s/private?token=secret"}, "reddit", "social", "/s/:token"},
		{"junk@example.org", false, "direct", "", ""},
	} {
		resp := doRequest(t, http.MethodPost, "/api/v1/auth/register", map[string]any{"email": tc.email, "password": "securepass123", "attribution": tc.attribution}, "")
		resp.Body.Close()
		require.Equal(t, http.StatusAccepted, resp.StatusCode)
		var source, medium, path string
		require.NoError(t, pool.QueryRow(t.Context(), `SELECT signup_source,coalesce(signup_medium,''),coalesce(landing_path,'') FROM users WHERE email=$1`, tc.email).Scan(&source, &medium, &path))
		require.Equal(t, tc.source, source)
		require.Equal(t, tc.medium, medium)
		require.Equal(t, tc.path, path)
	}
}
