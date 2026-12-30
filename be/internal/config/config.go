package config

import (
	"fmt"
	"log/slog"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
)

// PlanLimitsYAML mirrors model.PlanLimits with yaml tags for config loading.
type PlanLimitsYAML struct {
	MaxJobs           int `yaml:"max_jobs"`
	MaxResumes        int `yaml:"max_resumes"`
	MaxAIRequests     int `yaml:"max_ai_requests"`
	MaxJobParses      int `yaml:"max_job_parses"`
	MaxResumeBuilders int `yaml:"max_resume_builders"`
	MaxCoverLetters   int `yaml:"max_cover_letters"`
}

// TelegramConfig holds Telegram bot configuration for support messages.
type TelegramConfig struct {
	BotToken string
	ChatID   string
}

// Config holds all configuration for the application
type Config struct {
	AdminEmails                        string
	AIProviderMonthlyBudgetNanodollars int64
	Server                             ServerConfig
	Database                           DatabaseConfig
	Redis                              RedisConfig
	JWT                                JWTConfig
	Log                                LogConfig
	S3                                 S3Config
	GoogleCalendar                     GoogleCalendarConfig
	Anthropic                          AnthropicConfig
	Creem                              CreemConfig
	Sentry                             SentryConfig
	Resend                             ResendConfig
	Telegram                           TelegramConfig
	Features                           FeaturesConfig
	Plans                              map[string]PlanLimitsYAML
}

// FeaturesConfig holds feature flags that can be toggled per environment.
type FeaturesConfig struct {
	SentryEnabled bool
	EmailEnabled  bool
	// PaymentsEnabled gates new purchases and self-service plan management.
	PaymentsEnabled bool
	// BillingWebhookEnabled gates webhook ingestion. It is separate from
	// PaymentsEnabled, but follows its value by default. Set it explicitly to
	// true when closing checkout while keeping billing lifecycle events flowing.
	BillingWebhookEnabled bool
}

// SentryConfig holds Sentry error tracking configuration
type SentryConfig struct {
	DSN     string
	Release string
	// TracesSampleRate is the share of requests traced, 0 to 1; 0 turns
	// performance tracing off while keeping error reporting.
	TracesSampleRate float64
}

// ResendConfig holds Resend email service configuration
type ResendConfig struct {
	APIKey      string
	FromAddress string
}

// CreemConfig holds Creem payment configuration.
//
// APIKey is sent as `x-api-key`; WebhookSecret is the HMAC SHA256 secret of the
// webhook endpoint. Test and live mode use different keys, and Environment picks
// the matching API host. Product IDs are catalog identifiers, so they are
// configurable rather than hardcoded.
type CreemConfig struct {
	APIKey              string
	WebhookSecret       string
	Environment         string // test or live
	ProProductID        string
	EnterpriseProductID string
}

// AnthropicConfig holds Anthropic API configuration
type AnthropicConfig struct {
	APIKey string
}

// GoogleCalendarConfig holds Google Calendar integration configuration
type GoogleCalendarConfig struct {
	ClientID           string
	ClientSecret       string
	RedirectURL        string
	TokenEncryptionKey string // 64 hex chars = 32 bytes AES key
	FrontendURL        string
}

// ServerConfig holds server configuration
type ServerConfig struct {
	Port           string
	Env            string
	AllowedOrigins string
	FrontendURL    string // internal SPA URL for server-to-server calls (e.g. PDF render)
	PublicBaseURL  string // public origin used to build shareable/OG links
	// TrustedProxies lists the proxy IPs/CIDRs whose X-Forwarded-For is honoured
	// when deriving the client IP. Empty keeps gin's default of trusting every
	// proxy, which lets a caller rotate the header to dodge per-IP rate limits.
	TrustedProxies []string
}

// DatabaseConfig holds database configuration
type DatabaseConfig struct {
	Host            string
	Port            string
	User            string
	Password        string
	DBName          string
	SSLMode         string
	MaxConns        int
	MaxIdleConns    int
	ConnMaxLifetime time.Duration
}

