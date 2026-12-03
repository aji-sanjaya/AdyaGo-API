package aioffice

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"crypto/tls"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net"
	"net/mail"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var envRefRegex = regexp.MustCompile(`^[A-Z][A-Z0-9_]{2,80}$`)

var validEmailIntegrationTypes = map[string]bool{
	"EMAIL_IMAP":    true,
	"EMAIL_OUTLOOK": true,
	"EMAIL_GMAIL":   true,
}

var validEmailAuthTypes = map[string]bool{
	"IMAP_TLS": true,
	"OAUTH2":   true,
	"API_KEY":  true,
	"BEARER":   true,
}

func validateEnvRefName(ref string) error {
	trimmed := strings.TrimSpace(ref)
	if !envRefRegex.MatchString(trimmed) {
		return fmt.Errorf(
			"Secret Env Ref harus berupa NAMA variabel environment (huruf kapital, angka, underscore, min 3 karakter, contoh: AI_OFFICE_EMAIL_PASS_PO1), bukan password langsung",
		)
	}
	return nil
}

func normalizeStringList(items []string) []string {
	seen := make(map[string]bool)
	out := make([]string, 0, len(items))
	for _, it := range items {
		trimmed := strings.TrimSpace(it)
		if trimmed == "" {
			continue
		}
		lower := strings.ToLower(trimmed)
		if !seen[lower] {
			seen[lower] = true
			out = append(out, trimmed)
		}
	}
	return out
}

func emailMessageFingerprint(messageID string) (int64, string) {
	sum := sha256.Sum256([]byte(strings.TrimSpace(messageID)))
	shaHex := hex.EncodeToString(sum[:])
	// Deterministic 9-digit positive integer fitting iDempiere numeric(10,0) column email_message_id.
	numID := 100000000 + int64(binary.BigEndian.Uint64(sum[:8])%899999999)
	return numID, shaHex
}

func matchesEmailTriggerFilters(subject, from string, settings EmailTriggerSettings) bool {
	if len(settings.AllowedSenders) > 0 {
		fromLower := strings.ToLower(from)
		senderMatched := false
		for _, allowed := range settings.AllowedSenders {
			a := strings.ToLower(strings.TrimSpace(allowed))
			if a != "" && strings.Contains(fromLower, a) {
				senderMatched = true
				break
			}
		}
		if !senderMatched {
			return false
		}
	}

	if len(settings.SubjectKeywords) == 0 {
		return true
	}
	for _, kw := range settings.SubjectKeywords {
		k := strings.TrimSpace(kw)
		if k == "" {
			continue
		}
		// Use word boundaries so short keywords like "PO" don't falsely match "Important" or "Report".
		pat := `(?i)\b` + regexp.QuoteMeta(k) + `\b`
		if re, err := regexp.Compile(pat); err == nil {
			if re.MatchString(subject) {
				return true
			}
		} else if strings.Contains(strings.ToLower(subject), strings.ToLower(k)) {
			return true
		}
	}
	return false
}

func quoteIMAPString(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `"`, `\"`)
	return `"` + s + `"`
}

func decodeMIMEHeader(raw string) string {
	if strings.TrimSpace(raw) == "" {
		return ""
	}
	dec := new(mime.WordDecoder)
	decoded, err := dec.DecodeHeader(raw)
	if err != nil {
		return strings.TrimSpace(raw)
	}
	return strings.TrimSpace(decoded)
}

type imapMessageHeader struct {
	Seq       int
	MessageID string
	FromRaw   string
	FromName  string
	FromEmail string
	Subject   string
	Date      time.Time
}

type imapTLSClient struct {
	conn   net.Conn
	reader *bufio.Reader
	seq    int
}

func dialIMAPLogin(host string, port int, username, password string, timeout time.Duration) (*imapTLSClient, error) {
	if timeout <= 0 {
		timeout = 20 * time.Second
	}
	if port <= 0 {
		port = 993
	}
	addr := net.JoinHostPort(host, strconv.Itoa(port))
	dialer := &net.Dialer{Timeout: timeout}
	conn, err := tls.DialWithDialer(dialer, "tcp", addr, &tls.Config{
		MinVersion: tls.VersionTLS12,
		ServerName: host,
	})
	if err != nil {
		return nil, fmt.Errorf("gagal terhubung TLS ke %s: %w", addr, err)
	}

	_ = conn.SetDeadline(time.Now().Add(timeout))
	cli := &imapTLSClient{
		conn:   conn,
		reader: bufio.NewReader(conn),
	}

	// Read server greeting
	greeting, err := cli.reader.ReadString('\n')
	if err != nil {
		_ = conn.Close()
		return nil, fmt.Errorf("gagal membaca greeting IMAP dari %s: %w", addr, err)
	}
	if !strings.HasPrefix(strings.ToUpper(strings.TrimSpace(greeting)), "* OK") &&
		!strings.HasPrefix(strings.ToUpper(strings.TrimSpace(greeting)), "* PREAUTH") {
		_ = conn.Close()
		return nil, fmt.Errorf("greeting IMAP tidak dikenali: %s", strings.TrimSpace(greeting))
	}

	// LOGIN
	if _, _, err := cli.command(fmt.Sprintf("LOGIN %s %s", quoteIMAPString(username), quoteIMAPString(password))); err != nil {
		_ = conn.Close()
		return nil, fmt.Errorf("login IMAP ditolak untuk %s: %w", username, err)
	}

	return cli, nil
}

