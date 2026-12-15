package model

import (
	"reflect"
	"testing"
)

func TestPropsContainOnlyEnums(t *testing.T) {
	for _, props := range []Props{TailorCompleted{}, CheckoutStarted{}, PaywallViewed{}} {
		typ := reflect.TypeOf(props)
		for i := 0; i < typ.NumField(); i++ {
			field := typ.Field(i)
			switch field.Type {
			case reflect.TypeOf(Product("")), reflect.TypeOf(Resource("")):
			default:
				t.Errorf("%s.%s has unexpected type %s", typ, field.Name, field.Type)
			}
		}
	}
}
