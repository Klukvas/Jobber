package service

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/andreypavlenko/jobber/internal/platform/auth"
	"github.com/andreypavlenko/jobber/internal/platform/email"
	authModel "github.com/andreypavlenko/jobber/modules/auth/model"
	funnel "github.com/andreypavlenko/jobber/modules/funnel/model"
	funnelService "github.com/andreypavlenko/jobber/modules/funnel/service"
	userModel "github.com/andreypavlenko/jobber/modules/users/model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

// MockUserRepository implements userPorts.UserRepository
type MockUserRepository struct {
	CreateFunc             func(ctx context.Context, user *userModel.User) error
	GetByIDFunc            func(ctx context.Context, userID string) (*userModel.User, error)
	GetByEmailFunc         func(ctx context.Context, email string) (*userModel.User, error)
	UpdateFunc             func(ctx context.Context, user *userModel.User) error
	DeleteFunc             func(ctx context.Context, userID string) error
	SetEmailVerifiedFunc   func(ctx context.Context, userID string) error
	UpdatePasswordHashFunc func(ctx context.Context, userID, hash string) error
}

func (m *MockUserRepository) Create(ctx context.Context, user *userModel.User) error {
	if m.CreateFunc != nil {
		return m.CreateFunc(ctx, user)
	}
	return nil
}

func (m *MockUserRepository) GetByID(ctx context.Context, userID string) (*userModel.User, error) {
	if m.GetByIDFunc != nil {
		return m.GetByIDFunc(ctx, userID)
	}
	return nil, nil
}

func (m *MockUserRepository) GetByEmail(ctx context.Context, email string) (*userModel.User, error) {
	if m.GetByEmailFunc != nil {
		return m.GetByEmailFunc(ctx, email)
	}
	return nil, nil
}

func (m *MockUserRepository) Update(ctx context.Context, user *userModel.User) error {
	if m.UpdateFunc != nil {
		return m.UpdateFunc(ctx, user)
	}
	return nil
}

func (m *MockUserRepository) Delete(ctx context.Context, userID string) error {
	if m.DeleteFunc != nil {
		return m.DeleteFunc(ctx, userID)
	}
	return nil
}

func (m *MockUserRepository) SetEmailVerified(ctx context.Context, userID string) error {
	if m.SetEmailVerifiedFunc != nil {
		return m.SetEmailVerifiedFunc(ctx, userID)
	}
	return nil
}

// UpdateName is part of the port but never used by auth; a profile rename is
// the users module's business.
func (m *MockUserRepository) UpdateName(context.Context, string, string) error {
	return nil
}

func (m *MockUserRepository) UpdatePasswordHash(ctx context.Context, userID, hash string) error {
	if m.UpdatePasswordHashFunc != nil {
		return m.UpdatePasswordHashFunc(ctx, userID, hash)
	}
	return nil
}

// MockRefreshTokenRepository implements authPorts.RefreshTokenRepository
type MockRefreshTokenRepository struct {
	CreateFunc           func(ctx context.Context, token *authModel.RefreshToken) error
	GetByTokenHashFunc   func(ctx context.Context, tokenHash string) (*authModel.RefreshToken, error)
	RevokeFunc           func(ctx context.Context, tokenHash string) error
	RevokeIfValidFunc    func(ctx context.Context, tokenHash string) (bool, error)
	RevokeAllForUserFunc func(ctx context.Context, userID string) error
	DeleteExpiredFunc    func(ctx context.Context) error
}

func (m *MockRefreshTokenRepository) Create(ctx context.Context, token *authModel.RefreshToken) error {
	if m.CreateFunc != nil {
		return m.CreateFunc(ctx, token)
	}
	return nil
}

func (m *MockRefreshTokenRepository) GetByTokenHash(ctx context.Context, tokenHash string) (*authModel.RefreshToken, error) {
	if m.GetByTokenHashFunc != nil {
		return m.GetByTokenHashFunc(ctx, tokenHash)
	}
	return nil, nil
}

func (m *MockRefreshTokenRepository) Revoke(ctx context.Context, tokenHash string) error {
	if m.RevokeFunc != nil {
		return m.RevokeFunc(ctx, tokenHash)
	}
	return nil
}

func (m *MockRefreshTokenRepository) RevokeIfValid(ctx context.Context, tokenHash string) (bool, error) {
	if m.RevokeIfValidFunc != nil {
		return m.RevokeIfValidFunc(ctx, tokenHash)
	}
	return true, nil
}

func (m *MockRefreshTokenRepository) RevokeAllForUser(ctx context.Context, userID string) error {
	if m.RevokeAllForUserFunc != nil {
		return m.RevokeAllForUserFunc(ctx, userID)
	}
	return nil
}

func (m *MockRefreshTokenRepository) DeleteExpired(ctx context.Context) error {
	if m.DeleteExpiredFunc != nil {
		return m.DeleteExpiredFunc(ctx)
	}
	return nil
}

// MockEmailVerificationRepository implements authPorts.EmailVerificationRepository
type MockEmailVerificationRepository struct {
	CreateFunc            func(ctx context.Context, token *authModel.EmailVerificationToken) error
	GetActiveForUserFunc  func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error)
	IncrementAttemptsFunc func(ctx context.Context, id string, maxAttempts int) (int, error)
	MarkUsedFunc          func(ctx context.Context, id string) error
	DeleteForUserFunc     func(ctx context.Context, userID string) error
	DeleteExpiredFunc     func(ctx context.Context) error
}

func (m *MockEmailVerificationRepository) Create(ctx context.Context, token *authModel.EmailVerificationToken) error {
	if m.CreateFunc != nil {
		return m.CreateFunc(ctx, token)
	}
	return nil
}

func (m *MockEmailVerificationRepository) GetActiveForUser(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
	if m.GetActiveForUserFunc != nil {
		return m.GetActiveForUserFunc(ctx, userID)
	}
	return nil, nil
}

func (m *MockEmailVerificationRepository) IncrementAttempts(ctx context.Context, id string, maxAttempts int) (int, error) {
	if m.IncrementAttemptsFunc != nil {
		return m.IncrementAttemptsFunc(ctx, id, maxAttempts)
	}
	return 1, nil
}

func (m *MockEmailVerificationRepository) MarkUsed(ctx context.Context, id string) error {
	if m.MarkUsedFunc != nil {
		return m.MarkUsedFunc(ctx, id)
	}
	return nil
}

func (m *MockEmailVerificationRepository) DeleteForUser(ctx context.Context, userID string) error {
	if m.DeleteForUserFunc != nil {
		return m.DeleteForUserFunc(ctx, userID)
	}
	return nil
}

