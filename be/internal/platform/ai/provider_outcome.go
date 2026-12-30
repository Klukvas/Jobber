package ai

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"sync"
	"syscall"

	"github.com/anthropics/anthropic-sdk-go"
	"github.com/anthropics/anthropic-sdk-go/option"
)

var errNoGeneration = errors.New("provider generation did not start")

// One SDK invocation owns one non-replayable transport.
type providerAttempt struct {
	bodyIncomplete bool
	status         int
}

// RoundTrip can return while the transport is still reading. Count each read
// from the SDK's in-memory body under the same lock that seals it against late reads.
type providerBody struct {
	io.ReadCloser
	mu        sync.Mutex
	bytesRead int64
	read      bool
	eof       bool
	sealed    bool
}

func (b *providerBody) Read(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.sealed {
		return 0, io.ErrClosedPipe
	}
	n, err := b.ReadCloser.Read(p)
	b.read = true
	b.bytesRead += int64(n)
	b.eof = b.eof || err == io.EOF
	return n, err
}

func (b *providerBody) seal(contentLength int64) (incomplete bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.sealed = true
	if contentLength < 0 {
		// Without a length, even the first read might contain the whole body.
		return !b.read
	}
	return !b.eof && b.bytesRead < contentLength
}

func rejectedStatus(status int) bool {
	return status == 529 || (status >= 400 && status < 500 && status != http.StatusRequestTimeout)
}

func noGeneration(err error, attempt *providerAttempt) bool {
	if err == nil {
		return false
	}
	if attempt != nil && attempt.status != 0 {
		return rejectedStatus(attempt.status)
	}
	var apiErr *anthropic.Error
	if errors.As(err, &apiErr) {
		return rejectedStatus(apiErr.StatusCode)
	}
	if attempt != nil && attempt.bodyIncomplete {
		return true
	}
	// Without proof of an incomplete body, only a connection failure rules out generation.
	var op *net.OpError
	var dns *net.DNSError
	return (errors.As(err, &op) && op.Op == "dial") || errors.As(err, &dns) || errors.Is(err, syscall.ECONNREFUSED)
}

func (c *AnthropicClient) invokeProvider(ctx context.Context, params anthropic.MessageNewParams, base http.RoundTripper) (*anthropic.Message, error) {
	var attempt *providerAttempt
	var response *anthropic.Message
	var err error
	if c.callAPIFunc != nil {
		response, err = c.callAPIFunc(ctx, params)
	} else {
		attempt = &providerAttempt{}
		client := noReplayHTTPClient(base, attempt)
		response, err = c.client.Messages.New(ctx, params, option.WithMaxRetries(0), option.WithHTTPClient(client))
	}
	// Classify only the invocation, before joining source-transaction errors.
	if response == nil && noGeneration(err, attempt) {
		err = errors.Join(err, errNoGeneration)
	}
	return response, err
}
