package app

import (
	"net/http"
	"regexp"
	"strings"
	"sync"
	"unicode"
	"unicode/utf8"
)

// One bounded demo room per server. No user identity or durable delivery.
type room struct {
	mu    sync.Mutex
	items []chatMessage
}
type chatMessage struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}

var messageID = regexp.MustCompile("^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$")

func (c *room) list(w http.ResponseWriter, _ *http.Request) {
	c.mu.Lock()
	snapshot := append([]chatMessage{}, c.items...)
	c.mu.Unlock()
	jsonResponse(w, 200, snapshot)
}
func (c *room) send(w http.ResponseWriter, r *http.Request) {
	var m chatMessage
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	if !decode(w, r, &m) {
		return
	}
	m.Text = strings.TrimSpace(m.Text)
	if !messageID.MatchString(m.ID) || m.Text == "" || utf8.RuneCountInString(m.Text) > 180 || strings.IndexFunc(m.Text, unicode.IsControl) >= 0 {
		fail(w, 400, "消息编号或内容无效")
		return
	}
	status := c.add(m)
	if status == 409 {
		fail(w, 409, "消息编号已用于其他内容")
		return
	}
	jsonResponse(w, status, m)
}
func (c *room) add(m chatMessage) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	for _, old := range c.items {
		if old.ID == m.ID {
			if old.Text != m.Text {
				return 409
			}
			return 200
		}
	}
	if len(c.items) == 100 {
		copy(c.items, c.items[1:])
		c.items = c.items[:99]
	}
	c.items = append(c.items, m)
	return 201
}