func (m *MockEmailVerificationRepository) DeleteExpired(ctx context.Context) error {
	if m.DeleteExpiredFunc != nil {
		return m.DeleteExpiredFunc(ctx)
	}
	return nil
}

// MockPasswordResetRepository implements authPorts.PasswordResetRepository
type MockPasswordResetRepository struct {
	CreateFunc            func(ctx context.Context, token *authModel.PasswordResetToken) error
	GetActiveForUserFunc  func(ctx context.Context, userID string) (*authModel.PasswordResetToken, error)
	IncrementAttemptsFunc func(ctx context.Context, id string, maxAttempts int) (int, error)
	MarkUsedFunc          func(ctx context.Context, id string) error
	DeleteForUserFunc     func(ctx context.Context, userID string) error
	DeleteExpiredFunc     func(ctx context.Context) error
}

func (m *MockPasswordResetRepository) Create(ctx context.Context, token *authModel.PasswordResetToken) error {
	if m.CreateFunc != nil {
		return m.CreateFunc(ctx, token)
	}
	return nil
}

func (m *MockPasswordResetRepository) GetActiveForUser(ctx context.Context, userID string) (*authModel.PasswordResetToken, error) {
	if m.GetActiveForUserFunc != nil {
		return m.GetActiveForUserFunc(ctx, userID)
	}
	return nil, nil
}

func (m *MockPasswordResetRepository) IncrementAttempts(ctx context.Context, id string, maxAttempts int) (int, error) {
	if m.IncrementAttemptsFunc != nil {
		return m.IncrementAttemptsFunc(ctx, id, maxAttempts)
	}
	return 1, nil
}

func (m *MockPasswordResetRepository) MarkUsed(ctx context.Context, id string) error {
	if m.MarkUsedFunc != nil {
		return m.MarkUsedFunc(ctx, id)
	}
	return nil
}

func (m *MockPasswordResetRepository) DeleteForUser(ctx context.Context, userID string) error {
	if m.DeleteForUserFunc != nil {
		return m.DeleteForUserFunc(ctx, userID)
	}
	return nil
}

func (m *MockPasswordResetRepository) DeleteExpired(ctx context.Context) error {
	if m.DeleteExpiredFunc != nil {
		return m.DeleteExpiredFunc(ctx)
	}
	return nil
}

func createTestJWTManager() *auth.JWTManager {
	return auth.NewJWTManager(
		"test-access-secret-key-32chars!!",
		"test-refresh-secret-key-32chars!",
		15*time.Minute,
		7*24*time.Hour,
	)
}

func createTestService(userRepo *MockUserRepository, tokenRepo *MockRefreshTokenRepository) *AuthService {
	return NewAuthService(AuthServiceConfig{
		UserRepo:          userRepo,
		TokenRepo:         tokenRepo,
		VerificationRepo:  &MockEmailVerificationRepository{},
		PasswordResetRepo: &MockPasswordResetRepository{},
		EmailSender:       &email.NoopSender{},
		JWTManager:        createTestJWTManager(),
		AccessExpiry:      15 * time.Minute,
		RefreshExpiry:     7 * 24 * time.Hour,
	})
}

func createTestServiceFull(
	userRepo *MockUserRepository,
	tokenRepo *MockRefreshTokenRepository,
	verificationRepo *MockEmailVerificationRepository,
	passwordResetRepo *MockPasswordResetRepository,
) *AuthService {
	return NewAuthService(AuthServiceConfig{
		UserRepo:          userRepo,
		TokenRepo:         tokenRepo,
		VerificationRepo:  verificationRepo,
		PasswordResetRepo: passwordResetRepo,
		EmailSender:       &email.NoopSender{},
		JWTManager:        createTestJWTManager(),
		AccessExpiry:      15 * time.Minute,
		RefreshExpiry:     7 * 24 * time.Hour,
	})
}

type verificationLocaleSender struct {
	email.NoopSender
	locale string
}

func (s *verificationLocaleSender) SendVerificationEmail(_ context.Context, _, _, locale string) error {
	s.locale = locale
	return nil
}

type fakeEventRecorder struct {
	events []funnel.Event
}

func (r *fakeEventRecorder) Record(_ context.Context, event funnel.Event) {
	r.events = append(r.events, event)
}

type failingEventStore struct {
	attempts []funnel.Event
}

func (s *failingEventStore) Insert(_ context.Context, event funnel.Event) error {
	s.attempts = append(s.attempts, event)
	return errors.New("event store unavailable")
}

func TestAuthService_SignupEventsAreBestEffort(t *testing.T) {
	var user *userModel.User
	var token *authModel.EmailVerificationToken
	store := &failingEventStore{}
	svc := NewAuthService(AuthServiceConfig{
		UserRepo: &MockUserRepository{
			GetByEmailFunc: func(context.Context, string) (*userModel.User, error) {
				if user == nil {
					return nil, userModel.ErrUserNotFound
				}
				return user, nil
			},
			CreateFunc: func(_ context.Context, u *userModel.User) error {
				u.ID = "user-123"
				user = u
				return nil
			},
		},
		VerificationRepo: &MockEmailVerificationRepository{
			CreateFunc: func(_ context.Context, v *authModel.EmailVerificationToken) error {
				token = v
				return nil
			},
			GetActiveForUserFunc: func(context.Context, string) (*authModel.EmailVerificationToken, error) {
				return token, nil
			},
		},
		EmailSender:   &email.NoopSender{},
		EventRecorder: funnelService.New(store, zap.NewNop()),
	})
	req := &authModel.RegisterRequest{
		Email:       "test@example.com",
		Password:    "password123",
		Locale:      "ua",
		Attribution: []byte(`{"utm_source":"REDDIT","utm_medium":"Social","utm_campaign":"Launch","landing_path":"/s/private?key=value"}`),
	}

	resp, err := svc.Register(t.Context(), req)
	require.NoError(t, err)
	require.NotNil(t, resp)
	require.Equal(t, []funnel.Event{{
		UserID: "user-123", DedupeKey: "user-123",
		Props: funnel.SignUp{SignupSource: "reddit", Medium: "social", Campaign: "launch", LandingPath: "/s/:token", Locale: "uk"},
	}}, store.attempts)

	_, err = svc.Register(t.Context(), req)
	require.ErrorIs(t, err, userModel.ErrUserAlreadyExists)
	require.Len(t, store.attempts, 1)

	require.NotNil(t, token)
	require.NoError(t, svc.VerifyEmail(t.Context(), req.Email, token.Code))
	require.Len(t, store.attempts, 2)
	assert.Equal(t, funnel.Event{UserID: "user-123", DedupeKey: "user-123", Props: funnel.EmailVerified{}}, store.attempts[1])
}

