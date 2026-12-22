package security

import (
	"bytes"
	"fmt"
	"net/http"
	"path/filepath"
	"strings"
)

var scannerDangerousExtensions = map[string]bool{
	".php": true, ".php3": true, ".php4": true, ".php5": true, ".phtml": true, ".phar": true,
	".jsp": true, ".jspx": true, ".asp": true, ".aspx": true, ".ashx": true, ".asmx": true,
	".cgi": true, ".pl": true, ".py": true, ".rb": true, ".sh": true, ".bash": true, ".zsh": true,
	".exe": true, ".dll": true, ".so": true, ".dylib": true, ".bat": true, ".cmd": true,
	".com": true, ".msi": true, ".ps1": true, ".vbs": true, ".vbe": true, ".wsf": true,
	".jar": true, ".war": true, ".ear": true, ".class": true, ".elf": true, ".bin": true,
	".html": true, ".htm": true, ".xhtml": true, ".svg": true, ".js": true, ".mjs": true,
	".hta": true, ".scr": true, ".pif": true, ".htaccess": true,
}

var allowedAttachmentExts = map[string]bool{
	".pdf": true, ".jpg": true, ".jpeg": true, ".png": true, ".webp": true, ".gif": true,
	".xlsx": true, ".xls": true, ".csv": true, ".doc": true, ".docx": true, ".txt": true,
}

var allowedChatImageExts = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".webp": true, ".gif": true,
}

var suspiciousSignatures = [][]byte{
	[]byte("<?php"),
	[]byte("<?="),
	[]byte("<script"),
	[]byte("javascript:"),
	[]byte("shell_exec("),
	[]byte("base64_decode("),
	[]byte("passthru("),
	[]byte("proc_open("),
	[]byte("popen("),
	[]byte("runtime.getruntime("),
	[]byte("cmd.exe"),
	[]byte("/bin/sh"),
	[]byte("/bin/bash"),
	[]byte("powershell"),
	[]byte("wscript.shell"),
}

var pdfDangerousActions = [][]byte{
	[]byte("/javascript"),
	[]byte("/launch"),
	[]byte("/openaction"),
}

// ValidateUploadedFile performs multi-layer cybersecurity inspection on uploaded files:
// 1. Filename sanitization & double-extension check (e.g., shell.php.pdf)
// 2. Strict extension allowlist check
// 3. Binary magic-bytes verification & executable header rejection (PE/ELF/Mach-O/Shebang)
// 4. Embedded backdoor / webshell / malicious PDF action signature scan
func ValidateUploadedFile(fileName string, data []byte, imageOnly bool) error {
	if strings.TrimSpace(fileName) == "" {
		return fmt.Errorf("security check failed: empty filename")
	}
	if strings.ContainsRune(fileName, '\x00') || strings.Contains(fileName, "..") {
		return fmt.Errorf("security check failed: invalid characters in filename")
	}

	base := filepath.Base(fileName)
	lowerBase := strings.ToLower(base)

	parts := strings.Split(lowerBase, ".")
	if len(parts) < 2 {
		return fmt.Errorf("security check failed: file must have a valid extension")
	}
	for i := 1; i < len(parts); i++ {
		ext := "." + parts[i]
		if scannerDangerousExtensions[ext] {
			return fmt.Errorf("security check failed: forbidden file extension (%s) detected", ext)
		}
	}

	finalExt := "." + parts[len(parts)-1]
	if imageOnly {
		if !allowedChatImageExts[finalExt] {
			return fmt.Errorf("security check failed: only image files (JPG, PNG, WEBP, GIF) are allowed in chat")
		}
	} else {
		if !allowedAttachmentExts[finalExt] {
			return fmt.Errorf("security check failed: file type %s is not permitted", finalExt)
		}
	}

	if len(data) == 0 {
		return fmt.Errorf("security check failed: empty file is not allowed")
	}

	if hasExecutableMagic(data) {
		return fmt.Errorf("security check failed: executable or script binary detected")
	}

	if err := scannerVerifyMagicBytes(finalExt, data); err != nil {
		return err
	}

	lowerData := bytes.ToLower(data)
	for _, sig := range suspiciousSignatures {
		if bytes.Contains(lowerData, sig) {
			return fmt.Errorf("security check failed: suspicious embedded code signature detected")
		}
	}

	if finalExt == ".pdf" {
		for _, act := range pdfDangerousActions {
			if bytes.Contains(lowerData, act) {
				return fmt.Errorf("security check failed: PDF contains active script or launch action (%s)", string(act))
			}
		}
	}

	return nil
}

func hasExecutableMagic(data []byte) bool {
	if len(data) >= 2 && data[0] == 'M' && data[1] == 'Z' {
		return true
	}
	if len(data) >= 4 && data[0] == 0x7f && data[1] == 'E' && data[2] == 'L' && data[3] == 'F' {
		return true
	}
	if len(data) >= 4 && ((data[0] == 0xca && data[1] == 0xfe && data[2] == 0xba && data[3] == 0xbe) ||
		(data[0] == 0xcf && data[1] == 0xfa && data[2] == 0xed && data[3] == 0xfe)) {
		return true
	}
	if len(data) >= 2 && data[0] == '#' && data[1] == '!' {
		return true
	}
	return false
}

func scannerVerifyMagicBytes(ext string, data []byte) error {
	switch ext {
	case ".pdf":
		if !bytes.HasPrefix(data, []byte("%PDF-")) {
			return fmt.Errorf("security check failed: file content does not match PDF format")
		}
	case ".png":
		if len(data) < 8 || !bytes.HasPrefix(data, []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}) {
			return fmt.Errorf("security check failed: file content does not match PNG format")
		}
	case ".jpg", ".jpeg":
		if len(data) < 3 || data[0] != 0xFF || data[1] != 0xD8 || data[2] != 0xFF {
			return fmt.Errorf("security check failed: file content does not match JPEG format")
		}
	case ".gif":
		if !bytes.HasPrefix(data, []byte("GIF87a")) && !bytes.HasPrefix(data, []byte("GIF89a")) {
			return fmt.Errorf("security check failed: file content does not match GIF format")
		}
	case ".webp":
		if len(data) < 12 || !bytes.HasPrefix(data, []byte("RIFF")) || !bytes.Equal(data[8:12], []byte("WEBP")) {
			return fmt.Errorf("security check failed: file content does not match WEBP format")
		}
	case ".xlsx", ".docx":
		if len(data) < 4 || !bytes.HasPrefix(data, []byte{'P', 'K', 0x03, 0x04}) {
			return fmt.Errorf("security check failed: file content does not match Office OpenXML format")
		}
	case ".xls", ".doc":
		if len(data) < 4 || !bytes.HasPrefix(data, []byte{0xD0, 0xCF, 0x11, 0xE0}) {
			return fmt.Errorf("security check failed: file content does not match legacy Office format")
		}
	case ".txt", ".csv":
		ct := http.DetectContentType(data)
		if !strings.HasPrefix(ct, "text/") && ct != "application/octet-stream" {
			return fmt.Errorf("security check failed: file content does not match plain text/CSV")
		}
	}
	return nil
}
