package repository

import (
	"math"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestBudgetCrossings(t *testing.T) {
	for _, tc := range []struct {
		name                 string
		before, after, limit int64
		want                 []int
	}{
		{"zero limit", 0, 0, 0, nil},
		{"below half", 0, 50, 101, nil},
		{"rounded half", 50, 51, 101, []int{50}},
		{"exact half", 49, 50, 100, []int{50}},
		{"exact eighty", 50, 80, 100, []int{80}},
		{"rounded eighty", 80, 81, 101, []int{80}},
		{"already above", 80, 99, 100, nil},
		{"reduction", 90, 45, 100, nil},
		{"both", 0, 8_000_000_000, 10_000_000_000, []int{50, 80}},
		{"same nanodollar", 0, 1, 1, []int{50, 80}},
		{"large half", math.MaxInt64 / 2, math.MaxInt64/2 + 1, math.MaxInt64, []int{50}},
		{"large eighty", 7_378_697_629_483_820_645, 7_378_697_629_483_820_646, math.MaxInt64, []int{80}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			require.Equal(t, tc.want, budgetCrossings(tc.before, tc.after, tc.limit))
		})
	}
}
