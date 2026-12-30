package ai

import (
	"context"
	"net/http"
	"net/http/httptrace"
	"sync"
	"time"
)

type interviewTransport struct {
	base    http.RoundTripper
	attempt *providerAttempt
}

func (t interviewTransport) RoundTrip(request *http.Request) (*http.Response, error) {
	copy := request.Clone(request.Context())
	// A nonempty POST cannot be transparently replayed by the transport.
	copy.GetBody = nil
	var body *providerBody
	if copy.Body != nil && copy.Body != http.NoBody {
		body = &providerBody{ReadCloser: copy.Body}
		copy.Body = body
	}
	response, err := t.base.RoundTrip(copy)
	if body != nil {
		t.attempt.bodyIncomplete = body.seal(request.ContentLength)
	}
	// The SDK can lose the HTTP status when reading or decoding an error body.
	if response != nil {
		t.attempt.status = response.StatusCode
	}
	return response, err
}

// The callback runs only after net/http has written the request body. Connect or
// write stalls cancel the HTTP call; the source guard remains until it returns.
func interviewHTTP(ctx context.Context, dispatched func() error) (context.Context, context.CancelFunc, func() error) {
	callCtx, cancel := context.WithCancel(ctx)
	var once sync.Once
	var mu sync.Mutex
	var callbackErr error
	timer := time.AfterFunc(5*time.Second, cancel)
	trace := &httptrace.ClientTrace{WroteRequest: func(info httptrace.WroteRequestInfo) {
		if info.Err != nil {
			return
		}
		once.Do(func() {
			timer.Stop()
			if dispatched != nil {
				err := dispatched()
				mu.Lock()
				callbackErr = err
				mu.Unlock()
				if err != nil {
					cancel()
				}
			}
		})
	}}
	callCtx = httptrace.WithClientTrace(callCtx, trace)
	cleanup := func() { timer.Stop(); cancel() }
	readError := func() error { mu.Lock(); defer mu.Unlock(); return callbackErr }
	return callCtx, cleanup, readError
}

func noReplayHTTPClient(base http.RoundTripper, attempt *providerAttempt) *http.Client {
	return &http.Client{Transport: interviewTransport{base: base, attempt: attempt}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}