func (c *imapTLSClient) Close() {
	if c == nil || c.conn == nil {
		return
	}
	_, _, _ = c.command("LOGOUT")
	_ = c.conn.Close()
}

var imapLiteralRegex = regexp.MustCompile(`\{(\d+)\}\r?\n$`)

func (c *imapTLSClient) command(cmd string) ([]string, [][]byte, error) {
	c.seq++
	tag := fmt.Sprintf("A%04d", c.seq)
	if _, err := fmt.Fprintf(c.conn, "%s %s\r\n", tag, cmd); err != nil {
		return nil, nil, err
	}

	var lines []string
	var literals [][]byte

	for {
		line, err := c.reader.ReadString('\n')
		if err != nil {
			return lines, literals, err
		}
		trimmed := strings.TrimRight(line, "\r\n")
		lines = append(lines, trimmed)

		if m := imapLiteralRegex.FindStringSubmatch(line); len(m) == 2 {
			litSize, _ := strconv.Atoi(m[1])
			if litSize > 0 && litSize < 2*1024*1024 {
				buf := make([]byte, litSize)
				if _, err := io.ReadFull(c.reader, buf); err != nil {
					return lines, literals, err
				}
				literals = append(literals, buf)
			}
			// Read trailing line up to CRLF after literal
			tail, err := c.reader.ReadString('\n')
			if err != nil {
				return lines, literals, err
			}
			lines = append(lines, strings.TrimRight(tail, "\r\n"))
			continue
		}

		if strings.HasPrefix(trimmed, tag+" ") {
			rest := strings.TrimSpace(strings.TrimPrefix(trimmed, tag+" "))
			upperRest := strings.ToUpper(rest)
			if strings.HasPrefix(upperRest, "OK") {
				return lines, literals, nil
			}
			return lines, literals, fmt.Errorf("%s", rest)
		}
	}
}

func (c *imapTLSClient) examineFolder(folder string) (int, error) {
	if strings.TrimSpace(folder) == "" {
		folder = "INBOX"
	}
	lines, _, err := c.command("EXAMINE " + quoteIMAPString(folder))
	if err != nil {
		return 0, fmt.Errorf("gagal membuka folder %s: %w", folder, err)
	}
	exists := 0
	for _, ln := range lines {
		fields := strings.Fields(ln)
		if len(fields) >= 3 && fields[0] == "*" && strings.EqualFold(fields[2], "EXISTS") {
			if n, convErr := strconv.Atoi(fields[1]); convErr == nil {
				exists = n
			}
		}
	}
	return exists, nil
}

func (c *imapTLSClient) fetchRecentHeaders(folder string, limit int) (int, []imapMessageHeader, error) {
	exists, err := c.examineFolder(folder)
	if err != nil || exists == 0 {
		return exists, nil, err
	}
	if limit <= 0 {
		limit = 12
	}

	var seqNums []int
	lines, _, searchErr := c.command("SEARCH UNSEEN")
	if searchErr == nil {
		for _, ln := range lines {
			if strings.HasPrefix(strings.ToUpper(ln), "* SEARCH") {
				parts := strings.Fields(ln)[2:]
				for _, p := range parts {
					if n, err := strconv.Atoi(p); err == nil && n > 0 {
						seqNums = append(seqNums, n)
					}
				}
			}
		}
	}

	var rangeSpec string
	if len(seqNums) > 0 {
		if len(seqNums) > limit {
			seqNums = seqNums[len(seqNums)-limit:]
		}
		parts := make([]string, len(seqNums))
		for i, n := range seqNums {
			parts[i] = strconv.Itoa(n)
		}
		rangeSpec = strings.Join(parts, ",")
	} else {
		start := exists - limit + 1
		if start < 1 {
			start = 1
		}
		rangeSpec = fmt.Sprintf("%d:%d", start, exists)
	}

	_, literals, fetchErr := c.command(
		fmt.Sprintf("FETCH %s (BODY.PEEK[HEADER.FIELDS (MESSAGE-ID FROM SUBJECT DATE)])", rangeSpec),
	)
	if fetchErr != nil {
		return exists, nil, fmt.Errorf("gagal membaca header email: %w", fetchErr)
	}

	headers := make([]imapMessageHeader, 0, len(literals))
	for i, rawHeader := range literals {
		msg, err := mail.ReadMessage(bytes.NewReader(append(rawHeader, '\r', '\n')))
		if err != nil {
			continue
		}
		msgID := strings.TrimSpace(msg.Header.Get("Message-ID"))
		subj := decodeMIMEHeader(msg.Header.Get("Subject"))
		fromRaw := decodeMIMEHeader(msg.Header.Get("From"))

		fromName := fromRaw
		fromEmail := fromRaw
		if parsedAddr, addrErr := mail.ParseAddress(fromRaw); addrErr == nil {
			fromEmail = parsedAddr.Address
			if strings.TrimSpace(parsedAddr.Name) != "" {
				fromName = parsedAddr.Name
			} else {
				fromName = parsedAddr.Address
			}
		}

		if msgID == "" {
			msgID = fmt.Sprintf("no-msgid:%s:%s:%d", fromEmail, subj, i+1)
		}

		dt := time.Now()
		if parsedDate, dateErr := msg.Header.Date(); dateErr == nil {
			dt = parsedDate
		}

		headers = append(headers, imapMessageHeader{
			Seq:       i + 1,
			MessageID: msgID,
			FromRaw:   fromRaw,
			FromName:  fromName,
			FromEmail: fromEmail,
			Subject:   subj,
			Date:      dt,
		})
	}
	return exists, headers, nil
}

