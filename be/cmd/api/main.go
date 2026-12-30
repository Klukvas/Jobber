// Cursopus API server entrypoint
package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	_ "github.com/andreypavlenko/jobber/docs" // swagger docs

	"github.com/andreypavlenko/jobber/internal/config"
	"github.com/andreypavlenko/jobber/internal/platform/ai"
	"github.com/andreypavlenko/jobber/internal/platform/auth"
	"github.com/andreypavlenko/jobber/internal/platform/docx"
	"github.com/andreypavlenko/jobber/internal/platform/email"
	httpPlatform "github.com/andreypavlenko/jobber/internal/platform/http"
	"github.com/andreypavlenko/jobber/internal/platform/logger"
	"github.com/andreypavlenko/jobber/internal/platform/pdf"
	"github.com/andreypavlenko/jobber/internal/platform/postgres"
	"github.com/andreypavlenko/jobber/internal/platform/redis"
	sentryPlatform "github.com/andreypavlenko/jobber/internal/platform/sentry"
	"github.com/andreypavlenko/jobber/internal/platform/storage"
	"github.com/andreypavlenko/jobber/internal/platform/telegram"
	"github.com/andreypavlenko/jobber/modules/admin"
	"github.com/andreypavlenko/jobber/modules/contacts"
	funnelHandler "github.com/andreypavlenko/jobber/modules/funnel/handler"
	funnelRepository "github.com/andreypavlenko/jobber/modules/funnel/repository"
	funnelService "github.com/andreypavlenko/jobber/modules/funnel/service"
	"github.com/andreypavlenko/jobber/modules/interviewprep"
	mcpModule "github.com/andreypavlenko/jobber/modules/mcp"
	oauthModule "github.com/andreypavlenko/jobber/modules/oauth"

	authHandler "github.com/andreypavlenko/jobber/modules/auth/handler"
	authRepo "github.com/andreypavlenko/jobber/modules/auth/repository"
	authService "github.com/andreypavlenko/jobber/modules/auth/service"
	userHandler "github.com/andreypavlenko/jobber/modules/users/handler"
	userRepo "github.com/andreypavlenko/jobber/modules/users/repository"
	userService "github.com/andreypavlenko/jobber/modules/users/service"

	companyHandler "github.com/andreypavlenko/jobber/modules/companies/handler"
	companyRepo "github.com/andreypavlenko/jobber/modules/companies/repository"
	companyService "github.com/andreypavlenko/jobber/modules/companies/service"

	jobHandler "github.com/andreypavlenko/jobber/modules/jobs/handler"
	jobRepo "github.com/andreypavlenko/jobber/modules/jobs/repository"
	jobService "github.com/andreypavlenko/jobber/modules/jobs/service"

	resumeHandler "github.com/andreypavlenko/jobber/modules/resumes/handler"
	resumeRepo "github.com/andreypavlenko/jobber/modules/resumes/repository"
	resumeService "github.com/andreypavlenko/jobber/modules/resumes/service"

	commentHandler "github.com/andreypavlenko/jobber/modules/comments/handler"
	commentRepo "github.com/andreypavlenko/jobber/modules/comments/repository"
	commentService "github.com/andreypavlenko/jobber/modules/comments/service"

	reminderHandler "github.com/andreypavlenko/jobber/modules/reminders/handler"
	reminderRepo "github.com/andreypavlenko/jobber/modules/reminders/repository"
	reminderService "github.com/andreypavlenko/jobber/modules/reminders/service"

	tagHandler "github.com/andreypavlenko/jobber/modules/tags/handler"
	tagRepo "github.com/andreypavlenko/jobber/modules/tags/repository"
	tagService "github.com/andreypavlenko/jobber/modules/tags/service"

	analyticsHandler "github.com/andreypavlenko/jobber/modules/analytics/handler"
	analyticsRepo "github.com/andreypavlenko/jobber/modules/analytics/repository"
	analyticsService "github.com/andreypavlenko/jobber/modules/analytics/service"

	sharingHandler "github.com/andreypavlenko/jobber/modules/sharing/handler"
	sharingRepo "github.com/andreypavlenko/jobber/modules/sharing/repository"
	sharingService "github.com/andreypavlenko/jobber/modules/sharing/service"

	calendarHandler "github.com/andreypavlenko/jobber/modules/calendar/handler"
	calendarRepo "github.com/andreypavlenko/jobber/modules/calendar/repository"
	calendarService "github.com/andreypavlenko/jobber/modules/calendar/service"

	importHandler "github.com/andreypavlenko/jobber/modules/jobimport/handler"
	importService "github.com/andreypavlenko/jobber/modules/jobimport/service"

	matchScoreHandler "github.com/andreypavlenko/jobber/modules/matchscore/handler"
	matchScoreRepo "github.com/andreypavlenko/jobber/modules/matchscore/repository"
	matchScoreService "github.com/andreypavlenko/jobber/modules/matchscore/service"

	clHandler "github.com/andreypavlenko/jobber/modules/contentlibrary/handler"
	clRepo "github.com/andreypavlenko/jobber/modules/contentlibrary/repository"
	clService "github.com/andreypavlenko/jobber/modules/contentlibrary/service"

	patHandler "github.com/andreypavlenko/jobber/modules/apitokens/handler"
	patRepo "github.com/andreypavlenko/jobber/modules/apitokens/repository"
	patService "github.com/andreypavlenko/jobber/modules/apitokens/service"
	cvHandler "github.com/andreypavlenko/jobber/modules/coverletters/handler"
	cvRepo "github.com/andreypavlenko/jobber/modules/coverletters/repository"
	cvService "github.com/andreypavlenko/jobber/modules/coverletters/service"

	rbHandler "github.com/andreypavlenko/jobber/modules/resumebuilder/handler"
	rbRepo "github.com/andreypavlenko/jobber/modules/resumebuilder/repository"
	rbService "github.com/andreypavlenko/jobber/modules/resumebuilder/service"

	"github.com/andreypavlenko/jobber/modules/subscriptions/creem"
	subHandler "github.com/andreypavlenko/jobber/modules/subscriptions/handler"
	subModel "github.com/andreypavlenko/jobber/modules/subscriptions/model"
	subRepo "github.com/andreypavlenko/jobber/modules/subscriptions/repository"
	subService "github.com/andreypavlenko/jobber/modules/subscriptions/service"

	supportHandler "github.com/andreypavlenko/jobber/modules/support/handler"
	supportService "github.com/andreypavlenko/jobber/modules/support/service"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"go.uber.org/zap"
	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"
	"google.golang.org/api/calendar/v3"
)

