package aioffice

import "sync"

// EventBus broadcasts real-time AI employee and task state updates to connected SSE subscribers.
type EventBus struct {
	mu          sync.RWMutex
	subscribers map[chan StatusEvent]struct{}
}

// NewEventBus constructs an initialized thread-safe EventBus.
func NewEventBus() *EventBus {
	return &EventBus{
		subscribers: make(map[chan StatusEvent]struct{}),
	}
}

// Subscribe registers a buffered event channel and returns an unsubscribe cleanup callback.
func (b *EventBus) Subscribe() (<-chan StatusEvent, func()) {
	ch := make(chan StatusEvent, 32)
	b.mu.Lock()
	b.subscribers[ch] = struct{}{}
	b.mu.Unlock()

	var once sync.Once
	unsubscribe := func() {
		once.Do(func() {
			b.mu.Lock()
			if _, ok := b.subscribers[ch]; ok {
				delete(b.subscribers, ch)
				close(ch)
			}
			b.mu.Unlock()
		})
	}
	return ch, unsubscribe
}

// Publish dispatches an event to all subscribers without blocking slow receivers.
func (b *EventBus) Publish(evt StatusEvent) {
	b.mu.RLock()
	defer b.mu.RUnlock()

	for ch := range b.subscribers {
		select {
		case ch <- evt:
		default:
			// Drop overflow event cleanly rather than blocking other listeners
		}
	}
}

// SubscriberCount returns the number of active SSE subscribers.
func (b *EventBus) SubscriberCount() int {
	b.mu.RLock()
	defer b.mu.RUnlock()
	return len(b.subscribers)
}
