package config

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestMonthlyAIBudgetConfig(t *testing.T) {
	require.EqualValues(t, 10_000_000_000, loadAIBudgetConfig("../../config/plans.yaml"))
	path := filepath.Join(t.TempDir(), "plans.yaml")
	require.Zero(t, loadAIBudgetConfig(path))
	for _, tc := range []struct {
		policy string
		want   int64
	}{
		{"global_monthly_nanodollars: 123", 123},
		{"global_monthly_nanodollars: 0", 0},
		{"global_lifetime_nanodollars: 123", 0},
		{"{}", 0},
		{"global_monthly_nanodollars: [", 0},
		{"global_monthly_nanodollars: invalid", 0},
		{"global_monthly_nanodollars: 1.5", 0},
		{"global_monthly_nanodollars: -1", 0},
		{"global_monthly_nanodollars: 1000000000000001", 0},
	} {
		t.Run(tc.policy, func(t *testing.T) {
			require.NoError(t, os.WriteFile(path, []byte("ai_budget:\n  "+tc.policy+"\n"), 0600))
			require.Equal(t, tc.want, loadAIBudgetConfig(path))
		})
	}
}
