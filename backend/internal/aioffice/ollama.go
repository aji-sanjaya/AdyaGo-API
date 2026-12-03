package aioffice

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const defaultOllamaBaseURL = "http://localhost:11434"
const defaultQwenModel = "qwen3.5:4b"

type ollamaChatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type ollamaChatRequest struct {
	Model    string                 `json:"model"`
	Messages []ollamaChatMessage    `json:"messages"`
	Stream   bool                   `json:"stream"`
	Think    bool                   `json:"think"`
	Options  map[string]interface{} `json:"options,omitempty"`
}

type ollamaChatResponse struct {
	Model           string            `json:"model"`
	Message         ollamaChatMessage `json:"message"`
	Done            bool              `json:"done"`
	PromptEvalCount int               `json:"prompt_eval_count"`
	EvalCount       int               `json:"eval_count"`
}

func (s *Service) ollamaBaseURL() string {
	if s != nil && s.cfg != nil && s.cfg.AIOffice != nil {
		if u := strings.TrimRight(strings.TrimSpace(s.cfg.AIOffice.OllamaBaseURL), "/"); u != "" {
			return u
		}
	}
	return defaultOllamaBaseURL
}

// resolveQwenModel enforces local Qwen usage for all AI employees and strips legacy GPT names.
func (s *Service) resolveQwenModel(preferred string) string {
	cfgModel := ""
	if s != nil && s.cfg != nil && s.cfg.AIOffice != nil {
		cfgModel = strings.TrimSpace(s.cfg.AIOffice.OllamaModel)
	}
	pref := strings.TrimSpace(preferred)
	if pref != "" {
		lower := strings.ToLower(pref)
		if !strings.Contains(lower, "gpt") && !strings.Contains(lower, "openai") && strings.Contains(lower, "qwen") {
			return pref
		}
	}
	if cfgModel != "" {
		lowerCfg := strings.ToLower(cfgModel)
		if !strings.Contains(lowerCfg, "gpt") && !strings.Contains(lowerCfg, "openai") {
			return cfgModel
		}
	}
	return defaultQwenModel
}

// probeOllama checks whether local Ollama is reachable within a short timeout.
func (s *Service) probeOllama(ctx context.Context) bool {
	probeCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(probeCtx, http.MethodGet, s.ollamaBaseURL()+"/api/tags", nil)
	if err != nil {
		return false
	}
	client := &http.Client{Timeout: 2 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode >= 200 && resp.StatusCode < 300
}

// callOllamaChat invokes local Ollama /api/chat with Qwen and returns reply, token counts, and latency.
func (s *Service) callOllamaChat(
	ctx context.Context,
	model string,
	messages []ollamaChatMessage,
	temp float64,
	maxTokens int,
) (string, int, int, int64, error) {
	qwenModel := s.resolveQwenModel(model)
	if maxTokens <= 0 {
		maxTokens = 1024
	}
	if temp < 0 {
		temp = 0.1
	}

	reqBody := ollamaChatRequest{
		Model:    qwenModel,
		Messages: messages,
		Stream:   false,
		Think:    false,
		Options: map[string]interface{}{
			"temperature": temp,
			"num_predict": maxTokens,
		},
	}

	rawReq, err := json.Marshal(reqBody)
	if err != nil {
		return "", 0, 0, 0, fmt.Errorf("gagal menyusun request Ollama: %w", err)
	}

	callCtx, cancel := context.WithTimeout(ctx, 120*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(callCtx, http.MethodPost, s.ollamaBaseURL()+"/api/chat", bytes.NewReader(rawReq))
	if err != nil {
		return "", 0, 0, 0, fmt.Errorf("gagal membuat HTTP request Ollama: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	start := time.Now()
	client := &http.Client{Timeout: 120 * time.Second}
	resp, err := client.Do(req)
	latencyMs := time.Since(start).Milliseconds()
	if err != nil {
		return "", 0, 0, latencyMs, fmt.Errorf("tidak dapat menghubungi Ollama lokal (%s): %w", s.ollamaBaseURL(), err)
	}
	defer resp.Body.Close()

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", 0, 0, latencyMs, fmt.Errorf("gagal membaca respons Ollama: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return "", 0, 0, latencyMs, fmt.Errorf("Ollama mengembalikan HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(data)))
	}

	var parsed ollamaChatResponse
	if err := json.Unmarshal(data, &parsed); err != nil {
		return "", 0, 0, latencyMs, fmt.Errorf("gagal membaca JSON respons Ollama: %w", err)
	}

	reply := strings.TrimSpace(parsed.Message.Content)
	if reply == "" {
		return "", parsed.PromptEvalCount, parsed.EvalCount, latencyMs, fmt.Errorf("model Qwen (%s) mengembalikan jawaban kosong", qwenModel)
	}

	return reply, parsed.PromptEvalCount, parsed.EvalCount, latencyMs, nil
}