// @title Cursopus API
// @version 1.0
// @description Job Application Tracking Platform API - A modular monolith backend for managing job applications, companies, resumes, and application stages.
// @termsOfService http://swagger.io/terms/

// @contact.name API Support
// @contact.email support@jobber.example.com

// @license.name MIT
// @license.url https://opensource.org/licenses/MIT

// @host localhost:8080
// @BasePath /api/v1

// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
// @description Type "Bearer" followed by a space and JWT token.

// @x-extension-openapi {"example": "value on a json format"}

func main() {
	// Load .env file if exists
	_ = godotenv.Load()

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Failed to load configuration: %v", err)
	}

	// Apply plan limits from YAML config (if loaded)
	if cfg.Plans != nil {
		plans := make(map[string]subModel.PlanLimitsConfig, len(cfg.Plans))
		for k, v := range cfg.Plans {
			plans[k] = subModel.PlanLimitsConfig{
				MaxJobs:           v.MaxJobs,
				MaxResumes:        v.MaxResumes,
				MaxAIRequests:     v.MaxAIRequests,
				MaxJobParses:      v.MaxJobParses,
				MaxResumeBuilders: v.MaxResumeBuilders,
				MaxCoverLetters:   v.MaxCoverLetters,
			}
		}
		subModel.ApplyPlansConfig(plans)
		log.Printf("Plan limits loaded from YAML config")
	}

	// Initialize logger
	logger, err := logger.New(cfg.Log.Level, cfg.Log.Format)
	if err != nil {
		log.Fatalf("Failed to initialize logger: %v", err)
	}
	defer logger.Sync()

	// Initialize Sentry (respects feature flag)
	var sentryEnabled bool
	if cfg.Features.SentryEnabled {
		sentryEnabled = sentryPlatform.Init(cfg.Sentry.DSN, cfg.Server.Env, cfg.Sentry.Release, cfg.Sentry.TracesSampleRate, logger.Logger)
		if sentryEnabled {
			defer sentryPlatform.Flush()
		}
	} else {
		logger.Info("Sentry disabled via FEATURE_SENTRY_ENABLED=false")
	}

	logger.Info("Starting Cursopus API server",
		zap.String("env", cfg.Server.Env),
		zap.String("port", cfg.Server.Port),
	)

	ctx := context.Background()

	// Initialize PostgreSQL
	pgClient, err := postgres.New(ctx, cfg.Database)
	if err != nil {
		logger.Fatal("Failed to connect to PostgreSQL", zap.Error(err))
	}
	defer pgClient.Close()
	logger.Info("Connected to PostgreSQL")

	// Run database migrations (MANDATORY: must run before HTTP server starts)
	migrationsPath := "./migrations"
	if err := postgres.RunMigrations(ctx, cfg.Database, logger, migrationsPath); err != nil {
		logger.Fatal("Failed to run database migrations",
			zap.Error(err),
			zap.String("migrations_path", migrationsPath),
		)
	}

	// Initialize Redis
	redisClient, err := redis.New(ctx, cfg.Redis)
	if err != nil {
		logger.Fatal("Failed to connect to Redis", zap.Error(err))
	}
	defer redisClient.Close()
	logger.Info("Connected to Redis")

	// Initialize S3 client (optional - gracefully handle missing config)
	var s3Client *storage.S3Client
	if cfg.S3.Endpoint != "" && cfg.S3.Bucket != "" {
		s3Client, err = storage.NewS3Client(cfg.S3)
		if err != nil {
			logger.Warn("Failed to initialize S3 client, file upload will be disabled", zap.Error(err))
		} else {
			logger.Info("S3 client initialized", zap.String("bucket", cfg.S3.Bucket))
		}
	} else {
		logger.Info("S3 configuration not provided, file upload will be disabled")
	}

	// Set Gin mode
	if cfg.Server.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	// Initialize Gin router
	router := gin.New()
	if len(cfg.Server.TrustedProxies) > 0 {
		// Without this gin trusts every proxy and takes the leftmost
		// X-Forwarded-For, so per-IP rate limits can be dodged by rotating it.
		if err := router.SetTrustedProxies(cfg.Server.TrustedProxies); err != nil {
			logger.Fatal("Invalid TRUSTED_PROXIES", zap.Error(err))
		}
	}
	registerGlobalMiddleware(router, logger, sentryEnabled, cfg.Server.AllowedOrigins)

	// Swagger documentation (available in development)
	if cfg.Server.Env != "production" {
		router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
		logger.Info("Swagger UI available at /swagger/index.html")
	}

	// Health check endpoint
	router.GET("/health", healthCheckHandler(ctx, pgClient, redisClient))

	// Ping endpoint
	router.GET("/ping", pingHandler)

	// Initialize JWT manager
	jwtManager := auth.NewJWTManager(
		cfg.JWT.AccessSecret,
		cfg.JWT.RefreshSecret,
		cfg.JWT.AccessExpiry,
		cfg.JWT.RefreshExpiry,
	)

	// Auth middleware
	authMiddleware := auth.AuthMiddleware(jwtManager)

	// Initialize email sender (respects feature flag)
	var emailSender email.Sender
	if !cfg.Features.EmailEnabled {
		emailSender = &email.NoopSender{Logger: logger.Logger}
		logger.Info("Email disabled via FEATURE_EMAIL_ENABLED=false, using no-op sender")
	} else if cfg.Resend.APIKey != "" {
		resendSender := email.NewResendSender(cfg.Resend.APIKey, cfg.Resend.FromAddress, cfg.Server.PublicBaseURL)
		emailSender = email.NewAsyncSender(resendSender, logger.Logger, 0)
		logger.Info("Resend email sender initialized (async)")
	} else {
		emailSender = &email.NoopSender{Logger: logger.Logger}
		logger.Info("Resend not configured, using no-op email sender")
	}

	// Initialize Telegram client (optional — only if bot token and chat ID are set)
	tgClient := telegram.NewClient(cfg.Telegram.BotToken, cfg.Telegram.ChatID)
	if tgClient != nil {
		logger.Info("Telegram support bot enabled")
	} else {
		logger.Info("Telegram not configured, support ticket forwarding disabled")
	}

	// Initialize repositories
	userRepository := userRepo.NewUserRepository(pgClient.Pool)
	tokenRepository := authRepo.NewRefreshTokenRepository(pgClient.Pool)
	companyRepository := companyRepo.NewCompanyRepository(pgClient.Pool)
	jobRepository := jobRepo.NewJobRepository(pgClient.Pool)
	resumeRepository := resumeRepo.NewResumeRepository(pgClient.Pool)
	stageTemplateRepository := jobRepo.NewStageTemplateRepository(pgClient.Pool)
	jobStageRepository := jobRepo.NewJobStageRepository(pgClient.Pool)
	commentRepository := commentRepo.NewCommentRepository(pgClient.Pool)
	reminderRepository := reminderRepo.NewReminderRepository(pgClient.Pool)
	tagRepository := tagRepo.NewTagRepository(pgClient.Pool)
	analyticsRepository := analyticsRepo.NewAnalyticsRepository(pgClient.Pool)
	sharingRepository := sharingRepo.NewSharingRepository(pgClient.Pool)
	subscriptionRepository := subRepo.NewSubscriptionRepository(pgClient.Pool).WithBudgetWarning(subService.BudgetWarningLogger(logger.Logger, sentryEnabled))
	budgetConfigured := true
	if err := subscriptionRepository.ConfigureAIBudget(ctx, cfg.AIProviderMonthlyBudgetNanodollars); err != nil {
		budgetConfigured = false
		logger.Warn("AI budget unavailable; provider calls fail closed", zap.Error(err))
	}

	// Initialize subscription service (used as limit checker by other services)
	creemClient := creem.NewClient(creem.Config{
		APIKey:  cfg.Creem.APIKey,
		BaseURL: creem.BaseURLFor(cfg.Creem.Environment == subService.EnvironmentLive),
	})
	subscriptionSvc := subService.NewSubscriptionService(
		subscriptionRepository,
		creemClient,
		subService.BillingConfig{
			WebhookSecret:       cfg.Creem.WebhookSecret,
			Environment:         cfg.Creem.Environment,
			SuccessURL:          subService.CheckoutSuccessURL(cfg.Server.PublicBaseURL),
			ProProductID:        cfg.Creem.ProProductID,
			EnterpriseProductID: cfg.Creem.EnterpriseProductID,
		},
	)

	if cfg.IgnoresLiveBilling() {
		logger.Warn("Billing is on in production but CREEM_ENVIRONMENT=test: every live Creem event will be " +
			"dropped as an environment mismatch. Set CREEM_ENVIRONMENT=live (with live keys) before taking real payments")
	}

	// Initialize match score cache repository
	matchScoreCacheRepo := matchScoreRepo.NewMatchScoreCacheRepository(pgClient.Pool)

	// Initialize autofill profile repository (extracted profiles of uploaded resumes)
	autofillProfileRepository := resumeRepo.NewAutofillProfileRepository(pgClient.Pool)

	// Initialize verification and password reset repositories
	verificationRepository := authRepo.NewEmailVerificationRepository(pgClient.Pool)
	passwordResetRepository := authRepo.NewPasswordResetRepository(pgClient.Pool)

	// Initialize services
	// Job service is built before auth: registration seeds default stage
	// templates through it.
	// Initialize resume builder repository early — needed by the job service
	resumeBuilderRepository := rbRepo.NewResumeBuilderRepository(pgClient.Pool)

	jobSvc := jobService.NewJobService(
		pgClient.Pool,
		jobRepository,
		jobStageRepository,
		stageTemplateRepository,
		companyRepository,
		resumeRepository,
		resumeBuilderRepository,
		commentRepository,
		logger,
		subscriptionSvc,
		matchScoreCacheRepo,
	)

	recorder := funnelService.New(funnelRepository.New(pgClient.Pool), logger.Logger)
	authSvc := authService.NewAuthService(authService.AuthServiceConfig{
		UserRepo:            userRepository,
		TokenRepo:           tokenRepository,
		VerificationRepo:    verificationRepository,
		PasswordResetRepo:   passwordResetRepository,
		EmailSender:         emailSender,
		JWTManager:          jwtManager,
		AccessExpiry:        cfg.JWT.AccessExpiry,
		RefreshExpiry:       cfg.JWT.RefreshExpiry,
		SubscriptionCreator: subscriptionSvc,
		StageSeeder:         jobSvc,
		EventRecorder:       recorder,
		Logger:              logger.Logger,
	})
	companySvc := companyService.NewCompanyService(companyRepository)
	// A resume-file change must invalidate every cache derived from the file:
	// match-score results and the autofill profile.
	resumeCacheInvalidator := resumeService.NewCompositeInvalidator(matchScoreCacheRepo, autofillProfileRepository)
	resumeSvc := resumeService.NewResumeService(resumeRepository, s3Client, subscriptionSvc, resumeCacheInvalidator)

	commentSvc := commentService.NewCommentService(commentRepository)
	reminderSvc := reminderService.NewReminderService(reminderRepository)
	tagSvc := tagService.NewTagService(tagRepository)
	analyticsSvc := analyticsService.NewAnalyticsService(analyticsRepository)
	sharingSvc := sharingService.NewSharingService(sharingRepository, analyticsRepository)

	// Initialize handlers
	cookieCfg := auth.NewCookieConfig(cfg.Server.Env)
	authHdl := authHandler.NewAuthHandler(authSvc, cookieCfg, cfg.JWT.AccessExpiry, cfg.JWT.RefreshExpiry)
	companyHdl := companyHandler.NewCompanyHandler(companySvc)
	jobHdl := jobHandler.NewJobHandler(jobSvc)
	resumeHdl := resumeHandler.NewResumeHandler(resumeSvc, logger.Logger)
	commentHdl := commentHandler.NewCommentHandler(commentSvc)
	reminderHdl := reminderHandler.NewReminderHandler(reminderSvc)
	tagHdl := tagHandler.NewTagHandler(tagSvc)
	analyticsHdl := analyticsHandler.NewAnalyticsHandler(analyticsSvc)
	// Share links must use the PUBLIC origin (crawlers fetch og:image from the
	// internet), not the internal FrontendURL Docker host — see resolvePublicBaseURL.
	sharingHdl := sharingHandler.NewSharingHandler(sharingSvc, cfg.Server.PublicBaseURL)
	subscriptionHdl := subHandler.NewSubscriptionHandler(subscriptionSvc, logger.Logger)
	webhookHdl := subHandler.NewWebhookHandler(subscriptionSvc, logger.Logger)

	// The caller's own account. Read-only and always behind auth: the settings
	// screen needs the stored row rather than the copy the browser cached at
	// sign-in, which can be months out of date.
	userHdl := userHandler.NewUserHandler(userService.NewUserService(userRepository))

	// The support module is always wired: the route has to exist even without a
	// Telegram channel, or a submission answers 404 and the customer sees a raw
	// URL instead of an explanation. Without a channel the handler reports
	// SUPPORT_UNAVAILABLE and the UI hides the form.
	supportSvc := supportService.NewSupportService(tgClient, userRepository)
	supportHdl := supportHandler.NewSupportHandler(supportSvc, logger.Logger)
	if tgClient == nil {
		logger.Info("Support module registered without a delivery channel, submissions will report SUPPORT_UNAVAILABLE")
	} else {
		logger.Info("Support module enabled")
	}

	// Initialize calendar module (optional — only if all Google Calendar config is provided)
	var calendarHdl *calendarHandler.CalendarHandler
	if cfg.GoogleCalendar.ClientID != "" &&
		cfg.GoogleCalendar.ClientSecret != "" &&
		cfg.GoogleCalendar.TokenEncryptionKey != "" &&
		cfg.GoogleCalendar.RedirectURL != "" &&
		cfg.GoogleCalendar.FrontendURL != "" {
		oauthConfig := &oauth2.Config{
			ClientID:     cfg.GoogleCalendar.ClientID,
			ClientSecret: cfg.GoogleCalendar.ClientSecret,
			RedirectURL:  cfg.GoogleCalendar.RedirectURL,
			Scopes:       []string{calendar.CalendarEventsScope},
			Endpoint:     google.Endpoint,
		}

		encryptor, err := calendarService.NewEncryptor(cfg.GoogleCalendar.TokenEncryptionKey)
		if err != nil {
			logger.Fatal("Failed to initialize calendar encryption", zap.Error(err))
		}

		calTokenRepo := calendarRepo.NewTokenRepository(pgClient.Pool)
		calStageRepo := calendarRepo.NewStageRepository(pgClient.Pool)
		gcalClient := calendarService.NewGoogleClient(oauthConfig)
		calSvc := calendarService.NewCalendarService(
			calTokenRepo,
			calStageRepo,
			gcalClient,
			encryptor,
			oauthConfig,
			redisClient.Client,
			cfg.GoogleCalendar.FrontendURL,
		)
		calendarHdl = calendarHandler.NewCalendarHandler(calSvc)
		logger.Info("Google Calendar integration enabled")
	} else {
		logger.Info("Google Calendar not configured, integration disabled")
	}

	// Initialize resume builder module
	resumeBuilderSvc := rbService.NewResumeBuilderService(resumeBuilderRepository, subscriptionSvc)
	resumeBuilderHdl := rbHandler.NewResumeBuilderHandler(resumeBuilderSvc)

	// Initialize content library module
	contentLibraryRepository := clRepo.NewContentLibraryRepository(pgClient.Pool)
	contentLibrarySvc := clService.NewContentLibraryService(contentLibraryRepository)
	contentLibraryHdl := clHandler.NewContentLibraryHandler(contentLibrarySvc)

	// Initialize API token management (JWT routes only).
	apiTokenRepository := patRepo.NewAPITokenRepository(pgClient.Pool)
	apiTokenSvc := patService.NewAPITokenService(apiTokenRepository, subscriptionSvc, redisClient.Client, logger.Logger,
		patService.WithActivityRepository(apiTokenRepository))
	apiTokenHdl := patHandler.NewAPITokenHandler(apiTokenSvc)

	oauthSvc := oauthModule.NewService(oauthModule.NewRepository(pgClient.Pool), subscriptionSvc, cfg.Server.PublicBaseURL, nil)
	oauthModule.NewHandler(oauthSvc).RegisterRoutes(router, authMiddleware, redisClient.Client, logger.Logger, cfg.Server.AllowedOrigins)

	// Initialize cover letter module
	coverLetterRepository := cvRepo.NewCoverLetterRepository(pgClient.Pool)
	coverLetterSvc := cvService.NewCoverLetterService(coverLetterRepository, subscriptionSvc)
	coverLetterHdl := cvHandler.NewCoverLetterHandler(coverLetterSvc)

	// Initialize PDF service for resume export (optional — requires headless Chrome)
	var exportHdl *rbHandler.ExportHandler
	var coverLetterExportHdl *cvHandler.ExportHandler
	pdfSvc, pdfErr := pdf.NewPDFService(logger.Logger, cfg.Server.FrontendURL)
	if pdfErr != nil {
		logger.Warn("PDF service not available, export disabled", zap.Error(pdfErr))
	} else {
		defer pdfSvc.Close()
		exportHdl = rbHandler.NewExportHandler(resumeBuilderSvc, pdfSvc, logger.Logger)
		coverLetterExportHdl = cvHandler.NewExportHandler(coverLetterSvc, pdfSvc)
		if pdfSvc.HasFrontendPDF() {
			logger.Info("PDF service initialized with React frontend rendering",
				zap.String("frontend_url", cfg.Server.FrontendURL),
			)
		} else {
			logger.Info("PDF service initialized with Go templates only (set FRONTEND_URL to enable React rendering)")
		}
	}

	// Initialize DOCX service for resume and cover letter export
	docxSvc := docx.NewDOCXService()
	if exportHdl != nil {
		exportHdl.SetDOCXService(docxSvc)
	}
	if coverLetterExportHdl != nil {
		coverLetterExportHdl.SetDOCXService(docxSvc)
	}

	// Cache viewing remains available without a provider, storage client or allowance.
	matchScoreCacheSvc := matchScoreService.NewMatchScoreService(nil, nil, jobRepository, resumeRepository, nil, matchScoreCacheRepo)
	matchScoreCacheHdl := matchScoreHandler.NewMatchScoreHandler(matchScoreCacheSvc)
	matchScoreCacheHdl.RegisterCacheRoutes(router.Group("/api/v1"), authMiddleware)

	// Initialize AI client for job import, match scoring, and resume AI (optional — only if ANTHROPIC_API_KEY is set)
	mcpAI := mcpModule.AIDependencies{Credits: subscriptionSvc, Builders: resumeBuilderSvc, Letters: coverLetterSvc, MatchCache: matchScoreCacheSvc}
	if pdfSvc != nil {
		mcpAI.PDF = pdfSvc
	}
	if s3Client != nil {
		mcpAI.Storage = mcpModule.S3PDFStorage{Client: s3Client}
	}
	var importHdl *importHandler.ImportHandler
	var matchScoreHdl *matchScoreHandler.MatchScoreHandler
	var resumeAIHdl *rbHandler.AIHandler
	var tailoringAI rbService.TailoringAIClient
	var tailoringImport *rbService.ImportService
	var interviewAI interviewprep.Client
	var resumeImportHdl *rbHandler.ImportHandler
	var coverLetterAIHdl *cvHandler.AIHandler
	var autofillProfileHdl *resumeHandler.AutofillProfileHandler
	if cfg.Anthropic.APIKey != "" {
		aiClient := ai.NewAnthropicClient(cfg.Anthropic.APIKey)
		if budgetConfigured {
			aiClient.SetCreditStore(subscriptionRepository)
		}
		tailoringAI = aiClient
		interviewAI = aiClient
		importSvc := importService.NewImportService(aiClient, subscriptionSvc)
		importHdl = importHandler.NewImportHandler(importSvc)
		mcpAI.Parser = importSvc

		matchScoreSvc := matchScoreService.NewMatchScoreService(aiClient, s3Client, jobRepository, resumeRepository, subscriptionSvc, matchScoreCacheRepo)
		matchScoreHdl = matchScoreHandler.NewMatchScoreHandler(matchScoreSvc)
		mcpAI.Matcher = matchScoreSvc

		autofillProfileSvc := resumeService.NewAutofillProfileService(resumeRepository, autofillProfileRepository, s3Client, aiClient, subscriptionSvc)
		autofillProfileHdl = resumeHandler.NewAutofillProfileHandler(autofillProfileSvc, logger.Logger)

		resumeAISvc := rbService.NewAIService(resumeBuilderRepository, aiClient, subscriptionSvc)
		resumeAIHdl = rbHandler.NewAIHandler(resumeAISvc)

		resumeImportSvc := rbService.NewImportService(resumeBuilderRepository, aiClient, subscriptionSvc)
		tailoringImport = resumeImportSvc
		resumeImportHdl = rbHandler.NewImportHandler(resumeImportSvc)

		coverLetterAISvc := cvService.NewAIService(coverLetterRepository, resumeBuilderRepository, aiClient, subscriptionSvc)
		coverLetterAIHdl = cvHandler.NewAIHandler(coverLetterAISvc, logger.Logger)
		mcpAI.LetterAI = coverLetterAISvc

		logger.Info("AI job import, match scoring, resume AI, and cover letter AI enabled")
	} else {
		logger.Info("ANTHROPIC_API_KEY not configured, AI features disabled")
	}

	router.Use(subHandler.AIRequestScope(subscriptionSvc))
	interviewSvc := interviewprep.NewService(interviewprep.NewStore(pgClient.Pool), interviewAI, subscriptionSvc)
	interviewHdl := interviewprep.NewHandler(interviewSvc)
	stopInterviewWorkers := interviewSvc.Start(ctx)
	defer stopInterviewWorkers()
	tailoringStore := rbRepo.NewPostgresTailoringProposalStore(resumeBuilderRepository)
	subscriptionSvc.SetFunnelRecorder(recorder)
	tailoringSvc := rbService.NewTailoringService(resumeBuilderRepository, resumeBuilderRepository, tailoringAI, tailoringStore, subscriptionSvc)
	tailoringSvc.SetFunnelRecorder(recorder)
	pdfTailoringSvc := rbService.NewPDFTailoringService(tailoringSvc, tailoringImport, resumeRepository, rbService.DownloadUploadedResume(s3Client))
	tailoringHdl := rbHandler.NewTailoringHandler(pdfTailoringSvc)
	pdfTailoringHdl := rbHandler.NewPDFTailoringHandler(pdfTailoringSvc)
	mcpAI.Tailoring = pdfTailoringSvc
	// MCP is a separate PAT/OAuth surface, outside the JWT /api/v1 group.
	resumeSnapshots := rbService.NewSnapshotService(rbRepo.NewSnapshotRepository(pgClient.Pool))
	mcpAuditWriter := mcpModule.NewAuditWriter(mcpModule.NewAuditRepository(pgClient.Pool), logger.Logger)
	mcpAuditWriter.Start(ctx)
	mcpServer := mcpModule.NewServer(jobSvc, companySvc, subscriptionSvc, logger.Logger,
		mcpModule.WithResumeTools(mcpModule.ResumeTools{Builder: resumeBuilderSvc, Uploaded: resumeSvc, Snapshots: resumeSnapshots}),
		mcpModule.WithAITools(mcpAI),
		mcpModule.WithAuditWriter(mcpAuditWriter), mcpModule.WithAuditTracing(sentryEnabled))
	mcpModule.RegisterRoutes(router, mcpServer, mcpModule.NewTokenAuthenticator(apiTokenSvc, oauthSvc), subscriptionSvc, redisClient.Client, logger.Logger, cfg.Server.AllowedOrigins, cfg.Server.PublicBaseURL)

	// Per-IP limits for auth endpoints, with stricter limits for sending and verifying codes.
	authRateLimiter := httpPlatform.RateLimitMiddleware(redisClient.Client, authRateLimitConfig, logger.Logger)
	emailRateLimiter := httpPlatform.RateLimitMiddleware(redisClient.Client, emailSendRateLimitConfig, logger.Logger)
	codeRateLimiter := httpPlatform.RateLimitMiddleware(redisClient.Client, codeVerifyRateLimitConfig, logger.Logger)

	// Per-user rate limiting for authenticated AI/export endpoints
	importRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 20,
		Window:      1 * time.Minute,
		KeyPrefix:   "ai_import",
	}, logger.Logger)

	matchScoreRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 10,
		Window:      1 * time.Minute,
		KeyPrefix:   "match_score",
	}, logger.Logger)

	autofillProfileRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 10,
		Window:      1 * time.Minute,
		KeyPrefix:   "resume_autofill",
	}, logger.Logger)

	exportRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 5,
		Window:      1 * time.Minute,
		KeyPrefix:   "pdf_export",
	}, logger.Logger)

	resumeAIRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 20,
		Window:      1 * time.Minute,
		KeyPrefix:   "resume_ai",
	}, logger.Logger)

	resumeImportRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 20,
		Window:      1 * time.Minute,
		KeyPrefix:   "resume_import",
	}, logger.Logger)

	coverLetterAIRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 20,
		Window:      1 * time.Minute,
		KeyPrefix:   "cover_letter_ai",
	}, logger.Logger)

	// Per-IP rate limiting for public share pages (unauthenticated; keeps
	// share-token scanning impractical)
	publicShareRateLimiter := httpPlatform.RateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 30,
		Window:      1 * time.Minute,
		KeyPrefix:   "public_share",
	}, logger.Logger)

	// Per-user rate limiting for support endpoint (3 requests per 5 minutes)
	supportRateLimiter := httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{
		MaxRequests: 3,
		Window:      5 * time.Minute,
		KeyPrefix:   "support",
	}, logger.Logger)

	webhookRateLimiter := newBillingWebhookRateLimiter(redisClient.Client, logger.Logger)

	// API v1 routes
	v1 := router.Group("/api/v1")
	{
		// Session check used by the frontend on page load. Deliberately NOT
		// under /auth: the frontend 401 interceptor skips token refresh for
		// /auth/* endpoints, and this endpoint must trigger that refresh.
		v1.POST("/events/paywall", authMiddleware, httpPlatform.UserRateLimitMiddleware(redisClient.Client, httpPlatform.RateLimitConfig{MaxRequests: 20, Window: time.Minute, KeyPrefix: "paywall"}, logger.Logger), funnelHandler.Paywall(recorder))
		v1.GET("/session", authMiddleware, sessionHandler)
		v1.GET("/features/ai", authMiddleware, httpPlatform.AIAvailabilityHandler(resumeAIHdl != nil))

		admin.NewHandler(admin.NewRepository(pgClient.Pool), userRepository, cfg.AdminEmails, cfg.Server.AllowedOrigins+","+cfg.Server.PublicBaseURL).RegisterRoutes(v1, authMiddleware)

		// Register module routes
		authHdl.RegisterRoutes(v1, authHandler.AuthRouteConfig{
			AllowedOrigins:   cfg.Server.AllowedOrigins,
			AuthMiddleware:   authMiddleware,
			RateLimiter:      authRateLimiter,
			EmailRateLimiter: emailRateLimiter,
			CodeRateLimiter:  codeRateLimiter,
		})
		userHdl.RegisterRoutes(v1, authMiddleware)
		companyHdl.RegisterRoutes(v1, authMiddleware)
		jobHdl.RegisterRoutes(v1, authMiddleware)
		resumeHdl.RegisterRoutes(v1, authMiddleware)
		commentHdl.RegisterRoutes(v1, authMiddleware)
		contacts.NewHandler(contacts.NewService(contacts.NewRepository(pgClient.Pool))).RegisterRoutes(v1, authMiddleware)
		reminderHdl.RegisterRoutes(v1, authMiddleware)
		tagHdl.RegisterRoutes(v1, authMiddleware)
		analyticsHdl.RegisterRoutes(v1, authMiddleware)
		sharingHdl.RegisterRoutes(v1, authMiddleware, publicShareRateLimiter)
		resumeBuilderHdl.RegisterRoutes(v1, authMiddleware)
		contentLibraryHdl.RegisterRoutes(v1, authMiddleware)
		coverLetterHdl.RegisterRoutes(v1, authMiddleware)
		apiTokenHdl.RegisterRoutes(v1, authMiddleware)
		subscriptionHdl.RegisterRoutes(v1, authMiddleware, cfg.Features.PaymentsEnabled)
		if !cfg.Features.PaymentsEnabled {
			logger.Info("Checkout disabled via FEATURE_PAYMENTS_ENABLED=false, purchase and plan-management routes not registered")
		}
		// Webhook ingestion is gated separately so closing the checkout does not
		// drop renewals, cancellations or deactivations for existing customers.
		if cfg.Features.BillingWebhookEnabled {
			webhookHdl.RegisterRoutes(v1, webhookRateLimiter) // Public, no auth — Creem signs the payload
		} else {
			logger.Warn("Billing webhook disabled via FEATURE_BILLING_WEBHOOK_ENABLED=false, subscription lifecycle events will not be recorded")
		}
		supportHdl.RegisterRoutes(v1, authMiddleware, supportRateLimiter)
		if calendarHdl != nil {
			calendarHdl.RegisterRoutes(v1, authMiddleware)
		}
		if importHdl != nil {
			importHdl.RegisterRoutes(v1, authMiddleware, importRateLimiter)
		}
		if matchScoreHdl != nil {
			matchScoreHdl.RegisterRoutes(v1, authMiddleware, matchScoreRateLimiter)
		}
		if autofillProfileHdl != nil {
			autofillProfileHdl.RegisterRoutes(v1, authMiddleware, autofillProfileRateLimiter)
		}
		if exportHdl != nil {
			exportHdl.RegisterRoutes(v1, authMiddleware, exportRateLimiter)
		}
		if coverLetterExportHdl != nil {
			coverLetterExportHdl.RegisterRoutes(v1, authMiddleware, exportRateLimiter)
		}
		interviewHdl.RegisterRoutes(v1, authMiddleware, resumeAIRateLimiter)
		tailoringHdl.RegisterRoutes(v1, authMiddleware, resumeAIRateLimiter)
		pdfTailoringHdl.RegisterRoutes(v1, authMiddleware, resumeAIRateLimiter)
		if resumeAIHdl != nil {
			resumeAIHdl.RegisterRoutes(v1, authMiddleware, resumeAIRateLimiter)
		}
		if resumeImportHdl != nil {
			resumeImportHdl.RegisterRoutes(v1, authMiddleware, resumeImportRateLimiter)
		}
		if coverLetterAIHdl != nil {
			coverLetterAIHdl.RegisterRoutes(v1, authMiddleware, coverLetterAIRateLimiter)
		}
	}
	if unclassified := httpPlatform.UnclassifiedPathParams(router.Routes()); len(unclassified) > 0 {
		logger.Fatal("Route path params must be UUID-named (:id, :…Id, :grant) or listed as non-UUID", zap.Strings("routes", unclassified))
	}

	// Start background job: clean up expired tokens every hour
	go func() {
		ticker := time.NewTicker(1 * time.Hour)
		defer ticker.Stop()
		for range ticker.C {
			bgCtx := context.Background()
			if err := tokenRepository.DeleteExpired(bgCtx); err != nil {
				logger.Error("Failed to clean up expired refresh tokens", zap.Error(err))
			}
			if err := verificationRepository.DeleteExpired(bgCtx); err != nil {
				logger.Error("Failed to clean up expired verification tokens", zap.Error(err))
			}
			if err := passwordResetRepository.DeleteExpired(bgCtx); err != nil {
				logger.Error("Failed to clean up expired password reset tokens", zap.Error(err))
			}
			// Billing event claims outlive every redelivery that could reference
			// them, so the table would otherwise grow for the life of the product.
			dropped, err := subscriptionRepository.DeleteExpiredWebhookEvents(bgCtx, subRepo.WebhookEventRetentionDays)
			if err != nil {
				logger.Error("Failed to clean up expired billing event claims", zap.Error(err))
			} else if dropped > 0 {
				logger.Debug("Expired billing event claims cleaned up", zap.Int64("dropped", dropped))
			}
			logger.Debug("Expired tokens cleaned up")
		}
	}()

	// Create HTTP server
	srv := &http.Server{
		Addr:    fmt.Sprintf(":%s", cfg.Server.Port),
		Handler: withAdminNoStore(router),
	}

	// Start server in a goroutine
	go func() {
		logger.Info("Server listening", zap.String("address", srv.Addr))
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Fatal("Failed to start server", zap.Error(err))
		}
	}()

	// Wait for interrupt signal to gracefully shutdown the server
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	logger.Info("Shutting down server...")
	stopInterviewWorkers()

	// Graceful shutdown with timeout
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logger.Error("Server forced to shutdown", zap.Error(err))
		if closeErr := srv.Close(); closeErr != nil {
			logger.Error("Failed to close HTTP server", zap.Error(closeErr))
		}
	}
	if err := mcpAuditWriter.Close(); err != nil {
		logger.Warn("MCP audit writer stopped before draining", zap.Uint64("dropped", mcpAuditWriter.Dropped()))
	}

	logger.Info("Server exited")
}

