//go:build integration

package e2e

import (
	"testing"

	"github.com/andreypavlenko/jobber/internal/platform/email"
	authModel "github.com/andreypavlenko/jobber/modules/auth/model"
	authRepo "github.com/andreypavlenko/jobber/modules/auth/repository"
	authService "github.com/andreypavlenko/jobber/modules/auth/service"
	funnel "github.com/andreypavlenko/jobber/modules/funnel/model"
	funnelRepo "github.com/andreypavlenko/jobber/modules/funnel/repository"
	funnelService "github.com/andreypavlenko/jobber/modules/funnel/service"
	userModel "github.com/andreypavlenko/jobber/modules/users/model"
	userRepo "github.com/andreypavlenko/jobber/modules/users/repository"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

func TestIntegrationSignupEvents(t *testing.T) {
	cleanupAll(t)
	ctx := t.Context()
	users := userRepo.NewUserRepository(pool)
	verification := authRepo.NewEmailVerificationRepository(pool)
	events := funnelRepo.New(pool)
	svc := authService.NewAuthService(authService.AuthServiceConfig{
		UserRepo:         users,
		VerificationRepo: verification,
		EmailSender:      &email.NoopSender{},
		EventRecorder:    funnelService.New(events, zap.NewNop()),
	})

	req := &authModel.RegisterRequest{Email: "signup-events@example.org", Password: "securepass123"}
	_, err := svc.Register(ctx, req)
	require.NoError(t, err)
	user, err := users.GetByEmail(ctx, req.Email)
	require.NoError(t, err)

	checkEvent := func(name, wantProps string) {
		t.Helper()
		var count int
		var key, props string
		require.NoError(t, pool.QueryRow(ctx, `SELECT count(*) OVER (), dedupe_key, props::text
			FROM product_events WHERE user_id = $1 AND name = $2`, user.ID, name).Scan(&count, &key, &props))
		require.Equal(t, 1, count)
		require.Equal(t, user.ID, key)
		require.JSONEq(t, wantProps, props)
	}

	const signupProps = `{"signup_source":"direct","locale":"en"}`
	checkEvent("sign_up", signupProps)
	_, err = svc.Register(ctx, req)
	require.ErrorIs(t, err, userModel.ErrUserAlreadyExists)
	checkEvent("sign_up", signupProps)

	token, err := verification.GetActiveForUser(ctx, user.ID)
	require.NoError(t, err)
	require.NoError(t, svc.VerifyEmail(ctx, req.Email, token.Code))
	checkEvent("email_verified", "{}")

	for _, props := range []funnel.Props{funnel.SignUp{SignupSource: "direct", Locale: "en"}, funnel.EmailVerified{}} {
		require.NoError(t, events.Insert(ctx, funnel.Event{UserID: user.ID, DedupeKey: user.ID, Props: props}))
	}
	checkEvent("sign_up", signupProps)
	checkEvent("email_verified", "{}")
}