func TestAuthService_VerifyEmail_WrongCodeRecordsNoEvent(t *testing.T) {
	users := &MockUserRepository{
		GetByEmailFunc: func(_ context.Context, email string) (*userModel.User, error) {
			return &userModel.User{ID: "user-123", Email: email}, nil
		},
	}
	verification := &MockEmailVerificationRepository{
		GetActiveForUserFunc: func(_ context.Context, userID string) (*authModel.EmailVerificationToken, error) {
			return &authModel.EmailVerificationToken{
				ID: "token-1", UserID: userID, Code: "123456", ExpiresAt: time.Now().Add(10 * time.Minute),
			}, nil
		},
	}
	svc := createTestServiceFull(users, &MockRefreshTokenRepository{}, verification, &MockPasswordResetRepository{})
	recorder := &fakeEventRecorder{}
	svc.eventRecorder = recorder

	err := svc.VerifyEmail(t.Context(), "test@example.com", "999999")

	require.ErrorIs(t, err, userModel.ErrInvalidVerificationToken)
	assert.Empty(t, recorder.events)
}

func TestAuthService_ResetPassword_RecordsEmailVerifiedOnce(t *testing.T) {
	users := &MockUserRepository{
		GetByEmailFunc: func(_ context.Context, email string) (*userModel.User, error) {
			return &userModel.User{ID: "user-123", Email: email}, nil
		},
	}
	resets := &MockPasswordResetRepository{
		GetActiveForUserFunc: func(_ context.Context, userID string) (*authModel.PasswordResetToken, error) {
			return &authModel.PasswordResetToken{ID: "token-1", UserID: userID, Code: "654321"}, nil
		},
	}
	svc := createTestServiceFull(users, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, resets)
	recorder := &fakeEventRecorder{}
	svc.eventRecorder = recorder

	require.NoError(t, svc.ResetPassword(t.Context(), "test@example.com", "654321", "newpassword123"))

	assert.Equal(t, []funnel.Event{{UserID: "user-123", DedupeKey: "user-123", Props: funnel.EmailVerified{}}}, recorder.events)
}

func newResetPasswordEventTestService(users *MockUserRepository) (*AuthService, *fakeEventRecorder) {
	resets := &MockPasswordResetRepository{
		GetActiveForUserFunc: func(_ context.Context, userID string) (*authModel.PasswordResetToken, error) {
			return &authModel.PasswordResetToken{ID: "token-1", UserID: userID, Code: "654321"}, nil
		},
	}
	svc := createTestServiceFull(users, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, resets)
	recorder := &fakeEventRecorder{}
	svc.eventRecorder = recorder
	return svc, recorder
}

func TestAuthService_ResetPassword_AlreadyVerifiedRecordsNoEvent(t *testing.T) {
	svc, recorder := newResetPasswordEventTestService(&MockUserRepository{
		GetByEmailFunc: func(_ context.Context, email string) (*userModel.User, error) {
			return &userModel.User{ID: "user-123", Email: email, EmailVerified: true}, nil
		},
	})

	require.NoError(t, svc.ResetPassword(t.Context(), "test@example.com", "654321", "newpassword123"))

	assert.Empty(t, recorder.events)
}

func TestAuthService_ResetPassword_SetEmailVerifiedFailureRecordsNoEvent(t *testing.T) {
	svc, recorder := newResetPasswordEventTestService(&MockUserRepository{
		GetByEmailFunc: func(_ context.Context, email string) (*userModel.User, error) {
			return &userModel.User{ID: "user-123", Email: email}, nil
		},
		SetEmailVerifiedFunc: func(context.Context, string) error {
			return errors.New("db error")
		},
	})

	require.NoError(t, svc.ResetPassword(t.Context(), "test@example.com", "654321", "newpassword123"))

	assert.Empty(t, recorder.events)
}

func TestAuthService_VerifyEmail_AlreadyVerifiedRecordsNoEvent(t *testing.T) {
	users := &MockUserRepository{
		GetByEmailFunc: func(_ context.Context, email string) (*userModel.User, error) {
			return &userModel.User{ID: "user-123", Email: email, EmailVerified: true}, nil
		},
	}
	verification := &MockEmailVerificationRepository{
		GetActiveForUserFunc: func(_ context.Context, userID string) (*authModel.EmailVerificationToken, error) {
			return &authModel.EmailVerificationToken{
				ID: "token-1", UserID: userID, Code: "123456", ExpiresAt: time.Now().Add(10 * time.Minute),
			}, nil
		},
	}
	svc := createTestServiceFull(users, &MockRefreshTokenRepository{}, verification, &MockPasswordResetRepository{})
	recorder := &fakeEventRecorder{}
	svc.eventRecorder = recorder

	require.NoError(t, svc.VerifyEmail(t.Context(), "test@example.com", "123456"))

	assert.Empty(t, recorder.events)
}

func TestAuthService_Register(t *testing.T) {
	t.Run("successfully registers a new user and returns message", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
			CreateFunc: func(ctx context.Context, user *userModel.User) error {
				require.Equal(t, "reddit", user.SignupSource)
				require.Empty(t, user.SignupMedium)
				user.ID = "user-123"
				return nil
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		req := &authModel.RegisterRequest{
			Attribution: []byte(`{"utm_source":"REDDIT","utm_medium":42}`),
			Email:       "test@example.com",
			Password:    "password123",
			Locale:      "en",
		}

		resp, err := svc.Register(context.Background(), req)

		require.NoError(t, err)
		assert.NotNil(t, resp)
		assert.Contains(t, resp.Message, "check your email")
	})

	t.Run("returns error for invalid email", func(t *testing.T) {
		svc := createTestService(&MockUserRepository{}, &MockRefreshTokenRepository{})

		req := &authModel.RegisterRequest{
			Email:    "invalid-email",
			Password: "password123",
		}

		resp, err := svc.Register(context.Background(), req)

		assert.Nil(t, resp)
		assert.Equal(t, userModel.ErrInvalidEmail, err)
	})

	t.Run("returns error for short password", func(t *testing.T) {
		svc := createTestService(&MockUserRepository{}, &MockRefreshTokenRepository{})

		req := &authModel.RegisterRequest{
			Email:    "test@example.com",
			Password: "short",
		}

		resp, err := svc.Register(context.Background(), req)

		assert.Nil(t, resp)
		assert.Equal(t, userModel.ErrInvalidPassword, err)
	})

	t.Run("returns error if user already exists", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "existing-user", Email: "test@example.com"}, nil
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		req := &authModel.RegisterRequest{
			Email:    "test@example.com",
			Password: "password123",
		}

		resp, err := svc.Register(context.Background(), req)

		assert.Nil(t, resp)
		assert.Equal(t, userModel.ErrUserAlreadyExists, err)
	})

	for _, tt := range []struct {
		name, locale, want string
	}{
		{"empty locale", "", "en"},
		{"unsupported locale", "fr", "en"},
		{"regional locale", "ru-RU", "en"},
		{"English", "en", "en"},
		{"Russian", "ru", "ru"},
		{"Russian with surrounding spaces", " ru ", "ru"},
		{"legacy Ukrainian", "ua", "uk"},
		{"mixed case Ukrainian", "Uk", "uk"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			var storedLocale string
			users := &MockUserRepository{
				CreateFunc: func(_ context.Context, user *userModel.User) error {
					storedLocale = user.Locale
					user.ID = "user-123"
					return nil
				},
			}
			sender := &verificationLocaleSender{}
			svc := createTestService(users, &MockRefreshTokenRepository{})
			svc.emailSender = sender

			_, err := svc.Register(t.Context(), &authModel.RegisterRequest{
				Email:    "test@example.com",
				Password: "password123",
				Locale:   tt.locale,
			})
			require.NoError(t, err)
			assert.Equal(t, tt.want, storedLocale)
			assert.Equal(t, tt.want, sender.locale)
		})
	}
}