func defaultEmailTriggerSettings() EmailTriggerSettings {
	return EmailTriggerSettings{
		IMAPPort:             993,
		UseTLS:               true,
		Folder:               "INBOX",
		SubjectKeywords:      []string{"PO", "Purchase Order", "Order"},
		AllowedSenders:       []string{},
		AutoCreatePO:         true,
		AssignedEmployeeCode: "EMP_EMAIL_RECEIVER",
	}
}

// ListEmailTriggers returns saved Customer PO email trigger accounts without ever exposing plaintext secrets.
func (s *Service) ListEmailTriggers(ctx context.Context, clientID int) ([]EmailTriggerDTO, error) {
	if s.db == nil || s.db.DB == nil {
		return []EmailTriggerDTO{}, nil
	}
	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil || !readiness.Wave3Ready {
		return []EmailTriggerDTO{}, nil
	}

	var rows []struct {
		ConfigID          int        `gorm:"column:config_id"`
		ConnID            int        `gorm:"column:conn_id"`
		ConfigKey         string     `gorm:"column:config_key"`
		ConnectionCode    string     `gorm:"column:connection_code"`
		IntegrationType   string     `gorm:"column:integration_type"`
		Name              string     `gorm:"column:name"`
		AccountIdentifier string     `gorm:"column:account_identifier"`
		AuthType          string     `gorm:"column:auth_type"`
		SecretEnvRef      string     `gorm:"column:secret_env_ref"`
		BaseURL           string     `gorm:"column:base_url"`
		SettingsJSON      string     `gorm:"column:settings_json"`
		PollIntervalSec   int        `gorm:"column:poll_interval_sec"`
		TimeoutSec        int        `gorm:"column:timeout_sec"`
		IsEnabled         string     `gorm:"column:is_enabled"`
		HealthStatus      string     `gorm:"column:health_status"`
		LastCheckedAt     *time.Time `gorm:"column:last_checked_at"`
		LastError         string     `gorm:"column:last_error"`
	}

	err = s.db.DB.WithContext(ctx).Raw(`
		SELECT
			cfg.adw_ai_intconfig_id AS config_id,
			conn.adw_ai_intconn_id AS conn_id,
			COALESCE(cfg.config_key, '') AS config_key,
			COALESCE(conn.connection_code, '') AS connection_code,
			COALESCE(cfg.integration_type, 'EMAIL_IMAP') AS integration_type,
			COALESCE(conn.name, cfg.name, '') AS name,
			COALESCE(conn.account_identifier, '') AS account_identifier,
			COALESCE(conn.auth_type, 'IMAP_TLS') AS auth_type,
			COALESCE(conn.secret_env_ref, '') AS secret_env_ref,
			COALESCE(cfg.base_url, '') AS base_url,
			COALESCE(cfg.settings_json, '{}') AS settings_json,
			COALESCE(cfg.poll_interval_sec, 60) AS poll_interval_sec,
			COALESCE(cfg.timeout_sec, 30) AS timeout_sec,
			COALESCE(cfg.is_enabled, 'Y') AS is_enabled,
			COALESCE(conn.health_status, 'DISCONNECTED') AS health_status,
			conn.last_checked_at,
			COALESCE(conn.last_error, '') AS last_error
		FROM adw_ai_intconfig cfg
		JOIN adw_ai_intconn conn ON conn.adw_ai_intconfig_id = cfg.adw_ai_intconfig_id
		WHERE cfg.isactive = 'Y'
		  AND conn.isactive = 'Y'
		  AND cfg.integration_type IN ('EMAIL_IMAP', 'EMAIL_OUTLOOK', 'EMAIL_GMAIL')
		  AND (? = 0 OR cfg.ad_client_id = ?)
		ORDER BY conn.adw_ai_intconn_id ASC
	`, clientID, clientID).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("gagal membaca konfigurasi email trigger: %w", err)
	}

	out := make([]EmailTriggerDTO, 0, len(rows))
	for _, r := range rows {
		settings := defaultEmailTriggerSettings()
		if strings.TrimSpace(r.SettingsJSON) != "" {
			_ = json.Unmarshal([]byte(r.SettingsJSON), &settings)
		}
		if settings.IMAPPort <= 0 {
			settings.IMAPPort = 993
		}
		if strings.TrimSpace(settings.Folder) == "" {
			settings.Folder = "INBOX"
		}
		if strings.TrimSpace(settings.AssignedEmployeeCode) == "" {
			settings.AssignedEmployeeCode = "EMP_EMAIL_RECEIVER"
		}

		dto := EmailTriggerDTO{
			ConfigID:          r.ConfigID,
			ConnID:            r.ConnID,
			ConfigKey:         r.ConfigKey,
			ConnectionCode:    r.ConnectionCode,
			IntegrationType:   r.IntegrationType,
			Name:              r.Name,
			AccountIdentifier: r.AccountIdentifier,
			AuthType:          r.AuthType,
			SecretEnvRef:      r.SecretEnvRef,
			BaseURL:           r.BaseURL,
			PollIntervalSec:   r.PollIntervalSec,
			TimeoutSec:        r.TimeoutSec,
			IsEnabled:         strings.EqualFold(r.IsEnabled, "Y"),
			HealthStatus:      r.HealthStatus,
			LastCheckedAt:     r.LastCheckedAt,
			LastError:         r.LastError,
			Settings:          settings,
		}
		if sv, _ := resolveTriggerSecret(&dto); sv != "" {
			dto.SecretConfigured = true
		}
		out = append(out, dto)
	}
	return out, nil
}

