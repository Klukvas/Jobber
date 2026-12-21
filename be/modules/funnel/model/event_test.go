package model

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestPropsContainOnlyEnums(t *testing.T) {
	// Only the sanitized signup fields stored on the user may be plain strings.
	signupFields := map[string]bool{
		"SignupSource": true, "Medium": true, "Campaign": true, "LandingPath": true, "Locale": true,
	}
	for _, props := range []Props{SignUp{}, EmailVerified{}, TailorCompleted{}, CheckoutStarted{}, PaywallViewed{}} {
		typ := reflect.TypeOf(props)
		for i := 0; i < typ.NumField(); i++ {
			field := typ.Field(i)
			if typ == reflect.TypeOf(SignUp{}) && signupFields[field.Name] && field.Type == reflect.TypeOf("") {
				continue
			}
			switch field.Type {
			case reflect.TypeOf(Product("")), reflect.TypeOf(Resource("")):
			default:
				t.Errorf("%s.%s has unexpected type %s", typ, field.Name, field.Type)
			}
		}
	}
}

func TestSignupEvents(t *testing.T) {
	for _, tc := range []struct {
		name  string
		props Props
		json  string
	}{
		{"sign_up", SignUp{SignupSource: "direct", Locale: "en"}, `{"signup_source":"direct","locale":"en"}`},
		{"sign_up", SignUp{SignupSource: "reddit", Medium: "social", Campaign: "launch", LandingPath: "/jobs", Locale: "uk"},
			`{"signup_source":"reddit","medium":"social","campaign":"launch","landing_path":"/jobs","locale":"uk"}`},
		{"email_verified", EmailVerified{}, `{}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			require.Equal(t, tc.name, tc.props.Name())
			require.True(t, Event{UserID: "user", DedupeKey: "user", Props: tc.props}.Valid())
			require.False(t, Event{UserID: "user", Props: tc.props}.Valid())
			require.False(t, Event{DedupeKey: "user", Props: tc.props}.Valid())
			data, err := json.Marshal(tc.props)
			require.NoError(t, err)
			require.JSONEq(t, tc.json, string(data))
		})
	}
}

func TestNewSignUpEventOmitsOversizedLandingPath(t *testing.T) {
	props := SignUp{SignupSource: "direct", Locale: "en", LandingPath: "/" + strings.Repeat("🌍", 255)}
	event := NewSignUpEvent("user", props)
	require.Equal(t, SignUp{SignupSource: "direct", Locale: "en"}, event.Props)
}