func TestAuthService_Login(t *testing.T) {
	t.Run("successfully logs in verified user", func(t *testing.T) {
		passwordHash, _ := auth.HashPassword("password123")
		existingUser := &userModel.User{
			ID:            "user-123",
			Email:         "test@example.com",
			Name:          "Test User",
			PasswordHash:  passwordHash,
			Locale:        "en",
			EmailVerified: true,
			CreatedAt:     time.Now(),
			UpdatedAt:     time.Now(),
		}

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return existingUser, nil
			},
		}

		mockTokenRepo := &MockRefreshTokenRepository{
			CreateFunc: func(ctx context.Context, token *authModel.RefreshToken) error {
				return nil
			},
		}

		svc := createTestService(mockUserRepo, mockTokenRepo)

		req := &authModel.LoginRequest{
			Email:    "test@example.com",
			Password: "password123",
		}

		user, tokens, err := svc.Login(context.Background(), req)

		require.NoError(t, err)
		assert.NotNil(t, user)
		assert.NotNil(t, tokens)
		assert.Equal(t, "user-123", user.ID)
	})

	t.Run("returns error for unverified email", func(t *testing.T) {
		passwordHash, _ := auth.HashPassword("password123")
		existingUser := &userModel.User{
			ID:            "user-123",
			Email:         "test@example.com",
			PasswordHash:  passwordHash,
			EmailVerified: false,
		}

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return existingUser, nil
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		req := &authModel.LoginRequest{
			Email:    "test@example.com",
			Password: "password123",
		}

		user, tokens, err := svc.Login(context.Background(), req)

		assert.Nil(t, user)
		assert.Nil(t, tokens)
		assert.Equal(t, userModel.ErrEmailNotVerified, err)
	})

	t.Run("returns error for non-existent user", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		req := &authModel.LoginRequest{
			Email:    "nonexistent@example.com",
			Password: "password123",
		}

		user, tokens, err := svc.Login(context.Background(), req)

		assert.Nil(t, user)
		assert.Nil(t, tokens)
		assert.Equal(t, userModel.ErrInvalidCredentials, err)
	})

	t.Run("returns error for wrong password", func(t *testing.T) {
		passwordHash, _ := auth.HashPassword("correct-password")
		existingUser := &userModel.User{
			ID:            "user-123",
			Email:         "test@example.com",
			PasswordHash:  passwordHash,
			EmailVerified: true,
		}

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return existingUser, nil
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		req := &authModel.LoginRequest{
			Email:    "test@example.com",
			Password: "wrong-password",
		}

		user, tokens, err := svc.Login(context.Background(), req)

		assert.Nil(t, user)
		assert.Nil(t, tokens)
		assert.Equal(t, userModel.ErrInvalidCredentials, err)
	})

	t.Run("normalizes email to lowercase", func(t *testing.T) {
		var queriedEmail string
		passwordHash, _ := auth.HashPassword("password123")

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				queriedEmail = email
				return &userModel.User{
					ID:            "user-123",
					Email:         email,
					PasswordHash:  passwordHash,
					EmailVerified: true,
				}, nil
			},
		}

		mockTokenRepo := &MockRefreshTokenRepository{
			CreateFunc: func(ctx context.Context, token *authModel.RefreshToken) error {
				return nil
			},
		}

		svc := createTestService(mockUserRepo, mockTokenRepo)

		req := &authModel.LoginRequest{
			Email:    "TEST@EXAMPLE.COM",
			Password: "password123",
		}

		_, _, err := svc.Login(context.Background(), req)

		require.NoError(t, err)
		assert.Equal(t, "test@example.com", queriedEmail)
	})
}

func TestAuthService_VerifyEmail(t *testing.T) {
	t.Run("verifies email with correct code", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return &authModel.EmailVerificationToken{
					ID:        "token-1",
					UserID:    userID,
					Code:      "123456",
					Attempts:  0,
					ExpiresAt: time.Now().Add(10 * time.Minute),
				}, nil
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "test@example.com", "123456")
		assert.NoError(t, err)
	})

	t.Run("returns error for wrong code", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return &authModel.EmailVerificationToken{
					ID:        "token-1",
					UserID:    userID,
					Code:      "123456",
					Attempts:  0,
					ExpiresAt: time.Now().Add(10 * time.Minute),
				}, nil
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "test@example.com", "999999")
		assert.Equal(t, userModel.ErrInvalidVerificationToken, err)
	})

	t.Run("returns too many attempts after 5 failures", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return &authModel.EmailVerificationToken{
					ID:        "token-1",
					UserID:    userID,
					Code:      "123456",
					Attempts:  5,
					ExpiresAt: time.Now().Add(10 * time.Minute),
				}, nil
			},
			IncrementAttemptsFunc: func(ctx context.Context, id string, maxAttempts int) (int, error) {
				return 0, userModel.ErrTooManyAttempts
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "test@example.com", "123456")
		assert.Equal(t, userModel.ErrTooManyAttempts, err)
	})

	t.Run("returns error for unknown email", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "unknown@example.com", "123456")
		assert.Equal(t, userModel.ErrInvalidVerificationToken, err)
	})

	t.Run("returns error when no active token exists", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return nil, errors.New("not found")
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "test@example.com", "123456")
		assert.Equal(t, userModel.ErrInvalidVerificationToken, err)
	})
}

