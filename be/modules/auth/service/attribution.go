package service

import (
	"encoding/json"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/andreypavlenko/jobber/modules/users/model"
)

var campaignLabel = regexp.MustCompile(`^[a-z0-9_.-]{1,64}$`)
var hostLabel = regexp.MustCompile(`^[.-]*[a-z0-9][a-z0-9.-]*$`)
var privatePaths = []struct {
	pattern     *regexp.Regexp
	replacement string
}{
	{regexp.MustCompile(`^/s/[^/]+`), "/s/:token"},
	{regexp.MustCompile(`^/app/(jobs|applications|resume-builder|cover-letters)/[^/]+`), "/app/$1/:id"},
	{regexp.MustCompile(`^/api/v1/public/shares/[^/]+`), "/api/v1/public/shares/:token"},
}

func cleanLandingPath(raw string) string {
	path, _, _ := strings.Cut(raw, "?")
	path, _, _ = strings.Cut(path, "#")
	if !strings.HasPrefix(path, "/") || strings.HasPrefix(path, "//") || strings.Contains(path, "\\") || strings.IndexFunc(path, unicode.IsControl) >= 0 {
		return ""
	}
	for _, rule := range privatePaths {
		path = rule.pattern.ReplaceAllString(path, rule.replacement)
	}
	if utf8.RuneCountInString(path) > 256 {
		return ""
	}
	return path
}
func deriveSignupSource(ref, source, path, host string) string {
	switch {
	case ref != "":
		return ref
	case source != "":
		return source
	case strings.HasPrefix(path, "/oauth/"):
		return "mcp"
	case host == "":
		return "direct"
	}
	for _, domain := range []string{"google.com", "google.co.uk", "google.com.ua", "google.de", "bing.com", "duckduckgo.com", "search.yahoo.com", "yandex.ru", "baidu.com"} {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return "organic"
		}
	}
	return "referral"
}
func applyAttribution(u *model.User, raw json.RawMessage) {
	if len(raw) > 2048 {
		u.SignupSource = "direct"
		return
	}
	var fields map[string]json.RawMessage
	_ = json.Unmarshal(raw, &fields)
	value := func(key string) string {
		var s string
		_ = json.Unmarshal(fields[key], &s)
		return s
	}
	label := func(key string, pattern *regexp.Regexp) string {
		s := strings.ToLower(value(key))
		if pattern.MatchString(s) {
			return s
		}
		return ""
	}
	u.SignupRef = label("ref", campaignLabel)
	u.SignupMedium = label("utm_medium", campaignLabel)
	u.SignupCampaign = label("utm_campaign", campaignLabel)
	u.ReferrerHost = label("referrer_host", hostLabel)
	if len(u.ReferrerHost) > 253 {
		u.ReferrerHost = ""
	}
	u.LandingPath = cleanLandingPath(value("landing_path"))
	u.SignupSource = deriveSignupSource(u.SignupRef, label("utm_source", campaignLabel), u.LandingPath, u.ReferrerHost)
}
