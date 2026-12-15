package model

import "context"

type Recorder interface{ Record(context.Context, Event) }

type Product string

const Pro Product = "pro"

type Resource string

func (r Resource) Valid() bool {
	switch r {
	case "jobs", "resumes", "resume_builders", "cover_letters", "ai", "mcp", "tailoring":
		return true
	}
	return false
}

type Props interface{ Name() string }
type TailorCompleted struct{}

func (TailorCompleted) Name() string { return "tailor_completed" }

type CheckoutStarted struct {
	Product Product `json:"product"`
}

func (CheckoutStarted) Name() string { return "checkout_started" }

type PaywallViewed struct {
	Resource Resource `json:"resource"`
}

func (PaywallViewed) Name() string { return "paywall_viewed" }

type Event struct {
	UserID    string
	DedupeKey string
	Props     Props
}

func (e Event) Valid() bool {
	if e.UserID == "" {
		return false
	}
	switch p := e.Props.(type) {
	case TailorCompleted:
		return e.DedupeKey != ""
	case CheckoutStarted:
		return p.Product == Pro
	case PaywallViewed:
		return p.Resource.Valid()
	}
	return false
}
