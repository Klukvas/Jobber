package handler

import (
	"mime"
	"net/http"
	"net/url"
	"strings"

	httpPlatform "github.com/andreypavlenko/jobber/internal/platform/http"
	"github.com/gin-gonic/gin"
)

func trustedMutation(origins, basePath string) gin.HandlerFunc {
	allowed := make(map[string]bool)
	for _, entry := range strings.Split(origins, ",") {
		origin := strings.ToLower(strings.TrimSpace(entry))
		u, err := url.Parse(origin)
		if err != nil || !u.IsAbs() || u.Hostname() == "" || u.User != nil ||
			strings.Contains(u.Host, "*") || origin != u.Scheme+"://"+u.Host {
			continue
		}
		allowed[origin] = true
	}

	return func(c *gin.Context) {
		if !trustedSource(c.Request.Header, allowed) {
			httpPlatform.RespondWithError(c, http.StatusForbidden, "ORIGIN_NOT_ALLOWED", "Trusted origin required")
			c.Abort()
			return
		}
		if !validContentType(c.Request, strings.TrimPrefix(c.FullPath(), basePath)) {
			httpPlatform.RespondWithError(c, http.StatusUnsupportedMediaType, "INVALID_CONTENT_TYPE", "Use application/json")
			c.Abort()
			return
		}
		c.Next()
	}
}

func trustedSource(headers http.Header, allowed map[string]bool) bool {
	if origins := headers.Values("Origin"); len(origins) > 0 {
		return len(origins) == 1 && allowed[strings.ToLower(origins[0])]
	}

	referers := headers.Values("Referer")
	if len(referers) != 1 || strings.ContainsAny(referers[0], " #") {
		return false
	}
	u, err := url.Parse(referers[0])
	return err == nil && u.IsAbs() && u.User == nil && allowed[strings.ToLower(u.Scheme+"://"+u.Host)]
}

func validContentType(r *http.Request, route string) bool {
	values := r.Header.Values("Content-Type")
	if len(values) == 0 {
		// The backend deploys first. Already-open old tabs send empty refresh and
		// logout requests without Content-Type. Remove this exception in a later release.
		return (route == "/refresh" || route == "/logout") &&
			r.ContentLength == 0 && len(r.TransferEncoding) == 0
	}
	if len(values) != 1 {
		return false
	}
	mediaType, _, err := mime.ParseMediaType(values[0])
	return err == nil && mediaType == "application/json"
}