// RedisConfig holds Redis configuration
type RedisConfig struct {
	Host     string
	Port     string
	Password string
	DB       int
}

// JWTConfig holds JWT configuration
type JWTConfig struct {
	AccessSecret  string
	RefreshSecret string
	AccessExpiry  time.Duration
	RefreshExpiry time.Duration
}

// LogConfig holds logging configuration
type LogConfig struct {
	Level  string
	Format string
}

// S3Config holds S3 storage configuration
type S3Config struct {
	Endpoint  string
	Bucket    string
	Region    string
	AccessKey string
	SecretKey string
}

// IgnoresLiveBilling reports a setup that looks healthy and silently drops every
// real payment event: a production server still pointed at Creem's test
// environment while billing is on. It is a warning, not a startup failure,
// because exercising test mode on the production host before go-live is a
// legitimate step.
func (c *Config) IgnoresLiveBilling() bool {
	billingOn := c.Features.PaymentsEnabled || c.Features.BillingWebhookEnabled
	return c.Server.Env == "production" && c.Creem.Environment == "test" && billingOn
}

// Load reads configuration from environment variables
func Load() (*Config, error) {
	// Webhook ingestion follows the checkout unless an operator says otherwise.
	// Reading it here rather than inline keeps that default honest: with billing
	// off (the local default) no webhook secret is needed and the app boots,
	// while turning payments on makes the secret mandatory instead of shipping a
	// deployment whose every delivery is rejected.
	paymentsEnabled := getEnvAsBool("FEATURE_PAYMENTS_ENABLED", false)

	cfg := &Config{
		AdminEmails: getEnv("ADMIN_EMAILS", ""),
		Server: ServerConfig{
			Port:           getEnv("SERVER_PORT", "8080"),
			Env:            getEnv("SERVER_ENV", "development"),
			AllowedOrigins: getEnv("ALLOWED_ORIGINS", "*"),
			FrontendURL:    getEnv("FRONTEND_URL", ""),
			PublicBaseURL:  resolvePublicBaseURL(),
			TrustedProxies: splitList(getEnv("TRUSTED_PROXIES", "")),
		},
		Database: DatabaseConfig{
			Host:            getEnv("DB_HOST", "localhost"),
			Port:            getEnv("DB_PORT", "5432"),
			User:            getEnv("DB_USER", "jobber"),
			Password:        getEnv("DB_PASSWORD", "jobber"),
			DBName:          getEnv("DB_NAME", "jobber"),
			SSLMode:         getEnv("DB_SSL_MODE", "disable"),
			MaxConns:        getEnvAsInt("DB_MAX_CONNS", 25),
			MaxIdleConns:    getEnvAsInt("DB_MAX_IDLE_CONNS", 5),
			ConnMaxLifetime: getEnvAsDuration("DB_CONN_MAX_LIFETIME", 5*time.Minute),
		},
		Redis: RedisConfig{
			Host:     getEnv("REDIS_HOST", "localhost"),
			Port:     getEnv("REDIS_PORT", "6379"),
			Password: getEnv("REDIS_PASSWORD", ""),
			DB:       getEnvAsInt("REDIS_DB", 0),
		},
		JWT: JWTConfig{
			AccessSecret:  getEnv("JWT_ACCESS_SECRET", ""),
			RefreshSecret: getEnv("JWT_REFRESH_SECRET", ""),
			AccessExpiry:  getEnvAsDuration("JWT_ACCESS_EXPIRY", 15*time.Minute),
			RefreshExpiry: getEnvAsDuration("JWT_REFRESH_EXPIRY", 168*time.Hour),
		},
		Log: LogConfig{
			Level:  getEnv("LOG_LEVEL", "info"),
			Format: getEnv("LOG_FORMAT", "json"),
		},
		S3: S3Config{
			Endpoint:  getEnv("S3_ENDPOINT", ""),
			Bucket:    getEnv("S3_BUCKET", ""),
			Region:    getEnv("S3_REGION", "eu-central"),
			AccessKey: getEnv("S3_ACCESS_KEY", ""),
			SecretKey: getEnv("S3_SECRET_KEY", ""),
		},
		GoogleCalendar: GoogleCalendarConfig{
			ClientID:           getEnv("GOOGLE_CALENDAR_CLIENT_ID", ""),
			ClientSecret:       getEnv("GOOGLE_CALENDAR_CLIENT_SECRET", ""),
			RedirectURL:        getEnv("GOOGLE_CALENDAR_REDIRECT_URL", ""),
			TokenEncryptionKey: getEnv("GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY", ""),
			FrontendURL:        getEnv("GOOGLE_CALENDAR_FRONTEND_URL", ""),
		},
		Anthropic: AnthropicConfig{
			APIKey: getEnv("ANTHROPIC_API_KEY", ""),
		},
		Creem: CreemConfig{
			APIKey:              getEnv("CREEM_API_KEY", ""),
			WebhookSecret:       getEnv("CREEM_WEBHOOK_SECRET", ""),
			Environment:         getEnv("CREEM_ENVIRONMENT", "test"),
			ProProductID:        getEnv("CREEM_PRO_PRODUCT_ID", ""),
			EnterpriseProductID: getEnv("CREEM_ENTERPRISE_PRODUCT_ID", ""),
		},
		Sentry: SentryConfig{
			DSN: getEnv("SENTRY_DSN", ""),
			// The image's commit matches the frontend's VITE_SENTRY_RELEASE,
			// so both halves of a deploy report under one Sentry release.
			Release: getEnv("SENTRY_RELEASE", getEnv("BUILD_REVISION", "")),
		},
		Resend: ResendConfig{
			APIKey:      getEnv("RESEND_API_KEY", ""),
			FromAddress: getEnv("RESEND_FROM_ADDRESS", ""),
		},
		Telegram: TelegramConfig{
			BotToken: getEnv("TELEGRAM_BOT_TOKEN", ""),
			ChatID:   getEnv("TELEGRAM_SUPPORT_CHAT_ID", ""),
		},
		Features: FeaturesConfig{
			SentryEnabled:         getEnvAsBool("FEATURE_SENTRY_ENABLED", true),
			EmailEnabled:          getEnvAsBool("FEATURE_EMAIL_ENABLED", true),
			PaymentsEnabled:       paymentsEnabled,
			BillingWebhookEnabled: getEnvAsBool("FEATURE_BILLING_WEBHOOK_ENABLED", paymentsEnabled),
		},
	}

	// Load plan limits from YAML (optional — falls back to hardcoded defaults)
	plansPath := getEnv("PLANS_CONFIG_PATH", "config/plans.yaml")
	cfg.AIProviderMonthlyBudgetNanodollars = loadAIBudgetConfig(plansPath)
	cfg.Plans = loadPlansConfig(plansPath)

	// Validate required fields
	if cfg.JWT.AccessSecret == "" {
		return nil, fmt.Errorf("JWT_ACCESS_SECRET is required")
	}
	// The public origin is what a customer's browser is asked to open: it is
	// the og:url social crawlers fetch, and the "Set a new password" button in
	// the reset email. A value that is not an absolute http(s) URL produces a
	// link that goes nowhere, and nothing downstream can tell that from a
	// broken account — so it fails the boot instead.
	rate, err := sentryTracesSampleRate()
	if err != nil {
		return nil, err
	}
	cfg.Sentry.TracesSampleRate = rate
	if err := validatePublicBaseURL(cfg.Server.PublicBaseURL); err != nil {
		return nil, fmt.Errorf("PUBLIC_BASE_URL must be an absolute http(s) URL: %w", err)
	}
	if cfg.JWT.RefreshSecret == "" {
		return nil, fmt.Errorf("JWT_REFRESH_SECRET is required")
	}

	// Billing guards — fail at startup rather than at the first checkout.
	if cfg.Features.PaymentsEnabled && cfg.Creem.APIKey == "" {
		return nil, fmt.Errorf("CREEM_API_KEY is required when FEATURE_PAYMENTS_ENABLED=true")
	}
	// Without a product ID a checkout never opens and says nothing about why, and
	// ingestion cannot tell which plan a subscription event grants, so every
	// non-cancellation would fail and be retried until Creem gives up.
	billingOn := cfg.Features.PaymentsEnabled || cfg.Features.BillingWebhookEnabled
	if billingOn && cfg.Creem.ProProductID == "" && cfg.Creem.EnterpriseProductID == "" {
		return nil, fmt.Errorf("CREEM_PRO_PRODUCT_ID or CREEM_ENTERPRISE_PRODUCT_ID is required when " +
			"FEATURE_PAYMENTS_ENABLED=true or FEATURE_BILLING_WEBHOOK_ENABLED=true")
	}
	if cfg.Creem.Environment != "test" && cfg.Creem.Environment != "live" {
		return nil, fmt.Errorf("CREEM_ENVIRONMENT must be 'test' or 'live', got %q", cfg.Creem.Environment)
	}
	// Without the secret every delivery is rejected, so the server would run
	// looking healthy while silently dropping every renewal and cancellation.
	// Refusing to start makes that a deploy failure someone sees.
	if cfg.Features.BillingWebhookEnabled && cfg.Creem.WebhookSecret == "" {
		return nil, fmt.Errorf("CREEM_WEBHOOK_SECRET is required when FEATURE_BILLING_WEBHOOK_ENABLED=true " +
			"(it defaults to the value of FEATURE_PAYMENTS_ENABLED); set the secret or set FEATURE_BILLING_WEBHOOK_ENABLED=false")
	}

	// Production security guards
	if cfg.Server.Env == "production" {
		if cfg.Server.AllowedOrigins == "*" {
			return nil, fmt.Errorf("ALLOWED_ORIGINS must not be '*' in production")
		}
		if len(cfg.JWT.AccessSecret) < 32 {
			return nil, fmt.Errorf("JWT_ACCESS_SECRET must be at least 32 characters in production")
		}
		if len(cfg.JWT.RefreshSecret) < 32 {
			return nil, fmt.Errorf("JWT_REFRESH_SECRET must be at least 32 characters in production")
		}
		if !isInternalDatabaseHost(cfg.Database.Host) && !enforcesTLS(cfg.Database.SSLMode) {
			return nil, fmt.Errorf("DB_SSL_MODE must be require, verify-ca or verify-full in production "+
				"for DB_HOST %q: only a loopback or single-label host may run without TLS", cfg.Database.Host)
		}
	}

	return cfg, nil
}

