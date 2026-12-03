package ai

import (
	"encoding/json"
	"testing"
)

func TestToolArgumentsUnmarshalAndMarshal(t *testing.T) {
	t.Run("native ollama object arguments", func(t *testing.T) {
		raw := `{
			"model": "qwen3.5",
			"message": {
				"role": "assistant",
				"content": "",
				"tool_calls": [
					{
						"function": {
							"name": "query_purchase_orders",
							"arguments": {"limit": 5, "status": "CO"}
						}
					}
				]
			},
			"done": true,
			"done_reason": "stop"
		}`

		var resp ChatResponse
		if err := json.Unmarshal([]byte(raw), &resp); err != nil {
			t.Fatalf("unexpected unmarshal error: %v", err)
		}

		if len(resp.Message.ToolCalls) != 1 {
			t.Fatalf("expected 1 tool call, got %d", len(resp.Message.ToolCalls))
		}

		tc := resp.Message.ToolCalls[0]
		if tc.Function.Name != "query_purchase_orders" {
			t.Fatalf("expected function name query_purchase_orders, got %q", tc.Function.Name)
		}

		var argsMap map[string]interface{}
		if err := json.Unmarshal([]byte(tc.Function.Arguments.String()), &argsMap); err != nil {
			t.Fatalf("failed to parse ToolArguments.String(): %v", err)
		}
		if argsMap["limit"] != float64(5) || argsMap["status"] != "CO" {
			t.Fatalf("unexpected parsed args map: %#v", argsMap)
		}

		// Re-marshaling ChatRequest back to Ollama must emit a JSON object, not a string
		reqBytes, err := json.Marshal(ChatRequest{
			Model:    "qwen3.5",
			Messages: []Message{resp.Message},
		})
		if err != nil {
			t.Fatalf("unexpected marshal error: %v", err)
		}

		var roundTrip map[string]interface{}
		if err := json.Unmarshal(reqBytes, &roundTrip); err != nil {
			t.Fatalf("failed to inspect marshaled ChatRequest: %v", err)
		}
		msgs := roundTrip["messages"].([]interface{})
		firstMsg := msgs[0].(map[string]interface{})
		toolCalls := firstMsg["tool_calls"].([]interface{})
		fn := toolCalls[0].(map[string]interface{})["function"].(map[string]interface{})
		if _, isObj := fn["arguments"].(map[string]interface{}); !isObj {
			t.Fatalf("expected re-marshaled function.arguments to be a JSON object, got %T (%v)", fn["arguments"], fn["arguments"])
		}
	})

	t.Run("stringified openai arguments", func(t *testing.T) {
		raw := `{
			"message": {
				"role": "assistant",
				"content": "",
				"tool_calls": [
					{
						"id": "call_1",
						"type": "function",
						"function": {
							"name": "query_vendors",
							"arguments": "{\"limit\":5,\"name\":\"Adya\"}"
						}
					}
				]
			},
			"done": true
		}`

		var resp ChatResponse
		if err := json.Unmarshal([]byte(raw), &resp); err != nil {
			t.Fatalf("unexpected unmarshal error for stringified args: %v", err)
		}

		var argsMap map[string]interface{}
		if err := json.Unmarshal([]byte(resp.Message.ToolCalls[0].Function.Arguments.String()), &argsMap); err != nil {
			t.Fatalf("failed to parse stringified ToolArguments: %v", err)
		}
		if argsMap["limit"] != float64(5) || argsMap["name"] != "Adya" {
			t.Fatalf("unexpected argsMap: %#v", argsMap)
		}
	})

	t.Run("null or empty arguments", func(t *testing.T) {
		for _, raw := range []string{
			`{"message":{"role":"assistant","tool_calls":[{"function":{"name":"query_purchase_orders","arguments":null}}]}}`,
			`{"message":{"role":"assistant","tool_calls":[{"function":{"name":"query_purchase_orders","arguments":""}}]}}`,
			`{"message":{"role":"assistant","tool_calls":[{"function":{"name":"query_purchase_orders","arguments":{}}}]}}`,
		} {
			var resp ChatResponse
			if err := json.Unmarshal([]byte(raw), &resp); err != nil {
				t.Fatalf("unexpected unmarshal error for %s: %v", raw, err)
			}
			if got := resp.Message.ToolCalls[0].Function.Arguments.String(); got != "{}" {
				t.Fatalf("expected {}, got %q for %s", got, raw)
			}
		}
	})
}
