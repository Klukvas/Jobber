package repository

// WithBudgetWarning returns a repository that reports committed increases in
// allocated liability. The provider row lock serializes crossings across replicas.
func (r SubscriptionRepository) WithBudgetWarning(report func(month string, percent int, allocated, limit int64)) *SubscriptionRepository {
	r.budgetWarning = report
	return &r
}

func budgetCrossings(before, after, limit int64) []int {
	var crossed []int
	for _, percent := range []int{50, 80} {
		// Round up to the first whole nanodollar without overflowing limit*percent.
		threshold := limit/100*int64(percent) + (limit%100*int64(percent)+99)/100
		if before < threshold && after >= threshold {
			crossed = append(crossed, percent)
		}
	}
	return crossed
}