// isInternalDatabaseHost reports a database reached without crossing a network
// anyone else shares: a loopback address, or a single-label name. Public DNS has
// no single-label hosts, so such a name comes from a local resolver, which is how
// the backend finds the Compose service `postgres` on the private Docker bridge.
//
// A private IP does not count: unlike a Docker service name it can sit on a VPC
// that spans machines. See docs/adr/0004-production-mode.md.
func isInternalDatabaseHost(host string) bool {
	if ip := net.ParseIP(host); ip != nil {
		return ip.IsLoopback()
	}
	return host != "" && !strings.Contains(host, ".")
}

// enforcesTLS reports an sslmode that refuses a plaintext connection. "allow" and
// "prefer" are not among them: against a server with TLS off they connect in the
// clear without a word, so they would satisfy a guard and protect nothing.
func enforcesTLS(sslMode string) bool {
	switch sslMode {
	case "require", "verify-ca", "verify-full":
		return true
	default:
		return false
	}
}

// DSN returns the database connection string
func (c *DatabaseConfig) DSN() string {
	return fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		c.Host, c.Port, c.User, c.Password, c.DBName, c.SSLMode,
	)
}

// RedisAddr returns the Redis address
func (c *RedisConfig) Addr() string {
	return fmt.Sprintf("%s:%s", c.Host, c.Port)
}

