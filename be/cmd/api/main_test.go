package main

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestAuthRateLimitsUseStandardErrors(t *testing.T) {
	assert.True(t, authRateLimitConfig.StandardErrorResponse, "auth")
	assert.True(t, emailSendRateLimitConfig.StandardErrorResponse, "email_send")
	assert.True(t, codeVerifyRateLimitConfig.StandardErrorResponse, "code_verify")
}
