package admin

import (
	"context"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

type Cohort struct {
	Week         string `json:"week,omitempty"`
	Source       string `json:"source"`
	Signups      int64  `json:"signups"`
	Verified     int64  `json:"verified"`
	Activated    int64  `json:"activated"`
	Activated24h int64  `json:"activated_24h"`
	Paywall      int64  `json:"paywall"`
	Checkout     int64  `json:"checkout"`
	Paid         int64  `json:"paid"`
}
type Cohorts struct {
	Totals []Cohort `json:"totals"`
	Weekly []Cohort `json:"weekly"`
}

func (h *Handler) cohorts(c *gin.Context) {
	raw := c.DefaultQuery("weeks", "8")
	if raw != "8" && raw != "12" && raw != "26" {
		fail(c, 400, "INVALID_REQUEST", "Weeks must be 8, 12 or 26")
		return
	}
	weeks, _ := strconv.Atoi(raw)
	include := c.DefaultQuery("include_test", "false")
	if include != "true" && include != "false" {
		fail(c, 400, "INVALID_REQUEST", "Include tests must be true or false")
		return
	}
	data, err := h.store.Cohorts(c.Request.Context(), weeks, include == "true")
	h.respond(c, data, err)
}

func (r *Repository) Cohorts(ctx context.Context, weeks int, include bool) (Cohorts, error) {
	return r.cohortsAt(ctx, weeks, include, time.Now())
}

func (r *Repository) cohortsAt(ctx context.Context, weeks int, include bool, now time.Time) (Cohorts, error) {
	result := Cohorts{Totals: []Cohort{}, Weekly: []Cohort{}}
	zone, err := time.LoadLocation(statsTimezone)
	if err != nil {
		return result, err
	}
	local := now.In(zone)
	monday := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, zone).AddDate(0, 0, -(int(local.Weekday())+6)%7)
	start := monday.AddDate(0, 0, -7*(weeks-1))
	// Steps are lifetime flags within a signup cohort. Event timestamps already
	// represent instants, while users.created_at stores UTC wall-clock time.
	rows, err := r.db.Query(ctx, `WITH eligible AS (
 SELECT coalesce(u.signup_source,'unknown') AS source,u.email_verified,
 date_trunc('week',(u.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Kyiv') AS week,
 EXISTS(SELECT 1 FROM product_events e WHERE e.user_id=u.id AND name='tailor_completed' AND occurred_at <= $1) AS activated,
 EXISTS(SELECT 1 FROM product_events e WHERE e.user_id=u.id AND name='tailor_completed' AND occurred_at <= $1
   AND occurred_at <= (u.created_at AT TIME ZONE 'UTC') + interval '24 hours') AS activated_24h,
 EXISTS(SELECT 1 FROM product_events e WHERE e.user_id=u.id AND name='paywall_viewed' AND occurred_at <= $1) AS paywall,
 EXISTS(SELECT 1 FROM product_events e WHERE e.user_id=u.id AND name='checkout_started' AND occurred_at <= $1) AS checkout,
 EXISTS(SELECT 1 FROM credit_grants g WHERE g.user_id=u.id AND kind='pro' AND mode='live' AND g.created_at <= $1) AS paid
 FROM users u WHERE ($2 OR NOT is_test) AND u.created_at <= ($1::timestamptz AT TIME ZONE 'UTC')
 )
 SELECT coalesce(to_char(week,'YYYY-MM-DD'),''),source,count(*),count(*) FILTER(WHERE email_verified),
 count(*) FILTER(WHERE activated),count(*) FILTER(WHERE activated_24h),count(*) FILTER(WHERE paywall),count(*) FILTER(WHERE checkout),count(*) FILTER(WHERE paid)
 FROM eligible GROUP BY GROUPING SETS ((source),(source,week))
 HAVING grouping(week)=1 OR week >= ($3::timestamptz AT TIME ZONE 'Europe/Kyiv')
 ORDER BY source,week DESC NULLS FIRST`, now, include, start)
	if err != nil {
		return result, err
	}
	defer rows.Close()
	for rows.Next() {
		var c Cohort
		if err := rows.Scan(&c.Week, &c.Source, &c.Signups, &c.Verified, &c.Activated, &c.Activated24h, &c.Paywall, &c.Checkout, &c.Paid); err != nil {
			return result, err
		}
		if c.Week == "" {
			result.Totals = append(result.Totals, c)
		} else {
			result.Weekly = append(result.Weekly, c)
		}
	}
	return result, rows.Err()
}