// loadPlansConfig reads plan limits from a YAML file.
// Returns nil if the file is missing (hardcoded defaults will be used).
func loadPlansConfig(path string) map[string]PlanLimitsYAML {
	data, err := os.ReadFile(path)
	if err != nil {
		slog.Warn("plans config not found, using hardcoded defaults", "path", path, "error", err)
		return nil
	}

	var plans map[string]PlanLimitsYAML
	if err := yaml.Unmarshal(data, &plans); err != nil {
		slog.Warn("failed to parse plans config, using hardcoded defaults", "path", path, "error", err)
		return nil
	}

	slog.Info("loaded plan limits from config", "path", path, "count", len(plans))
	return plans
}

// Helper functions

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

// defaultPublicBaseURL is the app's canonical public origin, used to build
// shareable/OG links that social crawlers fetch from the internet. It is only a
// fallback: PUBLIC_BASE_URL (or a concrete ALLOWED_ORIGINS entry) wins.
const defaultPublicBaseURL = "https://cursopus.com"

// resolvePublicBaseURL picks the public origin for share/OG links. FRONTEND_URL
// is the *internal* Docker host (http://frontend) and must never be used here.
// Order: explicit PUBLIC_BASE_URL → first concrete CORS origin → canonical default
// (ALLOWED_ORIGINS="*", the development default, names no origin to derive from).
func resolvePublicBaseURL() string {
	if v := strings.TrimRight(getEnv("PUBLIC_BASE_URL", ""), "/"); v != "" {
		return v
	}
	if o := firstOrigin(getEnv("ALLOWED_ORIGINS", "*")); o != "" {
		return o
	}
	return defaultPublicBaseURL
}

