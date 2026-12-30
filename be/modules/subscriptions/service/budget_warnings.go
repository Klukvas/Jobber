package service

import (
	"strconv"

	sentryPlatform "github.com/andreypavlenko/jobber/internal/platform/sentry"
	"go.uber.org/zap"
)

// BudgetWarningLogger reports provider liability without attaching request data.
func BudgetWarningLogger(log *zap.Logger, sentryEnabled bool) func(string, int, int64, int64) {
	return func(month string, percent int, allocated, limit int64) {
		const message = "AI provider allocated liability crossed budget threshold"
		level := zap.WarnLevel
		if percent == 80 {
			level = zap.ErrorLevel
		}
		log.Log(level, message, zap.String("provider", "anthropic"), zap.String("budget_month", month), zap.Int("threshold_percent", percent),
			zap.Int64("allocated_nanodollars", allocated), zap.Int64("limit_nanodollars", limit))
		if sentryEnabled {
			sentryPlatform.CaptureMessage(message, level, map[string]string{
				"provider":              "anthropic",
				"budget_month":          month,
				"threshold_percent":     strconv.Itoa(percent),
				"allocated_nanodollars": strconv.FormatInt(allocated, 10),
				"limit_nanodollars":     strconv.FormatInt(limit, 10),
			})
		}
	}
}
