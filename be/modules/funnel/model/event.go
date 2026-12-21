package model

import (
	"context"
	"strings"
)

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

type SignUp struct {
	SignupSource string `json:"signup_source"`
	Medium       string `json:"medium,omitempty"`
	Campaign     string `json:"campaign,omitempty"`
	LandingPath  string `json:"landing_path,omitempty"`
	Locale       string `json:"locale"`
}

func (SignUp) Name() string { return "sign_up" }

// The other sign_up props are capped at 64 bytes each by the users CHECK
// regexes, so this keeps the jsonb text under the product_events 1024-byte CHECK.
const maxLandingPathPropBytes = 512

// NewSignUpEvent uses the sanitized attribution stored on the new account.
// A landing path may be up to 256 runes, so a long multibyte one is dropped
// rather than letting the insert fail the props CHECK.
func NewSignUpEvent(userID string, props SignUp) Event {
	if len(props.LandingPath)+strings.Count(props.LandingPath, `"`) > maxLandingPathPropBytes {
		props.LandingPath = ""
	}
	return Event{UserID: userID, DedupeKey: userID, Props: props}
}

type EmailVerified struct{}

func (EmailVerified) Name() string { return "email_verified" }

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
	case SignUp, EmailVerified, TailorCompleted:
		return e.DedupeKey != ""
	case CheckoutStarted:
		return p.Product == Pro
	case PaywallViewed:
		return p.Resource.Valid()
	}
	return false
}
