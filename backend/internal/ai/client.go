package ai

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const ollamaBaseURL = "http://localhost:11434"

type OllamaClient struct {
	httpClient *http.Client
	model      string
}

func NewOllamaClient(model string) *OllamaClient {
	return &OllamaClient{
		httpClient: &http.Client{Timeout: 120 * time.Second},
		model:      model,
	}
}

type Message struct {
	Role       string     `json:"role"`
	Content    string     `json:"content"`
	ToolCalls  []ToolCall `json:"tool_calls,omitempty"`
	ToolCallID string     `json:"tool_call_id,omitempty"`
	ToolName   string     `json:"tool_name,omitempty"`
}

type ToolCall struct {
	ID       string           `json:"id,omitempty"`
	Type     string           `json:"type,omitempty"`
	Function ToolCallFunction `json:"function"`
}

type ToolCallFunction struct {
	Name      string        `json:"name"`
	Arguments ToolArguments `json:"arguments"`
}

// ToolArguments handles both native Ollama JSON object arguments and OpenAI-style JSON strings.
type ToolArguments json.RawMessage

func (a *ToolArguments) UnmarshalJSON(data []byte) error {
	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		*a = ToolArguments("{}")
		return nil
	}

	if trimmed[0] == '"' {
		var rawStr string
		if err := json.Unmarshal(trimmed, &rawStr); err != nil {
			return err
		}
		inner := strings.TrimSpace(rawStr)
		if inner == "" {
			*a = ToolArguments("{}")
			return nil
		}
		if !json.Valid([]byte(inner)) {
			return fmt.Errorf("invalid tool arguments JSON string: %s", inner)
		}
		*a = ToolArguments(inner)
		return nil
	}

	copied := make([]byte, len(trimmed))
	copy(copied, trimmed)
	*a = ToolArguments(copied)
	return nil
}

func (a ToolArguments) MarshalJSON() ([]byte, error) {
	trimmed := bytes.TrimSpace(a)
	if len(trimmed) == 0 {
		return []byte("{}"), nil
	}
	return trimmed, nil
}

func (a ToolArguments) String() string {
	trimmed := bytes.TrimSpace(a)
	if len(trimmed) == 0 {
		return "{}"
	}
	return string(trimmed)
}

type Tool struct {
	Type     string       `json:"type"`
	Function ToolFunction `json:"function"`
}

type ToolFunction struct {
	Name        string                 `json:"name"`
	Description string                 `json:"description"`
	Parameters  map[string]interface{} `json:"parameters"`
}

type ChatRequest struct {
	Model    string    `json:"model"`
	Messages []Message `json:"messages"`
	Tools    []Tool    `json:"tools,omitempty"`
	Stream   bool      `json:"stream"`
	Think    bool      `json:"think"`
}

type ChatResponse struct {
	Message         Message `json:"message"`
	Done            bool    `json:"done"`
	DoneReason      string  `json:"done_reason"`
}

func (c *OllamaClient) Chat(messages []Message, tools []Tool) (*ChatResponse, error) {
	req := ChatRequest{
		Model:    c.model,
		Messages: messages,
		Tools:    tools,
		Stream:   false,
	}

	body, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}

	resp, err := c.httpClient.Post(ollamaBaseURL+"/api/chat", "application/json", bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("ollama request: %w", err)
	}
	defer resp.Body.Close()

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("ollama error %d: %s", resp.StatusCode, string(data))
	}

	var chatResp ChatResponse
	if err := json.Unmarshal(data, &chatResp); err != nil {
		return nil, fmt.Errorf("unmarshal response: %w", err)
	}

	return &chatResp, nil
}