// SaveEmailTrigger creates or updates an email trigger account in ADW_AI_IntConfig + ADW_AI_IntConn via iDempiere REST API.
func (s *Service) SaveEmailTrigger(
	ctx context.Context,
	token string,
	clientID, orgID, userID int,
	req SaveEmailTriggerRequest,
) (*EmailTriggerDTO, error) {
	if strings.TrimSpace(token) == "" {
		return nil, fmt.Errorf("token sesi iDempiere tidak ditemukan")
	}

	readiness, err := s.CheckSchemaReadiness(ctx)
	if err != nil {
		return nil, err
	}
	if !readiness.Wave3Ready {
		return nil, fmt.Errorf("tabel Wave 3 (ADW_AI_IntConfig / IntConn) belum tersedia")
	}

	name := strings.TrimSpace(req.Name)
	account := strings.TrimSpace(req.AccountIdentifier)
	host := strings.TrimSpace(req.IMAPHost)
	secretRef := strings.TrimSpace(req.SecretEnvRef)

	intType := strings.ToUpper(strings.TrimSpace(req.IntegrationType))
	if !validEmailIntegrationTypes[intType] {
		intType = "EMAIL_IMAP"
	}
	authType := strings.ToUpper(strings.TrimSpace(req.AuthType))
	if !validEmailAuthTypes[authType] {
		authType = "IMAP_TLS"
	}
	useGraph := intType == "EMAIL_OUTLOOK" && authType == "OAUTH2"
	tenantID := strings.TrimSpace(req.TenantID)
	clientIDApp := strings.TrimSpace(req.ClientID)

	if useGraph {
		if name == "" || account == "" {
			return nil, fmt.Errorf("nama konektor dan alamat email wajib diisi")
		}
		if err := validateGraphIDs(tenantID, clientIDApp); err != nil {
			return nil, err
		}
		host = "graph.microsoft.com"
	} else if name == "" || account == "" || host == "" {
		return nil, fmt.Errorf("nama konektor, alamat email, dan host IMAP wajib diisi")
	}
	if err := validateEnvRefName(secretRef); err != nil {
		return nil, err
	}

	port := req.IMAPPort
	if port <= 0 {
		port = 993
	}
	folder := strings.TrimSpace(req.Folder)
	if folder == "" {
		folder = "INBOX"
	}
	pollSec := req.PollIntervalSec
	if pollSec < 15 {
		pollSec = 60
	}
	assignedCode := strings.TrimSpace(req.AssignedEmployeeCode)
	if assignedCode == "" {
		assignedCode = "EMP_EMAIL_RECEIVER"
	}

	keywords := normalizeStringList(req.SubjectKeywords)
	if len(keywords) == 0 {
		keywords = []string{"PO", "Purchase Order"}
	}
	senders := normalizeStringList(req.AllowedSenders)

	settings := EmailTriggerSettings{
		IMAPHost:             host,
		IMAPPort:             port,
		UseTLS:               req.UseTLS || port == 993,
		Folder:               folder,
		SubjectKeywords:      keywords,
		AllowedSenders:       senders,
		AutoCreatePO:         req.AutoCreatePO,
		AssignedEmployeeCode: assignedCode,
	}
	baseURL := fmt.Sprintf("imaps://%s:%d", host, port)
	if useGraph {
		settings.TenantID = tenantID
		settings.ClientID = clientIDApp
		settings.IMAPPort = 443
		settings.UseTLS = true
		baseURL = graphBaseURL + "/users/" + account
	}
	settingsRaw, _ := json.Marshal(settings)

	configID := req.ConfigID
	connID := req.ConnID

	if configID > 0 {
		if _, err := s.idempiere.PutModel(token, "adw_ai_intconfig", configID, map[string]interface{}{
			"Integration_Type":  intType,
			"Name":              truncateRunes(name, 120),
			"Base_URL":          truncateRunes(baseURL, 255),
			"Settings_JSON":     string(settingsRaw),
			"Poll_Interval_Sec": pollSec,
			"Is_Enabled":        req.IsEnabled,
		}); err != nil {
			return nil, translateIdempiereRESTError(err, "Pembaruan ADW_AI_IntConfig")
		}
	} else {
		slug := strings.ToUpper(generateUUIDv4()[:8])
		newCfgID, err := s.postAndExtractID(token, "adw_ai_intconfig", map[string]interface{}{
			"AD_Org_ID":         orgID,
			"IsActive":          true,
			"Config_Key":        "EMAIL_TRIGGER_" + slug,
			"Integration_Type":  intType,
			"Name":              truncateRunes(name, 120),
			"Base_URL":          truncateRunes(baseURL, 255),
			"Settings_JSON":     string(settingsRaw),
			"Poll_Interval_Sec": pollSec,
			"Timeout_Sec":       20,
			"Max_Retries":       2,
			"Is_Enabled":        req.IsEnabled,
		}, "Pembuatan ADW_AI_IntConfig email")
		if err != nil {
			return nil, err
		}
		configID = newCfgID
	}

	if connID > 0 {
		if _, err := s.idempiere.PutModel(token, "adw_ai_intconn", connID, map[string]interface{}{
			"ADW_AI_IntConfig_ID": configID,
			"Name":                truncateRunes(name, 120),
			"Auth_Type":           authType,
			"Account_Identifier":  truncateRunes(account, 150),
			"Secret_Env_Ref":      secretRef,
		}); err != nil {
			return nil, translateIdempiereRESTError(err, "Pembaruan ADW_AI_IntConn")
		}
	} else {
		slug := strings.ToUpper(generateUUIDv4()[:8])
		newConnID, err := s.postAndExtractID(token, "adw_ai_intconn", map[string]interface{}{
			"AD_Org_ID":           orgID,
			"IsActive":            true,
			"ADW_AI_IntConfig_ID": configID,
			"Connection_Code":     "MAILBOX_" + slug,
			"Name":                truncateRunes(name, 120),
			"Auth_Type":           authType,
			"Account_Identifier":  truncateRunes(account, 150),
			"Secret_Env_Ref":      secretRef,
			"Health_Status":       "DISCONNECTED",
		}, "Pembuatan ADW_AI_IntConn email")
		if err != nil {
			return nil, err
		}
		connID = newConnID
	}

	s.logAuditREST(
		token,
		orgID,
		userID,
		0,
		"CONFIG",
		"EMAIL_TRIGGER_SAVED",
		"ADW_AI_IntConn",
		strconv.Itoa(connID),
		"INFO",
		fmt.Sprintf("Akun email trigger %s (%s) disimpan ke iDempiere", account, intType),
	)

	list, err := s.ListEmailTriggers(ctx, clientID)
	if err == nil {
		for i := range list {
			if list[i].ConnID == connID {
				return &list[i], nil
			}
		}
	}

	dto := &EmailTriggerDTO{
		ConfigID:          configID,
		ConnID:            connID,
		IntegrationType:   intType,
		Name:              name,
		AccountIdentifier: account,
		AuthType:          authType,
		SecretEnvRef:      secretRef,
		BaseURL:           baseURL,
		PollIntervalSec:   pollSec,
		IsEnabled:         req.IsEnabled,
		HealthStatus:      "DISCONNECTED",
		Settings:          settings,
	}
	if sv, _ := resolveTriggerSecret(dto); sv != "" {
		dto.SecretConfigured = true
	}
	return dto, nil
}