func TestAuthService_ResetPassword(t *testing.T) {
	updateErr := errors.New("password update failed")
	cleanupErr := errors.New("verification cleanup failed")
	for _, tt := range []struct {
		name       string
		code       string
		updateErr  error
		verifyErr  error
		cleanupErr error
		wantErr    error
	}{
		{name: "correct code verifies email and clears tokens", code: "654321"},
		{name: "wrong code leaves account unchanged", code: "000000", wantErr: userModel.ErrInvalidResetToken},
		{name: "failed password update leaves account unverified", code: "654321", updateErr: updateErr, wantErr: updateErr},
		{name: "verification failure preserves pending verification code", code: "654321", verifyErr: errors.New("verification failed")},
		{name: "cleanup errors do not undo a completed reset", code: "654321", cleanupErr: cleanupErr},
	} {
		t.Run(tt.name, func(t *testing.T) {
			user := &userModel.User{ID: "user-123", Email: "test@example.com"}
			users := &MockUserRepository{
				GetByEmailFunc: func(context.Context, string) (*userModel.User, error) {
					return user, nil
				},
				UpdatePasswordHashFunc: func(_ context.Context, userID, hash string) error {
					assert.Equal(t, user.ID, userID)
					if tt.updateErr == nil {
						user.PasswordHash = hash
					}
					return tt.updateErr
				},
				SetEmailVerifiedFunc: func(_ context.Context, userID string) error {
					assert.Equal(t, user.ID, userID)
					assert.NotEmpty(t, user.PasswordHash)
					user.EmailVerified = tt.verifyErr == nil
					return tt.verifyErr
				},
			}
			resets := &MockPasswordResetRepository{
				GetActiveForUserFunc: func(_ context.Context, userID string) (*authModel.PasswordResetToken, error) {
					return &authModel.PasswordResetToken{ID: "token-1", UserID: userID, Code: "654321"}, nil
				},
			}
			var deletedFor, revokedFor string
			verification := &MockEmailVerificationRepository{
				DeleteForUserFunc: func(_ context.Context, userID string) error {
					assert.NotEmpty(t, user.PasswordHash)
					deletedFor = userID
					return tt.cleanupErr
				},
			}
			refresh := &MockRefreshTokenRepository{
				RevokeAllForUserFunc: func(_ context.Context, userID string) error {
					revokedFor = userID
					return nil
				},
				CreateFunc: func(context.Context, *authModel.RefreshToken) error {
					t.Fatal("password reset must not create a session")
					return nil
				},
			}
			svc := createTestServiceFull(users, refresh, verification, resets)

			err := svc.ResetPassword(t.Context(), user.Email, tt.code, "newpassword123")
			require.ErrorIs(t, err, tt.wantErr)
			if tt.wantErr != nil {
				assert.Empty(t, user.PasswordHash)
				assert.False(t, user.EmailVerified)
				assert.Empty(t, deletedFor)
				assert.Empty(t, revokedFor)
				return
			}
			assert.Equal(t, tt.verifyErr == nil, user.EmailVerified)
			if tt.verifyErr != nil {
				assert.Empty(t, deletedFor)
			} else {
				assert.Equal(t, user.ID, deletedFor)
			}
			assert.Equal(t, user.ID, revokedFor)
		})
	}

	t.Run("returns too many attempts", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.PasswordResetToken, error) {
				return &authModel.PasswordResetToken{
					ID:        "token-1",
					UserID:    userID,
					Code:      "654321",
					Attempts:  5,
					ExpiresAt: time.Now().Add(10 * time.Minute),
				}, nil
			},
			IncrementAttemptsFunc: func(ctx context.Context, id string, maxAttempts int) (int, error) {
				return 0, userModel.ErrTooManyAttempts
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ResetPassword(context.Background(), "test@example.com", "654321", "newpassword123")
		assert.Equal(t, userModel.ErrTooManyAttempts, err)
	})

	t.Run("returns error for short password", func(t *testing.T) {
		svc := createTestServiceFull(&MockUserRepository{}, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, &MockPasswordResetRepository{})

		err := svc.ResetPassword(context.Background(), "test@example.com", "654321", "short")
		assert.Equal(t, userModel.ErrInvalidPassword, err)
	})

	t.Run("returns error for unknown email", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, &MockPasswordResetRepository{})

		err := svc.ResetPassword(context.Background(), "unknown@example.com", "654321", "newpassword123")
		assert.Equal(t, userModel.ErrInvalidResetToken, err)
	})
}

func TestAuthService_RefreshTokens(t *testing.T) {
	t.Run("successfully refreshes tokens with valid refresh token", func(t *testing.T) {
		jwtManager := createTestJWTManager()
		refreshToken, _ := jwtManager.GenerateRefreshToken("user-123")

		mockTokenRepo := &MockRefreshTokenRepository{
			RevokeIfValidFunc: func(ctx context.Context, hash string) (bool, error) {
				return true, nil
			},
			CreateFunc: func(ctx context.Context, token *authModel.RefreshToken) error {
				return nil
			},
		}

		svc := createTestService(&MockUserRepository{}, mockTokenRepo)

		tokens, err := svc.RefreshTokens(context.Background(), refreshToken)

		require.NoError(t, err)
		assert.NotNil(t, tokens)
		assert.NotEmpty(t, tokens.AccessToken)
		assert.NotEmpty(t, tokens.RefreshToken)
	})

	t.Run("returns error for invalid refresh token", func(t *testing.T) {
		svc := createTestService(&MockUserRepository{}, &MockRefreshTokenRepository{})

		tokens, err := svc.RefreshTokens(context.Background(), "invalid-token")

		assert.Nil(t, tokens)
		assert.Error(t, err)
		assert.Contains(t, err.Error(), "invalid refresh token")
	})

	t.Run("returns error for revoked refresh token", func(t *testing.T) {
		jwtManager := createTestJWTManager()
		refreshToken, _ := jwtManager.GenerateRefreshToken("user-123")

		mockTokenRepo := &MockRefreshTokenRepository{
			RevokeIfValidFunc: func(ctx context.Context, hash string) (bool, error) {
				return false, nil
			},
		}

		svc := createTestService(&MockUserRepository{}, mockTokenRepo)

		tokens, err := svc.RefreshTokens(context.Background(), refreshToken)

		assert.Nil(t, tokens)
		assert.Error(t, err)
		assert.Contains(t, err.Error(), "expired or revoked")
	})
}