// validatePublicBaseURL checks the resolved public origin is something a
// browser can actually open: an absolute URL, http or https, with a host.
func validatePublicBaseURL(raw string) error {
	parsed, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("parse %q: %w", raw, err)
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return fmt.Errorf("scheme %q is not http or https", parsed.Scheme)
	}
	if parsed.Host == "" {
		return fmt.Errorf("%q names no host", raw)
	}
	return nil
}

// firstOrigin returns the first concrete origin from a comma-separated CORS list
// (skipping blanks and the "*" wildcard), trailing slash trimmed, or "" if none.
func firstOrigin(origins string) string {
	for _, o := range strings.Split(origins, ",") {
		if o = strings.TrimSpace(o); o != "" && o != "*" {
			return strings.TrimRight(o, "/")
		}
	}
	return ""
}

func getEnvAsInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intVal, err := strconv.Atoi(value); err == nil {
			return intVal
		}
	}
	return defaultValue
}

func getEnvAsBool(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		if b, err := strconv.ParseBool(value); err == nil {
			return b
		}
	}
	return defaultValue
}

func getEnvAsDuration(key string, defaultValue time.Duration) time.Duration {
	if value := os.Getenv(key); value != "" {
		if duration, err := time.ParseDuration(value); err == nil {
			return duration
		}
	}
	return defaultValue
}

// splitList turns a comma-separated value into its non-empty, trimmed items.
func splitList(raw string) []string {
	var items []string
	for _, item := range strings.Split(raw, ",") {
		if trimmed := strings.TrimSpace(item); trimmed != "" {
			items = append(items, trimmed)
		}
	}
	return items
}

func loadAIBudgetConfig(path string) int64 {
	data, err := os.ReadFile(path)
	if err != nil {
		return 0
	}
	var policy struct {
		Budget struct {
			Global yaml.Node `yaml:"global_monthly_nanodollars"`
		} `yaml:"ai_budget"`
	}
	if err := yaml.Unmarshal(data, &policy); err != nil || policy.Budget.Global.ShortTag() != "!!int" {
		return 0
	}
	var limit int64
	if err := policy.Budget.Global.Decode(&limit); err != nil || limit < 0 || limit > 1_000_000_000_000_000 {
		return 0
	}
	return limit
}

const defaultSentryTracesSampleRate = 0.2

func sentryTracesSampleRate() (float64, error) {
	value := os.Getenv("SENTRY_TRACES_SAMPLE_RATE")
	if value == "" {
		return defaultSentryTracesSampleRate, nil
	}
	rate, err := strconv.ParseFloat(value, 64)
	if err != nil || rate < 0 || rate > 1 {
		return 0, fmt.Errorf("SENTRY_TRACES_SAMPLE_RATE must be a number from 0 to 1, got %q", value)
	}
	return rate, nil
}