func (s *Service) findEmailTriggerByConnID(ctx context.Context, clientID, connID int) (*EmailTriggerDTO, error) {
	list, err := s.ListEmailTriggers(ctx, clientID)
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].ConnID == connID {
			return &list[i], nil
		}
	}
	return nil, fmt.Errorf("konektor email #%d tidak ditemukan", connID)
}

func (s *Service) logEmailIntegrationREST(
	token string,
	orgID, connID int,
	operation string,
	endpoint string,
	durationMs int64,
	success bool,
	reqSummary, respSummary, errMsg string,
) {
	if strings.TrimSpace(token) == "" || s.idempiere == nil {
		return
	}
	httpMethod := "IMAP"
	if strings.HasPrefix(strings.ToLower(endpoint), "https://") {
		httpMethod = "GET"
	}
	payload := map[string]interface{}{
		"AD_Org_ID":             orgID,
		"IsActive":              true,
		"ADW_AI_IntConn_ID":     connID,
		"Direction":             "OUTBOUND",
		"Operation_Name":        operation,
		"Endpoint_Path":         truncateRunes(endpoint, 250),
		"HTTP_Method":           httpMethod,
		"Duration_Ms":           durationMs,
		"Is_Success":            success,
		"Request_Summary_JSON":  truncateRunes(reqSummary, 800),
		"Response_Summary_JSON": truncateRunes(respSummary, 800),
	}
	if errMsg != "" {
		payload["Error_Message"] = truncateRunes(errMsg, 600)
	}
	_, _ = s.idempiere.PostModel(token, "adw_ai_intlog", payload)
}

