package app

import (
	"fmt"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

func TestRoom(t *testing.T) {
	h := NewServer(nil, DemoProvider{}, "required", "").Handler()
	post := func(token, id, body string) int {
		r := httptest.NewRequest("POST", "/api/room", strings.NewReader(fmt.Sprintf(`{"id":%q,"text":%q}`, id, body)))
		r.Header.Set("Authorization", "Bearer "+token)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	id := "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
	if post("", id, "hi") != 401 || post("required", "x", "hi") != 400 || post("required", id, " ") != 400 || post("required", id, strings.Repeat("界", 181)) != 400 {
		t.Fatal("validation")
	}
	var wg sync.WaitGroup
	for i := 0; i < 12; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			code := post("required", id, "hi")
			if code != 200 && code != 201 {
				t.Errorf("send %d", code)
			}
		}()
	}
	wg.Wait()
	r := httptest.NewRequest("GET", "/api/room", nil)
	r.Header.Set("Authorization", "Bearer required")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if strings.Count(w.Body.String(), id) != 1 || post("required", id, "different") != 409 {
		t.Fatal("deduplication")
	}
	var c room
	for i := 0; i < 101; i++ {
		c.add(chatMessage{ID: fmt.Sprint(i), Text: "hi"})
	}
	if len(c.items) != 100 || c.items[0].ID != "1" {
		t.Fatal("bounded history")
	}
}
