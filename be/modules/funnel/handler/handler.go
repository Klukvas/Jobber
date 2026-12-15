package handler

import (
	"encoding/json"
	"io"
	"net/http"
	"time"

	"github.com/andreypavlenko/jobber/internal/platform/auth"
	"github.com/andreypavlenko/jobber/modules/funnel/model"
	"github.com/gin-gonic/gin"
)

func Paywall(rec model.Recorder) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := auth.MustGetUserID(c)
		if !ok {
			return
		}
		dec := json.NewDecoder(http.MaxBytesReader(c.Writer, c.Request.Body, 1024))
		dec.DisallowUnknownFields()
		var props model.PaywallViewed
		if dec.Decode(&props) != nil || dec.Decode(new(any)) != io.EOF || !props.Resource.Valid() {
			c.Status(http.StatusBadRequest)
			return
		}
		if rec != nil {
			rec.Record(c.Request.Context(), model.Event{UserID: id, Props: props, DedupeKey: id + ":" + string(props.Resource) + ":" + time.Now().UTC().Format(time.DateOnly)})
		}
		c.Status(http.StatusNoContent)
	}
}
