package email

import (
	"fmt"
	"html"
	"net/url"
)

type emailContent struct {
	Subject string
	HTML    string
}

// baseLayout wraps email body content in a responsive, table-based HTML layout
// compatible with all major email clients (Gmail, Outlook, Apple Mail, Yahoo).
//
// title is HTML-escaped internally. body MUST be trusted HTML constructed from
// hardcoded template strings — never pass user-controlled content as body directly.
func baseLayout(title, body string) string {
	safeTitle := html.EscapeString(title)
	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<meta http-equiv="X-UA-Compatible" content="IE=edge"/>
<title>%s</title>
<style type="text/css">
body,table,td,a{-webkit-text-size-adjust:100%%;-ms-text-size-adjust:100%%}
table,td{mso-table-lspace:0;mso-table-rspace:0}
img{-ms-interpolation-mode:bicubic;border:0;height:auto;line-height:100%%;outline:none;text-decoration:none}
body{margin:0;padding:0;width:100%%!important;height:100%%!important}
</style>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif">

<!-- Outer wrapper -->
<table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f4f5">
<tr><td align="center" style="padding:32px 16px">

<!-- Container 600px -->
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%%">

<!-- Header -->
<tr>
<td style="background-color:#1e293b;padding:24px 32px;border-radius:12px 12px 0 0">
<table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0">
<tr>
<td style="font-size:22px;font-weight:700;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;letter-spacing:-0.5px">
Cursopus
</td>
</tr>
</table>
</td>
</tr>

<!-- Accent bar -->
<tr>
<td style="background-color:#2563eb;height:4px;font-size:0;line-height:0">&nbsp;</td>
</tr>

<!-- Body -->
<tr>
<td style="background-color:#ffffff;padding:40px 32px">
%s
</td>
</tr>

<!-- Footer -->
<tr>
<td style="background-color:#f9fafb;padding:24px 32px;border-radius:0 0 12px 12px;border-top:1px solid #e5e7eb">
<table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0">
<tr>
<td style="font-size:13px;color:#9ca3af;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:20px;text-align:center">
&copy; 2026 Cursopus. All rights reserved.<br/>
This is an automated message. Please do not reply directly to this email.
</td>
</tr>
</table>
</td>
</tr>

</table>
<!-- /Container -->

</td></tr>
</table>
<!-- /Outer wrapper -->

</body>
</html>`, safeTitle, body)
}

// codeBlockHTML returns a large, monospaced code block for email templates.
func codeBlockHTML(code string) string {
	return fmt.Sprintf(`<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:28px 0" width="100%%">
<tr>
<td align="center">
<div style="display:inline-block;padding:16px 32px;font-size:32px;font-weight:700;letter-spacing:8px;font-family:'Courier New',Courier,monospace;color:#1e293b;background-color:#f1f5f9;border:2px dashed #cbd5e1;border-radius:8px">
%s
</div>
</td>
</tr>
</table>`, html.EscapeString(code))
}

// Ukrainian arrives under two tags: the interface now stores the BCP 47 "uk",
// and accounts registered before that carry the app's older "ua". Both mean the
// same language, and matching only one would send half of them English.
func verificationEmail(code, locale string) emailContent {
	switch locale {
	case "ru":
		return emailContent{
			Subject: "Подтверждение email — Cursopus",
			HTML: baseLayout("Подтверждение email", fmt.Sprintf(
				`<h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#1e293b">Подтвердите ваш email</h1>
<p style="margin:0 0 8px;font-size:16px;color:#475569;line-height:26px">Введите этот код в приложении, чтобы подтвердить ваш email:</p>
%s
<p style="margin:0;font-size:14px;color:#94a3b8;line-height:22px">Код действителен 10 минут. Если вы не регистрировались на Cursopus, проигнорируйте это письмо.</p>`,
				codeBlockHTML(code),
			)),
		}
	case "ua", "uk":
		return emailContent{
			Subject: "Підтвердження email — Cursopus",
			HTML: baseLayout("Підтвердження email", fmt.Sprintf(
				`<h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#1e293b">Підтвердіть ваш email</h1>
<p style="margin:0 0 8px;font-size:16px;color:#475569;line-height:26px">Введіть цей код у додатку, щоб підтвердити ваш email:</p>
%s
<p style="margin:0;font-size:14px;color:#94a3b8;line-height:22px">Код дійсний 10 хвилин. Якщо ви не реєструвалися на Cursopus, проігноруйте цей лист.</p>`,
				codeBlockHTML(code),
			)),
		}
	default:
		return emailContent{
			Subject: "Verify your email — Cursopus",
			HTML: baseLayout("Verify your email", fmt.Sprintf(
				`<h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#1e293b">Verify your email</h1>
<p style="margin:0 0 8px;font-size:16px;color:#475569;line-height:26px">Enter this code in the app to verify your email address:</p>
%s
<p style="margin:0;font-size:14px;color:#94a3b8;line-height:22px">This code expires in 10 minutes. If you didn't sign up for Cursopus, please ignore this email.</p>`,
				codeBlockHTML(code),
			)),
		}
	}
}

// resetPasswordPath is the SPA route that completes a reset. It takes both
// halves of the credential from the query string and renders a "broken link"
// page without either — see fe/src/pages/ResetPassword.tsx.
const resetPasswordPath = "reset-password"