func TestAuthService_Logout(t *testing.T) {
	t.Run("successfully logs out user", func(t *testing.T) {
		var revokedUserID string

		mockTokenRepo := &MockRefreshTokenRepository{
			RevokeAllForUserFunc: func(ctx context.Context, userID string) error {
				revokedUserID = userID
				return nil
			},
		}

		svc := createTestService(&MockUserRepository{}, mockTokenRepo)

		err := svc.Logout(context.Background(), "user-123")

		require.NoError(t, err)
		assert.Equal(t, "user-123", revokedUserID)
	})

	t.Run("returns error from repository", func(t *testing.T) {
		expectedError := errors.New("database error")

		mockTokenRepo := &MockRefreshTokenRepository{
			RevokeAllForUserFunc: func(ctx context.Context, userID string) error {
				return expectedError
			},
		}

		svc := createTestService(&MockUserRepository{}, mockTokenRepo)

		err := svc.Logout(context.Background(), "user-123")

		assert.Equal(t, expectedError, err)
	})
}

func TestGenerateCode(t *testing.T) {
	t.Run("generates 6-digit code", func(t *testing.T) {
		code, err := generateCode()
		require.NoError(t, err)
		assert.Len(t, code, 6)
	})

	t.Run("generates codes with leading zeros", func(t *testing.T) {
		// Run multiple times to check format is always 6 digits
		for i := 0; i < 100; i++ {
			code, err := generateCode()
			require.NoError(t, err)
			assert.Len(t, code, 6, "code should always be 6 characters")
		}
	})
}

func TestIsValidEmail(t *testing.T) {
	tests := []struct {
		email    string
		expected bool
	}{
		{"test@example.com", true},
		{"user.name@domain.org", true},
		{"user+tag@example.co.uk", true},
		{"invalid-email", false},
		{"@example.com", false},
		{"user@", false},
		{"", false},
		{"user@domain", false},
	}

	for _, tt := range tests {
		t.Run(tt.email, func(t *testing.T) {
			result := isValidEmail(tt.email)
			assert.Equal(t, tt.expected, result)
		})
	}
}

// --- ResendVerification tests ---

func TestAuthService_ResendVerification(t *testing.T) {
	t.Run("returns nil for non-existent email (no enumeration)", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		err := svc.ResendVerification(context.Background(), "unknown@example.com")
		assert.NoError(t, err)
	})

	t.Run("returns nil for already verified user", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{
					ID:            "user-123",
					Email:         email,
					EmailVerified: true,
				}, nil
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		err := svc.ResendVerification(context.Background(), "verified@example.com")
		assert.NoError(t, err)
	})

	t.Run("sends verification email for unverified user", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{
					ID:            "user-123",
					Email:         email,
					Locale:        "en",
					EmailVerified: false,
				}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.ResendVerification(context.Background(), "unverified@example.com")
		assert.NoError(t, err)
	})

	t.Run("normalizes email to lowercase", func(t *testing.T) {
		var queriedEmail string
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				queriedEmail = email
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		_ = svc.ResendVerification(context.Background(), "  TEST@EXAMPLE.COM  ")
		assert.Equal(t, "test@example.com", queriedEmail)
	})
}

// --- ForgotPassword tests ---

func TestAuthService_ForgotPassword(t *testing.T) {
	t.Run("returns nil for non-existent email (no enumeration)", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		err := svc.ForgotPassword(context.Background(), "unknown@example.com")
		assert.NoError(t, err)
	})

	t.Run("creates reset token and sends email", func(t *testing.T) {
		var createdToken *authModel.PasswordResetToken

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{
					ID:     "user-123",
					Email:  email,
					Locale: "en",
				}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			CreateFunc: func(ctx context.Context, token *authModel.PasswordResetToken) error {
				createdToken = token
				return nil
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ForgotPassword(context.Background(), "test@example.com")

		assert.NoError(t, err)
		assert.NotNil(t, createdToken)
		assert.Equal(t, "user-123", createdToken.UserID)
		assert.Len(t, createdToken.Code, 6)
	})

	t.Run("deletes old reset tokens before creating new one", func(t *testing.T) {
		deleteForUserCalled := false

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{
					ID:    "user-123",
					Email: email,
				}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			DeleteForUserFunc: func(ctx context.Context, userID string) error {
				deleteForUserCalled = true
				assert.Equal(t, "user-123", userID)
				return nil
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		_ = svc.ForgotPassword(context.Background(), "test@example.com")
		assert.True(t, deleteForUserCalled)
	})

	t.Run("returns nil when token creation fails", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{
					ID:    "user-123",
					Email: email,
				}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			CreateFunc: func(ctx context.Context, token *authModel.PasswordResetToken) error {
				return errors.New("db error")
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ForgotPassword(context.Background(), "test@example.com")
		assert.NoError(t, err) // always returns nil
	})

	t.Run("normalizes email to lowercase", func(t *testing.T) {
		var queriedEmail string
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				queriedEmail = email
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		_ = svc.ForgotPassword(context.Background(), "  TEST@EXAMPLE.COM  ")
		assert.Equal(t, "test@example.com", queriedEmail)
	})
}

// --- ResetPassword additional edge cases ---

func TestAuthService_ResetPassword_Additional(t *testing.T) {
	t.Run("returns error for too long password (>72)", func(t *testing.T) {
		svc := createTestServiceFull(&MockUserRepository{}, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, &MockPasswordResetRepository{})

		longPassword := make([]byte, 73)
		for i := range longPassword {
			longPassword[i] = 'a'
		}

		err := svc.ResetPassword(context.Background(), "test@example.com", "654321", string(longPassword))
		assert.ErrorIs(t, err, userModel.ErrPasswordTooLong)
	})

	t.Run("returns error when no active token exists", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.PasswordResetToken, error) {
				return nil, errors.New("not found")
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ResetPassword(context.Background(), "test@example.com", "654321", "newpassword123")
		assert.Equal(t, userModel.ErrInvalidResetToken, err)
	})

	t.Run("returns too many attempts on fast path", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.PasswordResetToken, error) {
				return &authModel.PasswordResetToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "654321",
					Attempts: 5, // Already at max
				}, nil
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ResetPassword(context.Background(), "test@example.com", "654321", "newpassword123")
		assert.Equal(t, userModel.ErrTooManyAttempts, err)
	})

	t.Run("increment attempts DB error returns invalid token", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.PasswordResetToken, error) {
				return &authModel.PasswordResetToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "654321",
					Attempts: 0,
				}, nil
			},
			IncrementAttemptsFunc: func(ctx context.Context, id string, maxAttempts int) (int, error) {
				return 0, errors.New("db connection lost")
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ResetPassword(context.Background(), "test@example.com", "654321", "newpassword123")
		assert.Equal(t, userModel.ErrInvalidResetToken, err)
	})

	t.Run("wrong code at max attempts returns too many attempts", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.PasswordResetToken, error) {
				return &authModel.PasswordResetToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "654321",
					Attempts: 4,
				}, nil
			},
			IncrementAttemptsFunc: func(ctx context.Context, id string, maxAttempts int) (int, error) {
				return 5, nil // now at max
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ResetPassword(context.Background(), "test@example.com", "000000", "newpassword123")
		assert.Equal(t, userModel.ErrTooManyAttempts, err)
	})

	t.Run("revokes refresh tokens after password reset", func(t *testing.T) {
		revokeAllCalled := false

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		passwordResetRepo := &MockPasswordResetRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.PasswordResetToken, error) {
				return &authModel.PasswordResetToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "654321",
					Attempts: 0,
				}, nil
			},
		}

		tokenRepo := &MockRefreshTokenRepository{
			RevokeAllForUserFunc: func(ctx context.Context, userID string) error {
				revokeAllCalled = true
				assert.Equal(t, "user-123", userID)
				return nil
			},
		}

		svc := createTestServiceFull(mockUserRepo, tokenRepo, &MockEmailVerificationRepository{}, passwordResetRepo)

		err := svc.ResetPassword(context.Background(), "test@example.com", "654321", "newpassword123")
		assert.NoError(t, err)
		assert.True(t, revokeAllCalled)
	})
}

