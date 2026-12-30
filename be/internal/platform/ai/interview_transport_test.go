package ai

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestInterviewDispatchReleasesBeforeResponseAndNeverRedirects(t *testing.T) {
	response := make(chan struct{})
	received := make(chan string, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		received <- string(raw)
		<-response
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	var calls atomic.Int32
	dispatched := make(chan struct{})
	ctx, cancel, dispatchErr := interviewHTTP(t.Context(), func() error { calls.Add(1); close(dispatched); return nil })
	client := noReplayHTTPClient(http.DefaultTransport, &providerAttempt{})
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, server.URL, strings.NewReader("visible facts"))
	require.NoError(t, err)
	finished := make(chan error, 1)
	go func() {
		res, e := client.Do(req)
		if e == nil {
			res.Body.Close()
		}
		finished <- e
	}()
	select {
	case <-dispatched:
	case <-time.After(time.Second):
		t.Fatal("request body did not dispatch")
	}
	require.Equal(t, "visible facts", <-received)
	select {
	case <-finished:
		t.Fatal("response unexpectedly finished before release")
	default:
	}
	close(response)
	require.NoError(t, <-finished)
	require.NoError(t, dispatchErr())
	require.EqualValues(t, 1, calls.Load())
	redirectCalls := atomic.Int32{}
	redirect := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		redirectCalls.Add(1)
		http.Redirect(w, r, server.URL, http.StatusTemporaryRedirect)
	}))
	defer redirect.Close()
	req, err = http.NewRequestWithContext(ctx, http.MethodPost, redirect.URL, strings.NewReader("do not replay"))
	require.NoError(t, err)
	res, err := client.Do(req)
	require.NoError(t, err)
	res.Body.Close()
	require.Equal(t, http.StatusTemporaryRedirect, res.StatusCode)
	require.EqualValues(t, 1, redirectCalls.Load())
}

func TestInterviewTransportRemovesReplayBody(t *testing.T) {
	called := false
	transport := interviewTransport{attempt: &providerAttempt{}, base: interviewRoundTripFunc(func(r *http.Request) (*http.Response, error) {
		called = true
		require.Nil(t, r.GetBody)
		return nil, context.Canceled
	})}
	req, err := http.NewRequest(http.MethodPost, "http://127.0.0.1/", strings.NewReader("body"))
	require.NoError(t, err)
	require.NotNil(t, req.GetBody)
	_, err = transport.RoundTrip(req)
	require.ErrorIs(t, err, context.Canceled)
	require.True(t, called)
	require.NotNil(t, req.GetBody)
}

func TestProviderBodySealedAfterTransportFailure(t *testing.T) {
	for _, tc := range []struct {
		name          string
		contentLength int64
		readBytes     int
		wantZero      bool
	}{
		{"one byte short", 4, 3, true},
		{"exact length without EOF", 4, 4, false},
		{"EOF before declared length", 5, 5, false},
		{"unknown length unread", -1, 0, true},
		{"unknown length partial", -1, 1, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req, err := http.NewRequest(http.MethodPost, "http://127.0.0.1/", strings.NewReader("body"))
			require.NoError(t, err)
			req.ContentLength = tc.contentLength
			attempt := &providerAttempt{}
			var body io.ReadCloser
			transport := interviewTransport{attempt: attempt, base: interviewRoundTripFunc(func(r *http.Request) (*http.Response, error) {
				body = r.Body
				_, err := io.ReadFull(body, make([]byte, tc.readBytes))
				if tc.readBytes > len("body") {
					require.ErrorIs(t, err, io.ErrUnexpectedEOF)
				} else {
					require.NoError(t, err)
				}
				return nil, context.Canceled
			})}
			_, err = transport.RoundTrip(req)
			defer body.Close()
			require.ErrorIs(t, err, context.Canceled)
			require.Equal(t, tc.wantZero, noGeneration(err, attempt))
			n, err := body.Read(make([]byte, 1))
			require.ErrorIs(t, err, io.ErrClosedPipe)
			require.Zero(t, n)
		})
	}
}

func TestProviderBodyFinalReadRacesWithSeal(t *testing.T) {
	for range 100 {
		attempt := &providerAttempt{}
		read := make(chan error, 1)
		transport := interviewTransport{attempt: attempt, base: interviewRoundTripFunc(func(r *http.Request) (*http.Response, error) {
			_, err := io.ReadFull(r.Body, make([]byte, r.ContentLength-1))
			require.NoError(t, err)
			go func() {
				defer r.Body.Close()
				_, err := io.ReadFull(r.Body, make([]byte, 1))
				read <- err
			}()
			return nil, context.Canceled
		})}
		req, err := http.NewRequest(http.MethodPost, "http://127.0.0.1/", strings.NewReader("body"))
		require.NoError(t, err)
		_, err = transport.RoundTrip(req)
		require.ErrorIs(t, err, context.Canceled)
		if noGeneration(err, attempt) {
			require.ErrorIs(t, <-read, io.ErrClosedPipe)
		} else {
			require.NoError(t, <-read)
		}
	}
}

type interviewRoundTripFunc func(*http.Request) (*http.Response, error)

func (f interviewRoundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