// resetPasswordURL builds the deep link the reset email's button points at, or
// "" when there is nothing trustworthy to point it at.
//
// The email used to carry only the code, so the one thing the customer had in
// front of them could not be followed: they had to find the app themselves,
// open the forgot-password screen and retype six digits from another window.
//
// Assembled with net/url rather than by formatting a string. The address is
// the customer's own input, and pasting it into a query would let an "@" or an
// "&" in it rewrite the rest of the link — `Values.Encode` percent-encodes it
// instead. Anything about the base URL this cannot vouch for — a relative
// path, a scheme that is not http(s), no host, an unparseable value — produces
// no link at all rather than a guess, and the email falls back to the code on
// its own.
func resetPasswordURL(baseURL, email, code string) string {
	if baseURL == "" || email == "" || code == "" {
		return ""
	}
	base, err := url.Parse(baseURL)
	if err != nil || base.Host == "" {
		return ""
	}
	if base.Scheme != "https" && base.Scheme != "http" {
		return ""
	}

	link := base.JoinPath(resetPasswordPath)
	// Replaced, not merged: a stray query or fragment on the configured origin
	// must not survive into a link whose whole meaning is its query string.
	link.RawQuery = url.Values{"email": {email}, "code": {code}}.Encode()
	link.Fragment = ""
	return link.String()
}

// resetButtonHTML renders the "Reset password" button, or nothing at all when
// there is no link to put behind it.
//
// The href is HTML-escaped even though `resetPasswordURL` already
// percent-encoded it: `&` between the two query parameters is a character
// reference to an HTML parser, and an unescaped one truncates the link at the
// first parameter in some mail clients — arriving without the code.
func resetButtonHTML(link, label string) string {
	if link == "" {
		return ""
	}
	return fmt.Sprintf(
		`<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px"><tr><td style="border-radius:8px;background-color:#2563eb"><a href="%s" style="display:inline-block;padding:12px 28px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">%s</a></td></tr></table>`,
		html.EscapeString(link), html.EscapeString(label),
	)
}

// Both Ukrainian tags, for the reason given on verificationEmail.
//
// `resetLink` is optional: without a trustworthy public origin configured the
// button is left out and the code stands on its own, which is what this email
// has always been able to fall back to.
func passwordResetEmail(code, locale, resetLink string) emailContent {
	switch locale {
	case "ru":
		return emailContent{
			Subject: "Сброс пароля — Cursopus",
			HTML: baseLayout("Сброс пароля", fmt.Sprintf(
				`<h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#1e293b">Сброс пароля</h1>
<p style="margin:0 0 8px;font-size:16px;color:#475569;line-height:26px">Нажмите кнопку, чтобы задать новый пароль, или введите этот код в приложении:</p>
%s
%s
<p style="margin:0 0 16px;font-size:14px;color:#475569;line-height:22px">После сброса пароля сеансы на всех устройствах завершатся в течение 15 минут. Мы отзовём API-токены и отключим MCP-клиенты. Создайте новые токены и заново подключите ИИ-ассистентов.</p>
<p style="margin:0;font-size:14px;color:#94a3b8;line-height:22px">Код действителен 10 минут. Если вы не запрашивали сброс пароля, проигнорируйте это письмо.</p>`,
				resetButtonHTML(resetLink, "Задать новый пароль"),
				codeBlockHTML(code),
			)),
		}
	case "ua", "uk":
		return emailContent{
			Subject: "Скидання пароля — Cursopus",
			HTML: baseLayout("Скидання пароля", fmt.Sprintf(
				`<h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#1e293b">Скидання пароля</h1>
<p style="margin:0 0 8px;font-size:16px;color:#475569;line-height:26px">Натисніть кнопку, щоб задати новий пароль, або введіть цей код у додатку:</p>
%s
%s
<p style="margin:0 0 16px;font-size:14px;color:#475569;line-height:22px">Після скидання пароля сеанси на всіх пристроях завершаться протягом 15 хвилин. Ми відкличемо API-токени й відключимо MCP-клієнти. Створіть нові токени й повторно підключіть ШІ-асистентів.</p>
<p style="margin:0;font-size:14px;color:#94a3b8;line-height:22px">Код дійсний 10 хвилин. Якщо ви не запитували скидання пароля, проігноруйте цей лист.</p>`,
				resetButtonHTML(resetLink, "Задати новий пароль"),
				codeBlockHTML(code),
			)),
		}
	default:
		return emailContent{
			Subject: "Reset your password — Cursopus",
			HTML: baseLayout("Reset your password", fmt.Sprintf(
				`<h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#1e293b">Reset your password</h1>
<p style="margin:0 0 8px;font-size:16px;color:#475569;line-height:26px">Use the button to set a new password, or enter this code in the app:</p>
%s
%s
<p style="margin:0 0 16px;font-size:14px;color:#475569;line-height:22px">Resetting your password signs you out on all devices within 15 minutes, revokes your API tokens and disconnects your MCP clients. Create new tokens and reconnect your AI assistants to use them again.</p>
<p style="margin:0;font-size:14px;color:#94a3b8;line-height:22px">This code expires in 10 minutes. If you didn't request a password reset, please ignore this email.</p>`,
				resetButtonHTML(resetLink, "Set a new password"),
				codeBlockHTML(code),
			)),
		}
	}
}