// TestEmailTrigger verifies Secret_Env_Ref and performs a real IMAP TLS handshake + EXAMINE folder probe.
func (s *Service) TestEmailTrigger(ctx context.Context, token string, clientID, orgID, connID int) (*EmailTestResultDTO, error) {
	trig, err := s.findEmailTriggerByConnID(ctx, clientID, connID)
	if err != nil {
		return nil, err
	}

	nowUTC := time.Now().UTC().Format("2006-01-02T15:04:05Z")
	secretVal, usedEnv := resolveTriggerSecret(trig)
	if secretVal == "" {
		envHint := fmt.Sprintf("%s=your_email_app_password", trig.SecretEnvRef)
		msg := fmt.Sprintf(
			"Environment variable %s belum diisi di backend/.env. Tambahkan baris tersebut lalu restart backend.",
			trig.SecretEnvRef,
		)
		if isGraphTrigger(trig) {
			envHint = fmt.Sprintf("%s='<client_secret_value>' (atau %s='<client_secret_value>')", trig.SecretEnvRef, GraphClientSecretFallbackEnv)
			msg = fmt.Sprintf(
				"Environment variable %s (atau %s) belum diisi di backend/.env. Tambahkan Client Secret Value dari Azure lalu restart backend.",
				trig.SecretEnvRef, GraphClientSecretFallbackEnv,
			)
		}
		_, _ = s.idempiere.PutModel(token, "adw_ai_intconn", trig.ConnID, map[string]interface{}{
			"Health_Status":   "DISCONNECTED",
			"Last_Checked_At": nowUTC,
			"Last_Error":      truncateRunes(msg, 400),
		})
		s.logEmailIntegrationREST(token, orgID, trig.ConnID, "TEST_EMAIL_CONNECTION", trig.BaseURL, 0, false, trig.AccountIdentifier, "", msg)
		return &EmailTestResultDTO{
			Success:      false,
			HealthStatus: "DISCONNECTED",
			Message:      msg,
			EnvHint:      envHint,
		}, nil
	}

	start := time.Now()
	inboxCount := 0
	var probeErr error
	failStatus := "DISCONNECTED"
	protoLabel := "IMAP TLS"
	if isGraphTrigger(trig) {
		protoLabel = "Microsoft Graph OAuth2"
		if shapeErr := validateGraphClientSecretShape(secretVal, usedEnv); shapeErr != nil {
			probeErr = shapeErr
		} else {
			inboxCount, probeErr = graphProbeMailbox(ctx, trig, secretVal, 20*time.Second)
		}
	} else {
		cli, dialErr := dialIMAPLogin(
			trig.Settings.IMAPHost,
			trig.Settings.IMAPPort,
			trig.AccountIdentifier,
			secretVal,
			20*time.Second,
		)
		if dialErr != nil {
			probeErr = dialErr
			if strings.Contains(dialErr.Error(), "Basic authentication is disabled") {
				probeErr = fmt.Errorf("%w — Microsoft 365 menonaktifkan Basic Auth IMAP. Ubah Provider ke 'Microsoft 365 (Graph OAuth2)' dan isi Tenant ID, Client ID, serta client secret App Registration", dialErr)
			}
		} else {
			inboxCount, probeErr = cli.examineFolder(trig.Settings.Folder)
			if probeErr != nil {
				failStatus = "DEGRADED"
			}
			cli.Close()
		}
	}
	latency := time.Since(start).Milliseconds()

	if probeErr != nil {
		errText := probeErr.Error()
		_, _ = s.idempiere.PutModel(token, "adw_ai_intconn", trig.ConnID, map[string]interface{}{
			"Health_Status":   failStatus,
			"Last_Checked_At": nowUTC,
			"Last_Error":      truncateRunes(errText, 500),
		})
		s.logEmailIntegrationREST(token, orgID, trig.ConnID, "TEST_EMAIL_CONNECTION", trig.BaseURL, latency, false, trig.AccountIdentifier, "", errText)
		return &EmailTestResultDTO{
			Success:      false,
			HealthStatus: failStatus,
			LatencyMs:    latency,
			Message:      errText,
		}, nil
	}

	okMsg := fmt.Sprintf("Koneksi %s ke %s berhasil (%d email di folder %s).", protoLabel, trig.AccountIdentifier, inboxCount, trig.Settings.Folder)
	_, _ = s.idempiere.PutModel(token, "adw_ai_intconn", trig.ConnID, map[string]interface{}{
		"Health_Status":   "HEALTHY",
		"Last_Checked_At": nowUTC,
		"Last_Error":      "",
	})
	s.logEmailIntegrationREST(token, orgID, trig.ConnID, "TEST_EMAIL_CONNECTION", trig.BaseURL, latency, true, trig.AccountIdentifier, okMsg, "")

	return &EmailTestResultDTO{
		Success:       true,
		HealthStatus:  "HEALTHY",
		LatencyMs:     latency,
		InboxMessages: inboxCount,
		Message:       okMsg,
	}, nil
}

