package aioffice

import "testing"

func TestValidateGraphIDs(t *testing.T) {
	good := "11111111-2222-3333-4444-555555555555"
	if err := validateGraphIDs(good, good); err != nil {
		t.Fatalf("expected valid GUIDs, got %v", err)
	}
	if err := validateGraphIDs("tricentrumfortuna.com", good); err != nil {
		t.Fatalf("expected domain tenant to be valid, got %v", err)
	}
	if err := validateGraphIDs(good, "not-a-guid"); err == nil {
		t.Fatal("expected invalid client id error")
	}
	if err := validateGraphIDs("bad tenant!", good); err == nil {
		t.Fatal("expected invalid tenant error")
	}
}

func TestIsGraphTrigger(t *testing.T) {
	if !isGraphTrigger(&EmailTriggerDTO{IntegrationType: "EMAIL_OUTLOOK", AuthType: "OAUTH2"}) {
		t.Fatal("EMAIL_OUTLOOK + OAUTH2 must use Graph")
	}
	if isGraphTrigger(&EmailTriggerDTO{IntegrationType: "EMAIL_OUTLOOK", AuthType: "IMAP_TLS"}) {
		t.Fatal("IMAP_TLS must not use Graph")
	}
	if isGraphTrigger(nil) {
		t.Fatal("nil must not use Graph")
	}
}

func TestResolveTriggerSecretAndShape(t *testing.T) {
	trig := &EmailTriggerDTO{
		IntegrationType: "EMAIL_OUTLOOK",
		AuthType:        "OAUTH2",
		SecretEnvRef:    "AI_OFFICE_M365_CLIENT_SECRET",
	}
	t.Setenv("AI_OFFICE_M365_CLIENT_SECRET", "")
	t.Setenv("MS_CLIENT_SECRET", "abc8Q~1234567890abcdefghijklmnopqrstuvwxyz")

	val, envName := resolveTriggerSecret(trig)
	if envName != "MS_CLIENT_SECRET" || val == "" {
		t.Fatalf("expected fallback to MS_CLIENT_SECRET, got env=%q val=%q", envName, val)
	}
	if err := validateGraphClientSecretShape(val, envName); err != nil {
		t.Fatalf("expected valid secret shape, got %v", err)
	}
	if err := validateGraphClientSecretShape("11111111-2222-3333-4444-555555555555", "MS_CLIENT_SECRET"); err == nil {
		t.Fatal("expected GUID secret ID to be rejected")
	}
	if err := validateGraphClientSecretShape("shortval", "MS_CLIENT_SECRET"); err == nil {
		t.Fatal("expected short secret to be rejected")
	}
}

func TestEmailMessageFingerprintAndSubjectFilter(t *testing.T) {
	num1, hash1 := emailMessageFingerprint("<abc@microsoft.com>")
	num2, hash2 := emailMessageFingerprint("<abc@microsoft.com>")
	if num1 != num2 || hash1 != hash2 {
		t.Fatal("fingerprint must be deterministic")
	}
	if num1 < 100000000 || num1 >= 1000000000 || len(hash1) != 64 {
		t.Fatalf("unexpected fingerprint format: num=%d len(hash)=%d", num1, len(hash1))
	}

	settings := EmailTriggerSettings{SubjectKeywords: []string{"PO", "Purchase Order", "Order"}}
	if matchesEmailTriggerFilters("Important information about your Microsoft 365 Developer Program", "no-reply@microsoft.com", settings) {
		t.Fatal("word 'Important' must NOT match keyword 'PO'")
	}
	if !matchesEmailTriggerFilters("PO-2026-001 dari PT Customer", "buyer@customer.co.id", settings) {
		t.Fatal("PO-2026-001 must match keyword 'PO'")
	}
	if !matchesEmailTriggerFilters("New Purchase Order #8841", "buyer@customer.co.id", settings) {
		t.Fatal("Purchase Order must match")
	}
}
