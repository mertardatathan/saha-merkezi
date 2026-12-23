using System.Net;
using System.Net.Mail;

namespace TurfManagement.Api.Services;

/// <summary>
/// Configurable SMTP email delivery service for registration verification codes.
/// Reads SAHAMERKEZI_SMTP_* environment variables first, falling back to appsettings Smtp:* section.
/// </summary>
public sealed class EmailService(
    IConfiguration configuration,
    IWebHostEnvironment env,
    ILogger<EmailService> logger)
{
    private string? GetSetting(string envKey, string configKey)
    {
        string? envVal = Environment.GetEnvironmentVariable(envKey);
        if (!string.IsNullOrWhiteSpace(envVal)) return envVal.Trim();
        string? cfgVal = configuration[configKey];
        return string.IsNullOrWhiteSpace(cfgVal) ? null : cfgVal.Trim();
    }

    public bool IsConfigured
    {
        get
        {
            string? host = GetSetting("SAHAMERKEZI_SMTP_HOST", "Smtp:Host");
            string? from = GetSetting("SAHAMERKEZI_SMTP_FROM", "Smtp:FromEmail")
                           ?? GetSetting("SAHAMERKEZI_SMTP_USER", "Smtp:Username");
            return !string.IsNullOrWhiteSpace(host) && !string.IsNullOrWhiteSpace(from);
        }
    }

    public Task<(bool Sent, string? DevPreviewCode, string? ErrorMessage)> SendRegistrationCodeAsync(
        string toEmail,
        string fullName,
        string code)
    {
        string safeName = WebUtility.HtmlEncode(fullName);
        return SendVerificationEmailCoreAsync(
            toEmail,
            fullName,
            code,
            $"Saha Merkezi — E-posta Doğrulama Kodunuz ({code})",
            "E-posta Doğrulama Kodunuz",
            $"Merhaba <strong>{safeName}</strong>, Saha Merkezi oyuncu hesabınızı oluşturmak için aşağıdaki 6 haneli doğrulama kodunu kullanın:",
            "Bu kod <strong>10 dakika</strong> boyunca geçerlidir. Eğer bu kaydı siz başlatmadıysanız bu e-postayı görmezden gelebilirsiniz.",
            "DEV EMAIL VERIFICATION");
    }

    public Task<(bool Sent, string? DevPreviewCode, string? ErrorMessage)> SendPasswordResetCodeAsync(
        string toEmail,
        string fullName,
        string code)
    {
        string safeName = WebUtility.HtmlEncode(fullName);
        return SendVerificationEmailCoreAsync(
            toEmail,
            fullName,
            code,
            $"Saha Merkezi — Şifre Sıfırlama Kodunuz ({code})",
            "Şifre Sıfırlama Kodunuz",
            $"Merhaba <strong>{safeName}</strong>, Saha Merkezi hesabınızın şifresini yenilemek için aşağıdaki 6 haneli kodu kullanın:",
            "Bu kod <strong>10 dakika</strong> boyunca geçerlidir. Şifre sıfırlama talebini siz oluşturmadıysanız bu e-postayı görmezden gelebilirsiniz; mevcut şifreniz değişmez.",
            "DEV PASSWORD RESET");
    }

    private async Task<(bool Sent, string? DevPreviewCode, string? ErrorMessage)> SendVerificationEmailCoreAsync(
        string toEmail,
        string fullName,
        string code,
        string subject,
        string heading,
        string introHtml,
        string footerNoteHtml,
        string devTag)
    {
        string? host = GetSetting("SAHAMERKEZI_SMTP_HOST", "Smtp:Host");
        string? username = GetSetting("SAHAMERKEZI_SMTP_USER", "Smtp:Username");
        string? password = GetSetting("SAHAMERKEZI_SMTP_PASS", "Smtp:Password");
        string? fromEmail = GetSetting("SAHAMERKEZI_SMTP_FROM", "Smtp:FromEmail") ?? username;
        string fromName = GetSetting("SAHAMERKEZI_SMTP_FROM_NAME", "Smtp:FromName") ?? "Saha Merkezi";

        int port = 587;
        string? portStr = GetSetting("SAHAMERKEZI_SMTP_PORT", "Smtp:Port");
        if (int.TryParse(portStr, out int parsedPort) && parsedPort is > 0 and <= 65535)
        {
            port = parsedPort;
        }

        bool enableSsl = true;
        string? sslStr = GetSetting("SAHAMERKEZI_SMTP_SSL", "Smtp:EnableSsl");
        if (bool.TryParse(sslStr, out bool parsedSsl))
        {
            enableSsl = parsedSsl;
        }

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(fromEmail))
        {
            if (env.IsDevelopment())
            {
                logger.LogInformation(
                    "[{Tag}] SMTP is not configured. To={Email} Code={Code}",
                    devTag,
                    toEmail,
                    code);
                return (true, code, null);
            }

            logger.LogError("SMTP configuration is missing in non-Development environment; email could not be sent to {Email}.", toEmail);
            return (false, null, "E-posta servisi henüz yapılandırılmadı. Lütfen yöneticiyle iletişime geçin.");
        }

        string safeHeading = WebUtility.HtmlEncode(heading);
        string safeCode = WebUtility.HtmlEncode(code);
        string htmlBody = $@"
<!DOCTYPE html>
<html lang=""tr"">
<body style=""margin:0;padding:24px;background:#f4f6f8;font-family:'Segoe UI',Arial,sans-serif;color:#1f2328;"">
  <div style=""max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #d0d7de;border-radius:12px;padding:28px;"">
    <div style=""font-size:18px;font-weight:700;color:#15803d;margin-bottom:8px;"">Saha Merkezi</div>
    <h2 style=""margin:0 0 12px;font-size:20px;color:#111827;"">{safeHeading}</h2>
    <p style=""margin:0 0 18px;font-size:14px;line-height:1.55;color:#4b5563;"">
      {introHtml}
    </p>
    <div style=""text-align:center;margin:20px 0;padding:16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;font-size:30px;font-weight:700;letter-spacing:8px;color:#15803d;"">
      {safeCode}
    </div>
    <p style=""margin:0;font-size:12px;color:#6b7280;"">
      {footerNoteHtml}
    </p>
  </div>
</body>
</html>";

        try
        {
            using var message = new MailMessage
            {
                From = new MailAddress(fromEmail, fromName),
                Subject = subject,
                Body = htmlBody,
                IsBodyHtml = true
            };
            message.To.Add(new MailAddress(toEmail, fullName));

            using var client = new SmtpClient(host, port)
            {
                DeliveryMethod = SmtpDeliveryMethod.Network,
                EnableSsl = enableSsl,
                Timeout = 15000,
                UseDefaultCredentials = false
            };

            if (!string.IsNullOrWhiteSpace(username) && !string.IsNullOrWhiteSpace(password))
            {
                client.Credentials = new NetworkCredential(username, password);
            }

            await client.SendMailAsync(message);
            logger.LogInformation("Email ({Tag}) delivered to {Email} via {Host}:{Port}.", devTag, toEmail, host, port);
            return (true, null, null);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to send email ({Tag}) to {Email} via {Host}:{Port}.", devTag, toEmail, host, port);
            return (false, null, "Doğrulama e-postası gönderilemedi. Lütfen e-posta adresinizi veya sunucu SMTP ayarlarını kontrol edin.");
        }
    }
}