// --- VerifyEmail additional edge cases ---

func TestAuthService_VerifyEmail_Additional(t *testing.T) {
	t.Run("increment attempts DB error returns invalid token", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return &authModel.EmailVerificationToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "123456",
					Attempts: 0,
				}, nil
			},
			IncrementAttemptsFunc: func(ctx context.Context, id string, maxAttempts int) (int, error) {
				return 0, errors.New("db connection lost")
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "test@example.com", "123456")
		assert.Equal(t, userModel.ErrInvalidVerificationToken, err)
	})

	t.Run("wrong code at max attempts returns too many attempts", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return &authModel.EmailVerificationToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "123456",
					Attempts: 4,
				}, nil
			},
			IncrementAttemptsFunc: func(ctx context.Context, id string, maxAttempts int) (int, error) {
				return 5, nil // now at max
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "test@example.com", "000000")
		assert.Equal(t, userModel.ErrTooManyAttempts, err)
	})

	t.Run("set email verified error propagates", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
			SetEmailVerifiedFunc: func(ctx context.Context, userID string) error {
				return errors.New("db error")
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return &authModel.EmailVerificationToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "123456",
					Attempts: 0,
				}, nil
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})
		recorder := &fakeEventRecorder{}
		svc.eventRecorder = recorder

		err := svc.VerifyEmail(context.Background(), "test@example.com", "123456")
		assert.Empty(t, recorder.events)
		assert.Error(t, err)
		assert.Equal(t, "db error", err.Error())
	})

	t.Run("mark used error is non-fatal", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{ID: "user-123", Email: email}, nil
			},
		}

		verificationRepo := &MockEmailVerificationRepository{
			GetActiveForUserFunc: func(ctx context.Context, userID string) (*authModel.EmailVerificationToken, error) {
				return &authModel.EmailVerificationToken{
					ID:       "token-1",
					UserID:   userID,
					Code:     "123456",
					Attempts: 0,
				}, nil
			},
			MarkUsedFunc: func(ctx context.Context, id string) error {
				return errors.New("mark used error")
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, verificationRepo, &MockPasswordResetRepository{})

		err := svc.VerifyEmail(context.Background(), "test@example.com", "123456")
		assert.NoError(t, err) // Mark used error is non-fatal
	})

	t.Run("normalizes email to lowercase", func(t *testing.T) {
		var queriedEmail string
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				queriedEmail = email
				return nil, userModel.ErrUserNotFound
			},
		}

		svc := createTestServiceFull(mockUserRepo, &MockRefreshTokenRepository{}, &MockEmailVerificationRepository{}, &MockPasswordResetRepository{})

		_ = svc.VerifyEmail(context.Background(), "  TEST@EXAMPLE.COM  ", "123456")
		assert.Equal(t, "test@example.com", queriedEmail)
	})
}

// --- RefreshTokens additional edge cases ---

func TestAuthService_RefreshTokens_Additional(t *testing.T) {
	t.Run("returns error when RevokeIfValid fails", func(t *testing.T) {
		jwtManager := createTestJWTManager()
		refreshToken, _ := jwtManager.GenerateRefreshToken("user-123")

		mockTokenRepo := &MockRefreshTokenRepository{
			RevokeIfValidFunc: func(ctx context.Context, hash string) (bool, error) {
				return false, errors.New("db error")
			},
		}

		svc := createTestService(&MockUserRepository{}, mockTokenRepo)

		tokens, err := svc.RefreshTokens(context.Background(), refreshToken)

		assert.Nil(t, tokens)
		assert.Error(t, err)
		assert.Contains(t, err.Error(), "invalid refresh token")
	})

	t.Run("returns error when token store create fails", func(t *testing.T) {
		jwtManager := createTestJWTManager()
		refreshToken, _ := jwtManager.GenerateRefreshToken("user-123")

		mockTokenRepo := &MockRefreshTokenRepository{
			RevokeIfValidFunc: func(ctx context.Context, hash string) (bool, error) {
				return true, nil
			},
			CreateFunc: func(ctx context.Context, token *authModel.RefreshToken) error {
				return errors.New("token store error")
			},
		}

		svc := createTestService(&MockUserRepository{}, mockTokenRepo)

		tokens, err := svc.RefreshTokens(context.Background(), refreshToken)

		assert.Nil(t, tokens)
		assert.Error(t, err)
	})
}

// --- Register additional edge cases ---

