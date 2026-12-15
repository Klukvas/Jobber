package service

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/andreypavlenko/jobber/modules/users/model"
	"github.com/stretchr/testify/require"
)

func TestDeriveSignupSource(t *testing.T) {
	for _, c := range []struct{ ref, source, path, host, want string }{
		{"invite", "ads", "/oauth/authorize", "google.com", "invite"}, {"", "ads", "/oauth/authorize", "google.com", "ads"},
		{"", "", "/oauth/authorize", "google.com", "mcp"}, {"", "", "/", "www.google.com", "organic"},
		{"", "", "/", "google.com.example.org", "referral"}, {"", "", "/", "", "direct"},
	} {
		require.Equal(t, c.want, deriveSignupSource(c.ref, c.source, c.path, c.host))
	}
}
func TestAttributionSanitizer(t *testing.T) {
	for _, tc := range []struct {
		raw  string
		want model.User
	}{
		{`{"utm_source":"REDDIT","ref":42,"utm_medium":"bad space","utm_campaign":"` + strings.Repeat("x", 65) + `","landing_path":"/s/secret?code=private","referrer_host":"GOOGLE.COM"}`, model.User{SignupSource: "reddit", LandingPath: "/s/:token", ReferrerHost: "google.com"}},
		{`{"referrer_host":"..."}`, model.User{SignupSource: "direct"}},
		{`{"referrer_host":"-"}`, model.User{SignupSource: "direct"}},
		{`{"referrer_host":"` + strings.Repeat("a", 254) + `"}`, model.User{SignupSource: "direct"}},
		{`{"ref":"A.B","utm_medium":"SOCIAL","utm_campaign":"V2","landing_path":"/app/jobs/123#fragment","referrer_host":"evil/path"}`, model.User{SignupSource: "a.b", SignupRef: "a.b", SignupMedium: "social", SignupCampaign: "v2", LandingPath: "/app/jobs/:id"}},
		{`{"landing_path":"/foo\u0000bar"}`, model.User{SignupSource: "direct"}}, {`[]`, model.User{SignupSource: "direct"}},
	} {
		var u model.User
		applyAttribution(&u, json.RawMessage(tc.raw))
		require.Equal(t, tc.want, u)
	}
}

func TestAttributionSizeLimit(t *testing.T) {
	raw := `{"utm_source":"campaign","extra":""}`
	raw = strings.Replace(raw, `"extra":""`, `"extra":"`+strings.Repeat("x", 2048-len(raw))+`"`, 1)
	var u model.User
	applyAttribution(&u, json.RawMessage(raw))
	require.Equal(t, "campaign", u.SignupSource)
	var oversized model.User
	applyAttribution(&oversized, json.RawMessage(raw+" "))
	require.Equal(t, model.User{SignupSource: "direct"}, oversized)
}
