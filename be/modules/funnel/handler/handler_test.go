package handler

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/andreypavlenko/jobber/modules/funnel/model"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

type events []model.Event

func (r *events) Record(_ context.Context, e model.Event) { *r = append(*r, e) }
func TestPaywall(t *testing.T) {
	for _, tc := range []struct {
		name, body string
		auth       bool
		status     int
	}{
		{"anonymous", `{"resource":"ai"}`, false, 401}, {"valid", `{"resource":"ai"}`, true, 204},
		{"unknown", `{"resource":"other"}`, true, 400}, {"extra", `{"resource":"ai","text":"private"}`, true, 400},
		{"trailing", `{"resource":"ai"}{}`, true, 400}, {"oversize", `{"resource":"ai"}` + strings.Repeat(" ", 1024), true, 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var got events
			w := httptest.NewRecorder()
			router := gin.New()
			router.POST("/events/paywall", func(c *gin.Context) {
				if tc.auth {
					c.Set("user_id", "owner")
				}
			}, Paywall(&got))
			router.ServeHTTP(w, httptest.NewRequest("POST", "/events/paywall", strings.NewReader(tc.body)))
			require.Equal(t, tc.status, w.Code)
			if tc.status == 204 {
				require.Equal(t, events{{UserID: "owner", Props: model.PaywallViewed{Resource: "ai"}, DedupeKey: "owner:ai:" + time.Now().UTC().Format(time.DateOnly)}}, got)
			} else {
				require.Empty(t, got)
			}
		})
	}
}