// Auth routes must use these configs because TestAuthRateLimitsUseStandardErrors checks their StandardErrorResponse flags.
var (
	authRateLimitConfig = httpPlatform.RateLimitConfig{
		MaxRequests:           10,
		Window:                time.Minute,
		KeyPrefix:             "auth",
		StandardErrorResponse: true,
	}
	emailSendRateLimitConfig = httpPlatform.RateLimitConfig{
		MaxRequests:           3,
		Window:                15 * time.Minute,
		KeyPrefix:             "email_send",
		StandardErrorResponse: true,
	}
	codeVerifyRateLimitConfig = httpPlatform.RateLimitConfig{
		MaxRequests:           5,
		Window:                5 * time.Minute,
		KeyPrefix:             "code_verify",
		StandardErrorResponse: true,
	}
)

// healthCheckHandler godoc
// @Summary Health Check
// @Description Check the health status of the application and its dependencies
// @Tags system
// @Produce json
// @Success 200 {object} httpPlatform.HealthResponse
// @Router /health [get]
func healthCheckHandler(ctx context.Context, pgClient *postgres.Client, redisClient *redis.Client) gin.HandlerFunc {
	return func(c *gin.Context) {
		services := make(map[string]string)

		// Check PostgreSQL
		if err := pgClient.Health(ctx); err != nil {
			services["postgres"] = "down"
		} else {
			services["postgres"] = "up"
		}

		// Check Redis
		if err := redisClient.Health(ctx); err != nil {
			services["redis"] = "down"
		} else {
			services["redis"] = "up"
		}

		httpPlatform.RespondWithHealth(c, services)
	}
}