// PollEmailTrigger inspects recent emails via IMAP TLS, creates ADW_CustomerPO for matching new PO emails, and creates EMP_PO_READER tasks.
func (s *Service) PollEmailTrigger(ctx context.Context, token string, clientID, orgID, connID int) (*EmailPollResultDTO, error) {
	trig, err := s.findEmailTriggerByConnID(ctx, clientID, connID)
	if err != nil {
		return nil, err
	}

	secretVal, usedEnv := resolveTriggerSecret(trig)
	if secretVal == "" {
		if isGraphTrigger(trig) {
			return nil, fmt.Errorf(
				"variabel %s (atau %s) belum diset di backend/.env sehingga inbox %s belum dapat dipindai",
				trig.SecretEnvRef, GraphClientSecretFallbackEnv, trig.AccountIdentifier,
			)
		}
		return nil, fmt.Errorf(
			"variabel %s belum diset di backend/.env sehingga inbox %s belum dapat dipindai",
			trig.SecretEnvRef, trig.AccountIdentifier,
		)
	}
	if isGraphTrigger(trig) {
		if shapeErr := validateGraphClientSecretShape(secretVal, usedEnv); shapeErr != nil {
			return nil, shapeErr
		}
	}

	receiverCode := trig.Settings.AssignedEmployeeCode
	if receiverCode == "" {
		receiverCode = "EMP_EMAIL_RECEIVER"
	}
	receiverEmp, receiverSrc, _ := s.GetEmployeeDetail(ctx, clientID, receiverCode)
	readerEmp, readerSrc, _ := s.GetEmployeeDetail(ctx, clientID, "EMP_PO_READER")

	if receiverEmp != nil && receiverSrc == "idempiere" {
		s.updateEmployeeStatusREST(token, receiverEmp.ID, StatusWorking)
		s.bus.Publish(StatusEvent{
			EventType:    "employee_status",
			ClientID:     clientID,
			EmployeeCode: receiverEmp.Value,
			Status:       StatusWorking,
			Message:      "Memeriksa inbox email PO (" + trig.AccountIdentifier + ")...",
			Timestamp:    time.Now(),
		})
	}

	start := time.Now()
	var headers []imapMessageHeader
	var dialErr, fetchErr error
	if isGraphTrigger(trig) {
		headers, dialErr = graphFetchRecentHeaders(ctx, trig, secretVal, 15, 25*time.Second)
	} else {
		cli, err := dialIMAPLogin(
			trig.Settings.IMAPHost,
			trig.Settings.IMAPPort,
			trig.AccountIdentifier,
			secretVal,
			25*time.Second,
		)
		if err != nil {
			dialErr = err
		} else {
			_, headers, fetchErr = cli.fetchRecentHeaders(trig.Settings.Folder, 15)
			cli.Close()
		}
	}
	nowUTC := time.Now().UTC().Format("2006-01-02T15:04:05Z")

	if dialErr != nil {
		latency := time.Since(start).Milliseconds()
		_, _ = s.idempiere.PutModel(token, "adw_ai_intconn", trig.ConnID, map[string]interface{}{
			"Health_Status":   "DISCONNECTED",
			"Last_Checked_At": nowUTC,
			"Last_Error":      truncateRunes(dialErr.Error(), 500),
		})
		s.logEmailIntegrationREST(token, orgID, trig.ConnID, "POLL_EMAIL_INBOX", trig.BaseURL, latency, false, trig.AccountIdentifier, "", dialErr.Error())
		if receiverEmp != nil && receiverSrc == "idempiere" {
			s.updateEmployeeStatusREST(token, receiverEmp.ID, StatusFailed)
			s.bus.Publish(StatusEvent{
				EventType:    "employee_status",
				ClientID:     clientID,
				EmployeeCode: receiverEmp.Value,
				Status:       StatusFailed,
				Message:      "Gagal memeriksa inbox: " + truncateRunes(dialErr.Error(), 70),
				Timestamp:    time.Now(),
			})
		}
		return nil, dialErr
	}

	if fetchErr != nil {
		latency := time.Since(start).Milliseconds()
		s.logEmailIntegrationREST(token, orgID, trig.ConnID, "POLL_EMAIL_INBOX", trig.BaseURL, latency, false, trig.AccountIdentifier, "", fetchErr.Error())
		if receiverEmp != nil && receiverSrc == "idempiere" {
			s.updateEmployeeStatusREST(token, receiverEmp.ID, StatusFailed)
		}
		return nil, fetchErr
	}

	sourceChannel := "IMAP"
	if trig.IntegrationType == "EMAIL_GMAIL" {
		sourceChannel = "GMAIL"
	} else if trig.IntegrationType == "EMAIL_OUTLOOK" {
		sourceChannel = "OUTLOOK"
	}

	res := &EmailPollResultDTO{
		Success:      true,
		ScannedCount: len(headers),
		Details:      make([]string, 0),
	}

	for _, hdr := range headers {
		if !matchesEmailTriggerFilters(hdr.Subject, hdr.FromRaw, trig.Settings) {
			continue
		}
		res.MatchedCount++

		msgNumID, msgHash := emailMessageFingerprint(hdr.MessageID)

		var dupCount int64
		_ = s.db.DB.WithContext(ctx).Raw(`
			SELECT COUNT(1) FROM adw_customerpo
			WHERE ad_client_id = ? AND (email_message_id = ? OR file_sha256 = ?)
		`, clientID, msgNumID, msgHash).Scan(&dupCount).Error
		if dupCount > 0 {
			res.SkippedDuplicates++
			continue
		}

		if !trig.Settings.AutoCreatePO {
			res.Details = append(res.Details, fmt.Sprintf("Cocok filter (auto-create off): %s", hdr.Subject))
			continue
		}

		poDocNo := fmt.Sprintf("CPO-%s-%s", time.Now().Format("20060102-150405"), strings.ToUpper(generateUUIDv4()[:4]))
		poID, poErr := s.postAndExtractID(token, "adw_customerpo", map[string]interface{}{
			"AD_Org_ID":         orgID,
			"IsActive":          true,
			"DocumentNo":        poDocNo,
			"Email_Message_ID":  msgNumID,
			"File_SHA256":       msgHash,
			"EMail_From":        truncateRunes(hdr.FromEmail, 250),
			"Email_Subject":     truncateRunes(hdr.Subject, 480),
			"Email_Received_At": hdr.Date.UTC().Format("2006-01-02T15:04:05Z"),
			"Source_Channel":    sourceChannel,
			"Customer_Name_Raw": truncateRunes(hdr.FromName, 250),
			"Workflow_Status":   "EMAIL_RECEIVED",
			"Validation_Status": "NEEDS_HUMAN_REVIEW",
			"Remarks":           truncateRunes("Message-ID: "+hdr.MessageID, 1000),
			"is_deleted":        false,
		}, "Pembuatan ADW_CustomerPO dari email")
		if poErr != nil {
			res.Details = append(res.Details, fmt.Sprintf("Gagal simpan PO '%s': %v", hdr.Subject, poErr))
			continue
		}
		res.CreatedPOs++
		res.Details = append(res.Details, fmt.Sprintf("PO Baru %s dari %s: %s", poDocNo, hdr.FromEmail, hdr.Subject))

		// Assign follow-up extraction task to Sinta (EMP_PO_READER)
		if readerEmp != nil && readerSrc == "idempiere" {
			taskDocNo := fmt.Sprintf("TSK-%s-%s", time.Now().Format("20060102-150405"), strings.ToUpper(generateUUIDv4()[:4]))
			_, tErr := s.postAndExtractID(token, "adw_ai_task", map[string]interface{}{
				"AD_Org_ID":          orgID,
				"IsActive":           true,
				"DocumentNo":         taskDocNo,
				"Title":              truncateRunes("Ekstrak PO Email: "+hdr.Subject, 200),
				"Description":        fmt.Sprintf("PO Customer terdeteksi dari email %s (Dokumen %s).", hdr.FromEmail, poDocNo),
				"Task_Type":          "PO_EXTRACT",
				"Workflow_Step":      "DOC_PROCESSING",
				"Priority":           20,
				"Status":             "QUEUED",
				"ADW_AI_Employee_ID": readerEmp.ID,
				"ADW_CustomerPO_ID":  poID,
				"Idempotency_Key":    "EMAIL_EXTRACT_" + generateUUIDv4(),
			}, "Pembuatan tugas ekstrak PO")
			if tErr == nil {
				res.CreatedTasks++
			}
		}
	}

	latency := time.Since(start).Milliseconds()
	res.Message = fmt.Sprintf(
		"Selesai memindai %d email terbaru (%d cocok filter PO): %d Customer PO baru dibuat, %d duplikat dilewati, %d task pembacaan dibuat.",
		res.ScannedCount, res.MatchedCount, res.CreatedPOs, res.SkippedDuplicates, res.CreatedTasks,
	)

	_, _ = s.idempiere.PutModel(token, "adw_ai_intconn", trig.ConnID, map[string]interface{}{
		"Health_Status":   "HEALTHY",
		"Last_Checked_At": nowUTC,
		"Last_Error":      "",
	})
	s.logEmailIntegrationREST(token, orgID, trig.ConnID, "POLL_EMAIL_INBOX", trig.BaseURL, latency, true, trig.AccountIdentifier, res.Message, "")

	if receiverEmp != nil && receiverSrc == "idempiere" {
		s.recordActionHistREST(token, orgID, receiverEmp.ID, StatusWorking, StatusAvailable, "EMAIL_POLL", "email.poll_inbox", res.Message, latency, true)
		s.updateEmployeeStatusREST(token, receiverEmp.ID, StatusAvailable)
		s.bus.Publish(StatusEvent{
			EventType:    "employee_status",
			ClientID:     clientID,
			EmployeeCode: receiverEmp.Value,
			Status:       StatusAvailable,
			Message:      truncateRunes(res.Message, 90),
			Timestamp:    time.Now(),
		})
	}

	return res, nil
}
