package aioffice

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Microsoft 365 mailbox access via Microsoft Graph (OAuth2 client credentials flow).
// Used because Exchange Online has disabled IMAP Basic Authentication.
//
// Required Azure (Entra ID) App Registration:
//   - Application permission: Microsoft Graph -> Mail.Read (admin consent granted)
//   - Client secret stored ONLY in backend/.env under the name saved in Secret_Env_Ref
//   - Tenant ID and Client (Application) ID are non-secret and stored in Settings_JSON

const (
	graphBaseURL      = "https://graph.microsoft.com/v1.0"
	graphLoginBaseURL = "https://login.microsoftonline.com"
	graphScope        = "https://graph.microsoft.com/.default"
)

var (
	graphGUIDRegex   = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
	graphTenantRegex = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9.-]{2,120}$`)
)

// Graph well-known mail folder names (case-insensitive keys).
var graphWellKnownFolders = map[string]string{
	"inbox":        "inbox",
	"junkemail":    "junkemail",
	"junk":         "junkemail",
	"archive":      "archive",
	"sentitems":    "sentitems",
	"drafts":       "drafts",
	"deleteditems": "deleteditems",
}

type graphCachedToken struct {
	token     string
	expiresAt time.Time
}

var (
	graphTokenCache   = map[string]graphCachedToken{}
	graphTokenCacheMu sync.Mutex
)

func isGraphTrigger(trig *EmailTriggerDTO) bool {
	if trig == nil {
		return false
	}
	return strings.EqualFold(trig.IntegrationType, "EMAIL_OUTLOOK") && strings.EqualFold(trig.AuthType, "OAUTH2")
}

// GraphClientSecretFallbackEnv is used for Microsoft 365 triggers when the env named in Secret_Env_Ref is empty.
const GraphClientSecretFallbackEnv = "MS_CLIENT_SECRET"

func trimEnvValue(v string) string {
	v = strings.TrimSpace(v)
	if len(v) >= 2 && ((v[0] == '"' && v[len(v)-1] == '"') || (v[0] == '\'' && v[len(v)-1] == '\'')) {
		v = strings.TrimSpace(v[1 : len(v)-1])
	}
	return v
}

// resolveTriggerSecret returns the secret value and the env variable name it was read from.
func resolveTriggerSecret(trig *EmailTriggerDTO) (string, string) {
	if trig == nil {
		return "", ""
	}
	ref := strings.TrimSpace(trig.SecretEnvRef)
	if ref != "" {
		if v := trimEnvValue(os.Getenv(ref)); v != "" {
			return v, ref
		}
	}
	if isGraphTrigger(trig) {
		if v := trimEnvValue(os.Getenv(GraphClientSecretFallbackEnv)); v != "" {
			return v, GraphClientSecretFallbackEnv
		}
	}
	return "", ref
}

// validateGraphClientSecretShape catches the most common mistake: pasting the Secret ID (GUID) instead of the Secret Value.
func validateGraphClientSecretShape(secret, envName string) error {
	if graphGUIDRegex.MatchString(secret) {
		return fmt.Errorf("nilai %s berformat GUID — itu adalah Secret ID, bukan Secret Value. Salin kolom 'Value' (bukan 'Secret ID') di Azure > App registrations > Certificates & secrets", envName)
	}
	if len(secret) < 30 {
		return fmt.Errorf("nilai %s terlalu pendek (%d karakter). Client secret Value Microsoft biasanya ±40 karakter (mengandung '~'). Pastikan seluruh Value disalin tanpa terpotong, lalu restart backend", envName, len(secret))
	}
	return nil
}

func validateGraphIDs(tenantID, clientID string) error {
	if !graphGUIDRegex.MatchString(tenantID) && !graphTenantRegex.MatchString(tenantID) {
		return fmt.Errorf("Tenant ID Microsoft 365 tidak valid (gunakan Directory (tenant) ID GUID atau domain, contoh: tricentrumfortuna.com)")
	}
	if !graphGUIDRegex.MatchString(clientID) {
		return fmt.Errorf("Client ID (Application ID) Microsoft 365 harus berupa GUID")
	}
	return nil
}

func graphHTTPClient(timeout time.Duration) *http.Client {
	if timeout <= 0 {
		timeout = 20 * time.Second
	}
	return &http.Client{Timeout: timeout}
}

func graphInvalidateToken(tenantID, clientID string) {
	graphTokenCacheMu.Lock()
	delete(graphTokenCache, tenantID+"|"+clientID)
	graphTokenCacheMu.Unlock()
}

type graphTokenClaims struct {
	AppID string   `json:"appid"`
	Azp   string   `json:"azp"`
	Roles []string `json:"roles"`
}

// decodeGraphTokenClaims reads non-secret JWT payload metadata (appid, roles) for 403 diagnostics.
func decodeGraphTokenClaims(accessToken string) graphTokenClaims {
	parts := strings.Split(accessToken, ".")
	if len(parts) < 2 {
		return graphTokenClaims{}
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return graphTokenClaims{}
	}
	var c graphTokenClaims
	_ = json.Unmarshal(raw, &c)
	if c.AppID == "" {
		c.AppID = c.Azp
	}
	return c
}

func graphHasMailReadRole(roles []string) bool {
	for _, r := range roles {
		if strings.EqualFold(r, "Mail.Read") || strings.EqualFold(r, "Mail.ReadWrite") {
			return true
		}
	}
	return false
}

func graphAccessToken(ctx context.Context, tenantID, clientID, clientSecret string, timeout time.Duration, forceRefresh bool) (string, error) {
	cacheKey := tenantID + "|" + clientID
	if !forceRefresh {
		graphTokenCacheMu.Lock()
		if c, ok := graphTokenCache[cacheKey]; ok && time.Now().Before(c.expiresAt) {
			graphTokenCacheMu.Unlock()
			return c.token, nil
		}
		graphTokenCacheMu.Unlock()
	}

	form := url.Values{}
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("scope", graphScope)
	form.Set("grant_type", "client_credentials")

	endpoint := fmt.Sprintf("%s/%s/oauth2/v2.0/token", graphLoginBaseURL, url.PathEscape(tenantID))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := graphHTTPClient(timeout).Do(req)
	if err != nil {
		return "", fmt.Errorf("gagal menghubungi Microsoft login (%s): %w", graphLoginBaseURL, err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))

	var tok struct {
		AccessToken      string `json:"access_token"`
		ExpiresIn        int    `json:"expires_in"`
		Error            string `json:"error"`
		ErrorDescription string `json:"error_description"`
	}
	_ = json.Unmarshal(body, &tok)
	if resp.StatusCode != http.StatusOK || tok.AccessToken == "" {
		desc := strings.TrimSpace(tok.ErrorDescription)
		if idx := strings.Index(desc, "\r\n"); idx > 0 {
			desc = desc[:idx]
		}
		if desc == "" {
			desc = truncateRunes(string(body), 250)
		}
		return "", fmt.Errorf("token OAuth2 Microsoft 365 ditolak (%s): %s", tok.Error, desc)
	}

	ttl := time.Duration(tok.ExpiresIn) * time.Second
	if ttl <= 0 {
		ttl = 30 * time.Minute
	}
	graphTokenCacheMu.Lock()
	graphTokenCache[cacheKey] = graphCachedToken{token: tok.AccessToken, expiresAt: time.Now().Add(ttl - 2*time.Minute)}
	graphTokenCacheMu.Unlock()
	return tok.AccessToken, nil
}

func graphGetJSON(ctx context.Context, accessToken, path string, timeout time.Duration, out interface{}) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, graphBaseURL+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", "application/json")

	resp, err := graphHTTPClient(timeout).Do(req)
	if err != nil {
		return fmt.Errorf("gagal menghubungi Microsoft Graph: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		var ge struct {
			Error struct {
				Code    string `json:"code"`
				Message string `json:"message"`
			} `json:"error"`
		}
		_ = json.Unmarshal(body, &ge)
		hint := ""
		switch resp.StatusCode {
		case http.StatusForbidden, http.StatusUnauthorized:
			claims := decodeGraphTokenClaims(accessToken)
			rolesStr := "kosong"
			if len(claims.Roles) > 0 {
				rolesStr = strings.Join(claims.Roles, ", ")
			}
			if graphHasMailReadRole(claims.Roles) {
				hint = fmt.Sprintf(
					" — Token OAuth2 (app %s) SUDAH membawa role [%s], tetapi Exchange Online menolak akses ke mailbox ini. Cek: (1) Exchange Online Application Access Policy / RBAC for Applications, (2) apakah mailbox punya lisensi Exchange Online aktif (bukan on-prem/alias saja).",
					claims.AppID, rolesStr,
				)
			} else {
				hint = fmt.Sprintf(
					" — Token OAuth2 (app %s) BELUM membawa role Mail.Read (roles di token: %s). Pastikan Client ID sesuai App Registration yang di-grant, pastikan Mail.Read bertipe Application (bukan Delegated) di bawah Microsoft Graph, lalu tunggu 1-2 menit dan coba lagi.",
					claims.AppID, rolesStr,
				)
			}
		case http.StatusNotFound:
			hint = " — mailbox atau folder tidak ditemukan"
		}
		msg := ge.Error.Message
		if msg == "" {
			msg = truncateRunes(string(body), 250)
		}
		return fmt.Errorf("Microsoft Graph HTTP %d (%s): %s%s", resp.StatusCode, ge.Error.Code, msg, hint)
	}
	if out != nil {
		if err := json.Unmarshal(body, out); err != nil {
			return fmt.Errorf("respon Microsoft Graph tidak valid: %w", err)
		}
	}
	return nil
}

// graphResolveFolder returns the Graph path segment for the monitored folder.
func graphResolveFolder(ctx context.Context, accessToken, mailbox, folder string, timeout time.Duration) (string, error) {
	f := strings.TrimSpace(folder)
	if f == "" {
		return "inbox", nil
	}
	if wk, ok := graphWellKnownFolders[strings.ToLower(f)]; ok {
		return wk, nil
	}
	var res struct {
		Value []struct {
			ID string `json:"id"`
		} `json:"value"`
	}
	filter := url.QueryEscape(fmt.Sprintf("displayName eq '%s'", strings.ReplaceAll(f, "'", "''")))
	path := fmt.Sprintf("/users/%s/mailFolders?$filter=%s&$select=id", url.PathEscape(mailbox), filter)
	if err := graphGetJSON(ctx, accessToken, path, timeout, &res); err != nil {
		return "", err
	}
	if len(res.Value) == 0 {
		return "", fmt.Errorf("folder '%s' tidak ditemukan di mailbox %s", f, mailbox)
	}
	return url.PathEscape(res.Value[0].ID), nil
}

func graphTokenForTrigger(ctx context.Context, trig *EmailTriggerDTO, secret string, timeout time.Duration, forceRefresh bool) (string, error) {
	if err := validateGraphIDs(trig.Settings.TenantID, trig.Settings.ClientID); err != nil {
		return "", err
	}
	return graphAccessToken(ctx, trig.Settings.TenantID, trig.Settings.ClientID, secret, timeout, forceRefresh)
}

// graphProbeMailbox obtains a fresh token and returns the total item count of the monitored folder.
func graphProbeMailbox(ctx context.Context, trig *EmailTriggerDTO, secret string, timeout time.Duration) (int, error) {
	token, err := graphTokenForTrigger(ctx, trig, secret, timeout, true)
	if err != nil {
		return 0, err
	}
	folderSeg, err := graphResolveFolder(ctx, token, trig.AccountIdentifier, trig.Settings.Folder, timeout)
	if err != nil {
		return 0, err
	}
	var info struct {
		TotalItemCount int `json:"totalItemCount"`
	}
	path := fmt.Sprintf("/users/%s/mailFolders/%s?$select=totalItemCount", url.PathEscape(trig.AccountIdentifier), folderSeg)
	if err := graphGetJSON(ctx, token, path, timeout, &info); err != nil {
		return 0, err
	}
	return info.TotalItemCount, nil
}

// graphFetchRecentHeaders returns the most recent message headers of the monitored folder.
func graphFetchRecentHeaders(ctx context.Context, trig *EmailTriggerDTO, secret string, limit int, timeout time.Duration) ([]imapMessageHeader, error) {
	if limit <= 0 {
		limit = 15
	}
	token, err := graphTokenForTrigger(ctx, trig, secret, timeout, false)
	if err != nil {
		return nil, err
	}
	folderSeg, err := graphResolveFolder(ctx, token, trig.AccountIdentifier, trig.Settings.Folder, timeout)
	if err != nil && (strings.Contains(err.Error(), "HTTP 401") || strings.Contains(err.Error(), "HTTP 403")) {
		graphInvalidateToken(trig.Settings.TenantID, trig.Settings.ClientID)
		if freshTok, tokErr := graphTokenForTrigger(ctx, trig, secret, timeout, true); tokErr == nil {
			token = freshTok
			folderSeg, err = graphResolveFolder(ctx, token, trig.AccountIdentifier, trig.Settings.Folder, timeout)
		}
	}
	if err != nil {
		return nil, err
	}
	var res struct {
		Value []struct {
			ID                string `json:"id"`
			InternetMessageID string `json:"internetMessageId"`
			Subject           string `json:"subject"`
			ReceivedDateTime  string `json:"receivedDateTime"`
			From              struct {
				EmailAddress struct {
					Name    string `json:"name"`
					Address string `json:"address"`
				} `json:"emailAddress"`
			} `json:"from"`
		} `json:"value"`
	}
	path := fmt.Sprintf(
		"/users/%s/mailFolders/%s/messages?$top=%d&$orderby=receivedDateTime%%20desc&$select=id,internetMessageId,subject,from,receivedDateTime",
		url.PathEscape(trig.AccountIdentifier), folderSeg, limit,
	)
	if err := graphGetJSON(ctx, token, path, timeout, &res); err != nil {
		return nil, err
	}

	out := make([]imapMessageHeader, 0, len(res.Value))
	for i, m := range res.Value {
		dt, _ := time.Parse(time.RFC3339, m.ReceivedDateTime)
		if dt.IsZero() {
			dt = time.Now()
		}
		msgID := strings.TrimSpace(m.InternetMessageID)
		if msgID == "" {
			msgID = "graph:" + m.ID
		}
		name := strings.TrimSpace(m.From.EmailAddress.Name)
		addr := strings.TrimSpace(m.From.EmailAddress.Address)
		fromRaw := addr
		if name != "" {
			fromRaw = fmt.Sprintf("%s <%s>", name, addr)
		}
		out = append(out, imapMessageHeader{
			Seq:       i + 1,
			MessageID: msgID,
			FromRaw:   fromRaw,
			FromName:  name,
			FromEmail: addr,
			Subject:   strings.TrimSpace(m.Subject),
			Date:      dt,
		})
	}
	return out, nil
}