// pingHandler godoc
// @Summary Ping
// @Description Simple ping endpoint to check if the API is responding
// @Tags system
// @Produce json
// @Success 200 {object} map[string]string
// @Router /ping [get]
func pingHandler(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"message": "pong"})
}

// sessionHandler godoc
// @Summary Session check
// @Description Verifies that the caller's access token (cookie or Bearer) is still valid. Used by the frontend on page load; a 401 triggers the client-side token refresh flow.
// @Tags system
// @Produce json
// @Security BearerAuth
// @Success 200 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Router /session [get]
func sessionHandler(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

// withAdminNoStore runs outside Gin so its automatic redirects also cannot be cached.
func withAdminNoStore(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/admin" || strings.HasPrefix(r.URL.Path, "/api/v1/admin/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r)
	})
}

// registerGlobalMiddleware keeps the production middleware order shared with routing tests.
func registerGlobalMiddleware(router *gin.Engine, log *logger.Logger, sentryEnabled bool, allowedOrigins string) {
	router.Use(sentryPlatform.RecoveryMiddleware(sentryEnabled))
	router.Use(oauthModule.Privacy())
	router.Use(httpPlatform.RequestIDMiddleware())
	router.Use(httpPlatform.LoggerMiddleware(log))
	router.Use(oauthModule.PublicCORS())
	router.Use(httpPlatform.CORSMiddleware(allowedOrigins))
	router.Use(httpPlatform.CanonicalUUIDParams())
}