func TestAuthService_Register_Additional(t *testing.T) {
	t.Run("returns error for too long password (>72)", func(t *testing.T) {
		svc := createTestService(&MockUserRepository{}, &MockRefreshTokenRepository{})

		longPassword := make([]byte, 73)
		for i := range longPassword {
			longPassword[i] = 'a'
		}

		req := &authModel.RegisterRequest{
			Email:    "test@example.com",
			Password: string(longPassword),
		}

		resp, err := svc.Register(context.Background(), req)

		assert.Nil(t, resp)
		assert.ErrorIs(t, err, userModel.ErrPasswordTooLong)
	})

	// The two limits are defined in different units and must be enforced in the
	// unit each one actually uses: the published minimum is 8 CHARACTERS, and
	// bcrypt's maximum is 72 BYTES.
	t.Run("enforces the character minimum and the bcrypt byte maximum", func(t *testing.T) {
		svc := createTestService(&MockUserRepository{}, &MockRefreshTokenRepository{})

		tests := []struct {
			name     string
			password string
			wantErr  error
		}{
			{name: "7 ascii characters is too short", password: strings.Repeat("a", 7), wantErr: userModel.ErrInvalidPassword},
			{name: "8 ascii characters is the minimum", password: strings.Repeat("a", 8)},
			{
				// 5 characters, but 10 bytes: a byte-based minimum would have
				// accepted this even though it breaks the published rule.
				name:     "5 cyrillic characters is 10 bytes and still too short",
				password: strings.Repeat("я", 5),
				wantErr:  userModel.ErrInvalidPassword,
			},
			{name: "8 cyrillic characters meets the minimum", password: strings.Repeat("я", 8)},
			{name: "72 ascii characters is accepted", password: strings.Repeat("a", 72)},
			{name: "73 ascii characters is too long", password: strings.Repeat("a", 73), wantErr: userModel.ErrPasswordTooLong},
			{
				// 37 characters — comfortably under any character cap, but 74
				// bytes, which bcrypt refuses.
				name:     "37 cyrillic characters is 74 bytes and too long",
				password: strings.Repeat("я", 37),
				wantErr:  userModel.ErrPasswordTooLong,
			},
			{name: "36 cyrillic characters is 72 bytes and accepted", password: strings.Repeat("я", 36)},
		}

		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				_, err := svc.Register(context.Background(), &authModel.RegisterRequest{
					Email:    "test@example.com",
					Password: tt.password,
				})

				if tt.wantErr == nil {
					// Accepted lengths get past validation; whatever happens
					// after that is a different code path.
					assert.NotErrorIs(t, err, userModel.ErrInvalidPassword)
					assert.NotErrorIs(t, err, userModel.ErrPasswordTooLong)
					return
				}
				assert.ErrorIs(t, err, tt.wantErr)
			})
		}
	})

	t.Run("returns error when user create fails", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
			CreateFunc: func(ctx context.Context, user *userModel.User) error {
				return errors.New("create error")
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})
		recorder := &fakeEventRecorder{}
		svc.eventRecorder = recorder

		req := &authModel.RegisterRequest{
			Email:    "test@example.com",
			Password: "password123",
		}

		resp, err := svc.Register(context.Background(), req)

		assert.Empty(t, recorder.events)
		assert.Nil(t, resp)
		assert.Error(t, err)
	})

	t.Run("subscription creator error propagates", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
			CreateFunc: func(ctx context.Context, user *userModel.User) error {
				user.ID = "user-123"
				return nil
			},
		}

		mockSubCreator := &MockSubscriptionCreator{
			EnsureFreeSubscriptionFunc: func(ctx context.Context, userID string) error {
				return errors.New("sub error")
			},
		}

		recorder := &fakeEventRecorder{}
		svc := NewAuthService(AuthServiceConfig{
			UserRepo:            mockUserRepo,
			TokenRepo:           &MockRefreshTokenRepository{},
			VerificationRepo:    &MockEmailVerificationRepository{},
			PasswordResetRepo:   &MockPasswordResetRepository{},
			EmailSender:         &email.NoopSender{},
			JWTManager:          createTestJWTManager(),
			AccessExpiry:        15 * time.Minute,
			RefreshExpiry:       7 * 24 * time.Hour,
			SubscriptionCreator: mockSubCreator,
			EventRecorder:       recorder,
		})

		req := &authModel.RegisterRequest{
			Email:    "test@example.com",
			Password: "password123",
		}

		resp, err := svc.Register(context.Background(), req)

		assert.Nil(t, resp)
		assert.Error(t, err)
		assert.Contains(t, err.Error(), "sub error")
		require.Len(t, recorder.events, 1)
		assert.Equal(t, "user-123", recorder.events[0].DedupeKey)
		assert.IsType(t, funnel.SignUp{}, recorder.events[0].Props)
	})

	t.Run("normalizes email to lowercase and sets name from email prefix", func(t *testing.T) {
		var createdUser *userModel.User

		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, userModel.ErrUserNotFound
			},
			CreateFunc: func(ctx context.Context, user *userModel.User) error {
				createdUser = user
				user.ID = "user-123"
				return nil
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		req := &authModel.RegisterRequest{
			Email:    "MyName@Example.COM",
			Password: "password123",
		}

		_, err := svc.Register(context.Background(), req)

		require.NoError(t, err)
		assert.Equal(t, "myname@example.com", createdUser.Email)
		assert.Equal(t, "myname", createdUser.Name)
	})
}

// MockSubscriptionCreator implements SubscriptionCreator
type MockSubscriptionCreator struct {
	EnsureFreeSubscriptionFunc func(ctx context.Context, userID string) error
}

func (m *MockSubscriptionCreator) EnsureFreeSubscription(ctx context.Context, userID string) error {
	if m.EnsureFreeSubscriptionFunc != nil {
		return m.EnsureFreeSubscriptionFunc(ctx, userID)
	}
	return nil
}

// --- Login additional edge cases ---

func TestAuthService_Login_Additional(t *testing.T) {
	t.Run("returns error when GetByEmail has non-UserNotFound error", func(t *testing.T) {
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return nil, errors.New("db connection error")
			},
		}

		svc := createTestService(mockUserRepo, &MockRefreshTokenRepository{})

		req := &authModel.LoginRequest{
			Email:    "test@example.com",
			Password: "password123",
		}

		user, tokens, err := svc.Login(context.Background(), req)

		assert.Nil(t, user)
		assert.Nil(t, tokens)
		assert.Error(t, err)
		assert.Equal(t, "db connection error", err.Error())
	})

	t.Run("returns error when token generation fails", func(t *testing.T) {
		passwordHash, _ := auth.HashPassword("password123")
		mockUserRepo := &MockUserRepository{
			GetByEmailFunc: func(ctx context.Context, email string) (*userModel.User, error) {
				return &userModel.User{
					ID:            "user-123",
					Email:         email,
					PasswordHash:  passwordHash,
					EmailVerified: true,
				}, nil
			},
		}

		mockTokenRepo := &MockRefreshTokenRepository{
			CreateFunc: func(ctx context.Context, token *authModel.RefreshToken) error {
				return errors.New("token store error")
			},
		}

		svc := createTestService(mockUserRepo, mockTokenRepo)

		req := &authModel.LoginRequest{
			Email:    "test@example.com",
			Password: "password123",
		}

		user, tokens, err := svc.Login(context.Background(), req)

		assert.Nil(t, user)
		assert.Nil(t, tokens)
		assert.Error(t, err)
	})
}

// --- NewAuthService nil logger ---

func TestNewAuthService_NilLogger(t *testing.T) {
	svc := NewAuthService(AuthServiceConfig{
		Logger: nil,
	})

	assert.NotNil(t, svc)
	assert.NotNil(t, svc.logger)
}
