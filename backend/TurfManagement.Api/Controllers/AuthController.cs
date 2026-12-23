using System.Diagnostics;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Data.SqlClient;
using TurfManagement.Api.Data;
using TurfManagement.Api.Models;
using TurfManagement.Api.Security;
using TurfManagement.Api.Services;

namespace TurfManagement.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class AuthController(SqlDbExecutor db, EmailService emailService) : ControllerBase
{
    private static bool IsValidEmail(string email)
    {
        if (string.IsNullOrWhiteSpace(email) || email.Length > 120) return false;
        if (!MailAddress.TryCreate(email, out var addr)) return false;
        return string.Equals(addr.Address, email, StringComparison.OrdinalIgnoreCase) && addr.Host.Contains('.');
    }

    private static string ComputeCodeHashHex(string emailLower, string code)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{emailLower}:{code}")));

    private static string ComputeResetCodeHashHex(string emailLower, string code)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"reset:{emailLower}:{code}")));

    private static string MaskEmail(string email)
    {
        int at = email.IndexOf('@');
        if (at <= 0) return "***";
        string local = email[..at];
        string domain = email[at..];
        if (local.Length <= 2) return $"{local[0]}***{domain}";
        return $"{local[0]}***{local[^1]}{domain}";
    }

    private static bool TryValidateRegistrationFields(
        string? fullName,
        string? username,
        string? email,
        string? phoneNumber,
        string? password,
        out (string FullName, string Username, string Email, string EmailLower, string Phone) cleaned,
        out string error)
    {
        cleaned = default;
        if (string.IsNullOrWhiteSpace(fullName) || string.IsNullOrWhiteSpace(username) ||
            string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(phoneNumber) ||
            string.IsNullOrWhiteSpace(password))
        {
            error = "Ad Soyad, Kullanıcı Adı, E-posta, Telefon ve Şifre zorunludur.";
            return false;
        }

        string fullNameTrim = fullName.Trim();
        if (fullNameTrim.Length is < 2 or > 100)
        {
            error = "Ad Soyad 2 ile 100 karakter arasında olmalıdır.";
            return false;
        }

        if (!UsernameHelper.TryNormalize(username, out string usernameNorm, out string usernameErr))
        {
            error = usernameErr;
            return false;
        }

        string emailTrim = email.Trim();
        if (!IsValidEmail(emailTrim))
        {
            error = "Lütfen geçerli bir e-posta adresi girin.";
            return false;
        }

        string phoneTrim = phoneNumber.Trim();
        int phoneDigits = phoneTrim.Count(char.IsDigit);
        if (phoneTrim.Length > 20 || phoneDigits is < 10 or > 15)
        {
            error = "Lütfen geçerli bir telefon numarası girin (10–15 rakam).";
            return false;
        }

        if (password.Length is < 6 or > 128)
        {
            error = "Şifre 6 ile 128 karakter arasında olmalıdır.";
            return false;
        }

        cleaned = (fullNameTrim, usernameNorm, emailTrim, emailTrim.ToLowerInvariant(), phoneTrim);
        error = string.Empty;
        return true;
    }

    [EnableRateLimiting("auth-limit")]
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Identifier) || string.IsNullOrWhiteSpace(req.Password))
        {
            return BadRequest(new { error = "E-posta/kullanıcı adı ve şifre alanları zorunludur." });
        }

        string idTrim = req.Identifier.Trim();
        string unameClean = UsernameHelper.NormalizeCandidate(idTrim);
        const string sql = @"
SELECT TOP (1)
    u.user_id,
    u.full_name,
    u.username,
    u.email,
    u.phone_number,
    u.password_hash,
    u.role,
    u.is_active,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    ISNULL(pp.preferred_foot, 'Right') AS preferred_foot,
    ISNULL(pp.district, N'Buca') AS district,
    ISNULL(pp.overall_rating, 70) AS overall_rating,
    ISNULL(pp.reliability_score, 100) AS reliability_score,
    pp.avatar_url,
    ISNULL(pp.card_position, ISNULL(pp.preferred_position, 'MID')) AS card_position,
    ISNULL(pp.pace_rating, 70) AS pace_rating,
    ISNULL(pp.shooting_rating, 70) AS shooting_rating,
    ISNULL(pp.passing_rating, 70) AS passing_rating,
    ISNULL(pp.dribbling_rating, 70) AS dribbling_rating,
    ISNULL(pp.defending_rating, 70) AS defending_rating,
    ISNULL(pp.physical_rating, 70) AS physical_rating
FROM dbo.Users u
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = u.user_id
WHERE LOWER(u.email) = LOWER(@id)
   OR u.phone_number = @id
   OR LOWER(u.username) = LOWER(@uname);";

        var rows = await db.QueryAsync(
            "AUTH-LOGIN",
            sql,
            r =>
            {
                byte pace = r.GetByte(15);
                byte shooting = r.GetByte(16);
                byte passing = r.GetByte(17);
                byte dribbling = r.GetByte(18);
                byte defending = r.GetByte(19);
                byte physical = r.GetByte(20);
                byte overall = r.GetByte(11);
                int selfBase = UsernameHelper.ComputeSelfBaseOvr(pace, shooting, passing, dribbling, defending, physical);
                int ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase);

                return new
                {
                    userId = r.GetInt32(0),
                    fullName = r.GetString(1),
                    username = r.GetString(2),
                    email = r.GetString(3),
                    phoneNumber = r.GetString(4),
                    passwordHash = r.GetString(5),
                    role = r.GetString(6),
                    isActive = r.GetBoolean(7),
                    preferredPosition = r.GetString(8),
                    preferredFoot = r.GetString(9),
                    district = r.GetString(10),
                    overallRating = overall,
                    selfBaseOvr = selfBase,
                    ovrDelta,
                    reliabilityScore = r.GetByte(12),
                    avatarUrl = r.IsDBNull(13) ? null : r.GetString(13),
                    cardPosition = r.GetString(14)
                };
            },
            [new SqlParameter("@id", idTrim), new SqlParameter("@uname", unameClean)]);

        var account = rows.FirstOrDefault();
        if (account is null || !account.isActive || !PasswordHasher.VerifyPassword(req.Password, account.passwordHash))
        {
            return Unauthorized(new { error = "E-posta/kullanıcı adı veya şifre hatalı." });
        }

        string token = TokenService.CreateToken(account.userId, account.role);
        return Ok(new
        {
            token,
            user = new
            {
                account.userId,
                playerId = account.userId,
                account.fullName,
                account.username,
                account.email,
                account.phoneNumber,
                account.role,
                account.preferredPosition,
                account.preferredFoot,
                account.district,
                account.overallRating,
                account.selfBaseOvr,
                account.ovrDelta,
                account.reliabilityScore,
                account.avatarUrl,
                account.cardPosition
            }
        });
    }

    [EnableRateLimiting("auth-limit")]
    [HttpPost("register/send-code")]
    public async Task<IActionResult> SendRegistrationCode([FromBody] SendRegisterCodeRequest req)
    {
        if (!TryValidateRegistrationFields(req.FullName, req.Username, req.Email, req.PhoneNumber, req.Password, out var cleaned, out string fieldErr))
        {
            return BadRequest(new { error = fieldErr });
        }

        const string dupCheckSql = @"
SELECT TOP (1)
    CASE
        WHEN LOWER(email) = LOWER(@email) THEN 'email'
        WHEN LOWER(username) = LOWER(@username) THEN 'username'
        ELSE 'phone'
    END AS dup_kind
FROM dbo.Users
WHERE LOWER(email) = LOWER(@email)
   OR LOWER(username) = LOWER(@username)
   OR phone_number = @phone;";

        var dups = await db.QueryAsync(
            "AUTH-REG-DUPCHK",
            dupCheckSql,
            r => r.GetString(0),
            [
                new SqlParameter("@email", cleaned.Email),
                new SqlParameter("@username", cleaned.Username),
                new SqlParameter("@phone", cleaned.Phone)
            ],
            logToDb: false);

        if (dups.Count > 0)
        {
            string dupMsg = dups[0] switch
            {
                "username" => "Bu kullanıcı adı zaten alınmış. Lütfen farklı bir kullanıcı adı seçin.",
                "email" => "Bu e-posta adresi zaten kayıtlı.",
                _ => "Bu telefon numarası zaten kayıtlı."
            };
            return Conflict(new { error = dupMsg });
        }

        const string cooldownSql = @"
SELECT TOP (1) DATEDIFF(SECOND, created_at, SYSDATETIME()) AS age_sec
FROM dbo.Email_Verification_Codes
WHERE LOWER(email) = LOWER(@email)
  AND is_used = 0
  AND expires_at > SYSDATETIME()
ORDER BY verification_id DESC;";

        var recent = await db.QueryAsync(
            "AUTH-OTP-CD",
            cooldownSql,
            r => r.GetInt32(0),
            [new SqlParameter("@email", cleaned.Email)],
            logToDb: false);

        if (recent.Count > 0 && recent[0] < 45)
        {
            int waitSec = Math.Max(1, 45 - recent[0]);
            return StatusCode(429, new { error = $"Yeni doğrulama kodu istemek için lütfen {waitSec} saniye bekleyin." });
        }

        string code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString("D6");
        string codeHash = ComputeCodeHashHex(cleaned.EmailLower, code);

        const string insertCodeSql = @"
DELETE FROM dbo.Email_Verification_Codes
WHERE created_at < DATEADD(HOUR, -24, SYSDATETIME());

UPDATE dbo.Email_Verification_Codes
SET is_used = 1
WHERE LOWER(email) = LOWER(@email) AND is_used = 0;

INSERT INTO dbo.Email_Verification_Codes (email, code_hash, expires_at)
OUTPUT INSERTED.verification_id
VALUES (@email, @codeHash, DATEADD(MINUTE, 10, SYSDATETIME()));";

        int verificationId = await db.ExecuteScalarAsync<int>(
            "AUTH-OTP-ISSUE",
            insertCodeSql,
            [new SqlParameter("@email", cleaned.Email), new SqlParameter("@codeHash", codeHash)]);

        var (sent, devCode, errMsg) = await emailService.SendRegistrationCodeAsync(cleaned.Email, cleaned.FullName, code);
        if (!sent)
        {
            await db.ExecuteNonQueryAsync(
                "AUTH-OTP-FAIL",
                "UPDATE dbo.Email_Verification_Codes SET is_used = 1 WHERE verification_id = @vid;",
                [new SqlParameter("@vid", verificationId)]);
            return StatusCode(503, new { error = errMsg ?? "Doğrulama e-postası gönderilemedi." });
        }

        return Ok(new
        {
            message = "6 haneli doğrulama kodu e-posta adresinize gönderildi.",
            expiresInSeconds = 600,
            cooldownSeconds = 45,
            devPreviewCode = devCode
        });
    }

    [EnableRateLimiting("auth-limit")]
    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterPlayerRequest req)
    {
        if (!TryValidateRegistrationFields(req.FullName, req.Username, req.Email, req.PhoneNumber, req.Password, out var cleaned, out string fieldErr))
        {
            return BadRequest(new { error = fieldErr });
        }

        string codeTrim = (req.VerificationCode ?? string.Empty).Trim();
        if (!Regex.IsMatch(codeTrim, "^[0-9]{6}$"))
        {
            return BadRequest(new { error = "Lütfen e-postanıza gelen 6 haneli doğrulama kodunu girin." });
        }

        const string fetchOtpSql = @"
SELECT TOP (1) verification_id, code_hash, attempt_count, expires_at
FROM dbo.Email_Verification_Codes
WHERE LOWER(email) = LOWER(@email)
  AND is_used = 0
ORDER BY verification_id DESC;";

        var otpRows = await db.QueryAsync(
            "AUTH-OTP-CHK",
            fetchOtpSql,
            r => new
            {
                verificationId = r.GetInt32(0),
                codeHash = r.GetString(1),
                attemptCount = r.GetByte(2),
                expiresAt = r.GetDateTime(3)
            },
            [new SqlParameter("@email", cleaned.Email)],
            logToDb: false);

        var otp = otpRows.FirstOrDefault();
        if (otp is null || otp.expiresAt <= DateTime.Now)
        {
            return BadRequest(new { error = "Doğrulama kodunun süresi dolmuş veya geçersiz. Lütfen yeni kod isteyin." });
        }

        if (otp.attemptCount >= 5)
        {
            await db.ExecuteNonQueryAsync(
                "AUTH-OTP-LOCK",
                "UPDATE dbo.Email_Verification_Codes SET is_used = 1 WHERE verification_id = @vid;",
                [new SqlParameter("@vid", otp.verificationId)]);
            return BadRequest(new { error = "Çok fazla hatalı kod girdiniz. Lütfen yeni bir doğrulama kodu isteyin." });
        }

        string expectedHash = ComputeCodeHashHex(cleaned.EmailLower, codeTrim);
        byte[] a = Encoding.UTF8.GetBytes(otp.codeHash.Trim().ToUpperInvariant());
        byte[] b = Encoding.UTF8.GetBytes(expectedHash.ToUpperInvariant());
        if (a.Length != b.Length || !CryptographicOperations.FixedTimeEquals(a, b))
        {
            await db.ExecuteNonQueryAsync(
                "AUTH-OTP-MISS",
                "UPDATE dbo.Email_Verification_Codes SET attempt_count = attempt_count + 1 WHERE verification_id = @vid;",
                [new SqlParameter("@vid", otp.verificationId)]);
            return BadRequest(new { error = "Girdiğiniz 6 haneli doğrulama kodu hatalı." });
        }

        string prefPos = req.PreferredPosition is "GK" or "DEF" or "MID" or "FWD" ? req.PreferredPosition : "MID";
        string prefFoot = req.PreferredFoot is "Right" or "Left" or "Both" ? req.PreferredFoot : "Right";
        string districtVal = string.IsNullOrWhiteSpace(req.District) ? "Buca" : req.District.Trim();
        string cardNameVal = cleaned.FullName.Length > 30 ? cleaned.FullName[..30].ToUpperInvariant() : cleaned.FullName.ToUpperInvariant();
        string passwordHash = PasswordHasher.HashPassword(req.Password);

        const string consumeOtpSql = @"
UPDATE dbo.Email_Verification_Codes
SET is_used = 1
WHERE verification_id = @vid AND is_used = 0;";

        const string insertUserSql = @"
INSERT INTO dbo.Users (full_name, username, email, phone_number, password_hash, role, is_active, is_email_verified)
OUTPUT INSERTED.user_id
VALUES (@full_name, @username, @email, @phone_number, @password_hash, 'Player', 1, 1);";

        const string insertProfileSql = @"
INSERT INTO dbo.Player_Profiles
    (player_id, preferred_position, secondary_position, preferred_foot, birth_year, district,
     pace_rating, shooting_rating, passing_rating, dribbling_rating, defending_rating, physical_rating, overall_rating,
     reliability_score, card_name, card_position, nationality)
VALUES
    (@player_id, @preferred_position, @secondary_position, @preferred_foot, @birth_year, @district,
     70, 70, 70, 70, 70, 70, 70,
     100, @card_name, @card_position, 'TR');";

        var sw = Stopwatch.StartNew();
        try
        {
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

            await using (var otpCmd = new SqlCommand(consumeOtpSql, conn, tx))
            {
                otpCmd.Parameters.AddWithValue("@vid", otp.verificationId);
                int consumed = await otpCmd.ExecuteNonQueryAsync();
                if (consumed == 0)
                {
                    await tx.RollbackAsync();
                    return BadRequest(new { error = "Doğrulama kodu zaten kullanılmış. Lütfen yeni kod isteyin." });
                }
            }

            int newUserId;
            var userParams = new[]
            {
                new SqlParameter("@full_name", cleaned.FullName),
                new SqlParameter("@username", cleaned.Username),
                new SqlParameter("@email", cleaned.Email),
                new SqlParameter("@phone_number", cleaned.Phone),
                new SqlParameter("@password_hash", passwordHash)
            };

            await using (var cmd1 = new SqlCommand(insertUserSql, conn, tx))
            {
                cmd1.Parameters.AddRange(userParams);
                newUserId = Convert.ToInt32(await cmd1.ExecuteScalarAsync());
            }

            string? secPos = req.SecondaryPosition is "GK" or "DEF" or "MID" or "FWD" ? req.SecondaryPosition : null;
            var profileParams = new[]
            {
                new SqlParameter("@player_id", newUserId),
                new SqlParameter("@preferred_position", prefPos),
                new SqlParameter("@secondary_position", (object?)secPos ?? DBNull.Value),
                new SqlParameter("@preferred_foot", prefFoot),
                new SqlParameter("@birth_year", (object?)req.BirthYear ?? DBNull.Value),
                new SqlParameter("@district", districtVal),
                new SqlParameter("@card_name", cardNameVal),
                new SqlParameter("@card_position", prefPos)
            };

            await using (var cmd2 = new SqlCommand(insertProfileSql, conn, tx))
            {
                cmd2.Parameters.AddRange(profileParams);
                await cmd2.ExecuteNonQueryAsync();
            }

            await tx.CommitAsync();
            sw.Stop();

            await db.RecordExternalExecutionAsync("AUTH-REGISTER", $"{insertUserSql} {insertProfileSql}", userParams.Concat(profileParams), sw.ElapsedMilliseconds, newUserId);

            string token = TokenService.CreateToken(newUserId, "Player");
            return Ok(new
            {
                token,
                user = new
                {
                    userId = newUserId,
                    playerId = newUserId,
                    fullName = cleaned.FullName,
                    username = cleaned.Username,
                    email = cleaned.Email,
                    phoneNumber = cleaned.Phone,
                    role = "Player",
                    preferredPosition = prefPos,
                    preferredFoot = prefFoot,
                    district = districtVal,
                    overallRating = (byte)70,
                    selfBaseOvr = 70,
                    ovrDelta = 0,
                    reliabilityScore = (byte)100,
                    avatarUrl = (string?)null,
                    cardPosition = prefPos
                }
            });
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627 or 547)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("AUTH-REGISTER:ERR", insertUserSql, null, sw.ElapsedMilliseconds);
            if (ex.Message.Contains("UQ_Users_Username", StringComparison.OrdinalIgnoreCase) ||
                ex.Message.Contains("username", StringComparison.OrdinalIgnoreCase))
            {
                return Conflict(new { error = "Bu kullanıcı adı zaten alınmış. Lütfen farklı bir kullanıcı adı seçin." });
            }
            return Conflict(new { error = "Bu e-posta veya telefon numarası zaten kayıtlı." });
        }
    }

    [EnableRateLimiting("auth-limit")]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Şifrenizi değiştirmek için giriş yapmalısınız." });
        }

        if (string.IsNullOrWhiteSpace(req.CurrentPassword) || string.IsNullOrWhiteSpace(req.NewPassword))
        {
            return BadRequest(new { error = "Mevcut şifre ve yeni şifre alanları zorunludur." });
        }

        if (req.NewPassword.Length is < 6 or > 128)
        {
            return BadRequest(new { error = "Yeni şifre 6 ile 128 karakter arasında olmalıdır." });
        }

        if (string.Equals(req.CurrentPassword, req.NewPassword, StringComparison.Ordinal))
        {
            return BadRequest(new { error = "Yeni şifreniz mevcut şifrenizden farklı olmalıdır." });
        }

        const string fetchSql = "SELECT TOP (1) password_hash FROM dbo.Users WHERE user_id = @userId AND is_active = 1;";
        var hashes = await db.QueryAsync(
            "AUTH-CHGPW-CHK",
            fetchSql,
            r => r.GetString(0),
            [new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        string? currentHash = hashes.FirstOrDefault();
        if (currentHash is null || !PasswordHasher.VerifyPassword(req.CurrentPassword, currentHash))
        {
            return BadRequest(new { error = "Mevcut şifreniz hatalı." });
        }

        string nextHash = PasswordHasher.HashPassword(req.NewPassword);
        const string updateSql = "UPDATE dbo.Users SET password_hash = @password_hash WHERE user_id = @userId;";
        await db.ExecuteNonQueryAsync(
            "AUTH-CHGPW",
            updateSql,
            [new SqlParameter("@password_hash", nextHash), new SqlParameter("@userId", userId)],
            userId: userId);

        return Ok(new { message = "Şifreniz başarıyla güncellendi." });
    }

    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Oturum geçersiz veya süresi dolmuş." });
        }

        const string sql = @"
SELECT
    u.user_id,
    u.full_name,
    u.username,
    u.email,
    u.phone_number,
    u.role,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    ISNULL(pp.preferred_foot, 'Right') AS preferred_foot,
    ISNULL(pp.district, N'Buca') AS district,
    ISNULL(pp.overall_rating, 70) AS overall_rating,
    ISNULL(pp.reliability_score, 100) AS reliability_score,
    pp.avatar_url,
    ISNULL(pp.card_position, ISNULL(pp.preferred_position, 'MID')) AS card_position,
    ISNULL(pp.pace_rating, 70) AS pace_rating,
    ISNULL(pp.shooting_rating, 70) AS shooting_rating,
    ISNULL(pp.passing_rating, 70) AS passing_rating,
    ISNULL(pp.dribbling_rating, 70) AS dribbling_rating,
    ISNULL(pp.defending_rating, 70) AS defending_rating,
    ISNULL(pp.physical_rating, 70) AS physical_rating
FROM dbo.Users u
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = u.user_id
WHERE u.user_id = @userId AND u.is_active = 1;";

        var rows = await db.QueryAsync(
            "AUTH-ME",
            sql,
            r =>
            {
                byte overall = r.GetByte(9);
                int selfBase = UsernameHelper.ComputeSelfBaseOvr(
                    r.GetByte(13), r.GetByte(14), r.GetByte(15), r.GetByte(16), r.GetByte(17), r.GetByte(18));
                int ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase);
                return new
                {
                    userId = r.GetInt32(0),
                    playerId = r.GetInt32(0),
                    fullName = r.GetString(1),
                    username = r.GetString(2),
                    email = r.GetString(3),
                    phoneNumber = r.GetString(4),
                    role = r.GetString(5),
                    preferredPosition = r.GetString(6),
                    preferredFoot = r.GetString(7),
                    district = r.GetString(8),
                    overallRating = overall,
                    selfBaseOvr = selfBase,
                    ovrDelta,
                    reliabilityScore = r.GetByte(10),
                    avatarUrl = r.IsDBNull(11) ? null : r.GetString(11),
                    cardPosition = r.GetString(12)
                };
            },
            [new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        var user = rows.FirstOrDefault();
        return user is null ? Unauthorized(new { error = "Kullanıcı bulunamadı." }) : Ok(new { user });
    }

    [EnableRateLimiting("auth-limit")]
    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest req)
    {
        string idTrim = (req.Identifier ?? string.Empty).Trim();
        if (idTrim.Length < 2)
        {
            return BadRequest(new { error = "Lütfen kayıtlı e-posta adresinizi, kullanıcı adınızı veya telefon numaranızı girin." });
        }

        string unameClean = UsernameHelper.NormalizeCandidate(idTrim);
        const string findSql = @"
SELECT TOP (1) user_id, full_name, email
FROM dbo.Users
WHERE is_active = 1
  AND (LOWER(email) = LOWER(@id)
       OR phone_number = @id
       OR LOWER(username) = LOWER(@uname));";

        var accounts = await db.QueryAsync(
            "AUTH-FORGOT-FIND",
            findSql,
            r => new { userId = r.GetInt32(0), fullName = r.GetString(1), email = r.GetString(2) },
            [new SqlParameter("@id", idTrim), new SqlParameter("@uname", unameClean)],
            logToDb: false);

        var account = accounts.FirstOrDefault();
        if (account is null)
        {
            return Ok(new
            {
                message = "Bu bilgilerle eşleşen aktif bir hesap varsa 6 haneli şifre sıfırlama kodu kayıtlı e-posta adresinize gönderildi.",
                maskedEmail = (string?)null,
                expiresInSeconds = 600,
                cooldownSeconds = 45
            });
        }

        string emailLower = account.email.Trim().ToLowerInvariant();
        const string cooldownSql = @"
SELECT TOP (1) DATEDIFF(SECOND, created_at, SYSDATETIME()) AS age_sec
FROM dbo.Email_Verification_Codes
WHERE LOWER(email) = LOWER(@email)
  AND is_used = 0
  AND expires_at > SYSDATETIME()
ORDER BY verification_id DESC;";

        var recent = await db.QueryAsync(
            "AUTH-RST-CD",
            cooldownSql,
            r => r.GetInt32(0),
            [new SqlParameter("@email", account.email)],
            logToDb: false);

        if (recent.Count > 0 && recent[0] < 45)
        {
            int waitSec = Math.Max(1, 45 - recent[0]);
            return StatusCode(429, new { error = $"Yeni sıfırlama kodu istemek için lütfen {waitSec} saniye bekleyin." });
        }

        string code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString("D6");
        string codeHash = ComputeResetCodeHashHex(emailLower, code);

        const string insertCodeSql = @"
DELETE FROM dbo.Email_Verification_Codes
WHERE created_at < DATEADD(HOUR, -24, SYSDATETIME());

UPDATE dbo.Email_Verification_Codes
SET is_used = 1
WHERE LOWER(email) = LOWER(@email) AND is_used = 0;

INSERT INTO dbo.Email_Verification_Codes (email, code_hash, expires_at)
OUTPUT INSERTED.verification_id
VALUES (@email, @codeHash, DATEADD(MINUTE, 10, SYSDATETIME()));";

        int verificationId = await db.ExecuteScalarAsync<int>(
            "AUTH-RST-ISSUE",
            insertCodeSql,
            [new SqlParameter("@email", account.email), new SqlParameter("@codeHash", codeHash)]);

        var (sent, devCode, errMsg) = await emailService.SendPasswordResetCodeAsync(account.email, account.fullName, code);
        if (!sent)
        {
            await db.ExecuteNonQueryAsync(
                "AUTH-RST-FAIL",
                "UPDATE dbo.Email_Verification_Codes SET is_used = 1 WHERE verification_id = @vid;",
                [new SqlParameter("@vid", verificationId)]);
            return StatusCode(503, new { error = errMsg ?? "Şifre sıfırlama e-postası gönderilemedi." });
        }

        return Ok(new
        {
            message = "6 haneli şifre sıfırlama kodu kayıtlı e-posta adresinize gönderildi.",
            maskedEmail = MaskEmail(account.email),
            expiresInSeconds = 600,
            cooldownSeconds = 45,
            devPreviewCode = devCode
        });
    }

    [EnableRateLimiting("auth-limit")]
    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest req)
    {
        string idTrim = (req.Identifier ?? string.Empty).Trim();
        if (idTrim.Length < 2)
        {
            return BadRequest(new { error = "Lütfen kayıtlı e-posta adresinizi, kullanıcı adınızı veya telefon numaranızı girin." });
        }

        string codeTrim = (req.VerificationCode ?? string.Empty).Trim();
        if (!Regex.IsMatch(codeTrim, "^[0-9]{6}$"))
        {
            return BadRequest(new { error = "Lütfen e-postanıza gelen 6 haneli sıfırlama kodunu girin." });
        }

        if (string.IsNullOrEmpty(req.NewPassword) || req.NewPassword.Length is < 6 or > 128)
        {
            return BadRequest(new { error = "Yeni şifre 6 ile 128 karakter arasında olmalıdır." });
        }

        string unameClean = UsernameHelper.NormalizeCandidate(idTrim);
        const string findSql = @"
SELECT TOP (1) user_id, email
FROM dbo.Users
WHERE is_active = 1
  AND (LOWER(email) = LOWER(@id)
       OR phone_number = @id
       OR LOWER(username) = LOWER(@uname));";

        var accounts = await db.QueryAsync(
            "AUTH-RST-FIND",
            findSql,
            r => new { userId = r.GetInt32(0), email = r.GetString(1) },
            [new SqlParameter("@id", idTrim), new SqlParameter("@uname", unameClean)],
            logToDb: false);

        var account = accounts.FirstOrDefault();
        if (account is null)
        {
            return BadRequest(new { error = "Doğrulama kodu geçersiz veya süresi dolmuş." });
        }

        const string fetchOtpSql = @"
SELECT TOP (1) verification_id, code_hash, attempt_count, expires_at
FROM dbo.Email_Verification_Codes
WHERE LOWER(email) = LOWER(@email)
  AND is_used = 0
ORDER BY verification_id DESC;";

        var otpRows = await db.QueryAsync(
            "AUTH-RST-CHK",
            fetchOtpSql,
            r => new
            {
                verificationId = r.GetInt32(0),
                codeHash = r.GetString(1),
                attemptCount = r.GetByte(2),
                expiresAt = r.GetDateTime(3)
            },
            [new SqlParameter("@email", account.email)],
            logToDb: false);

        var otp = otpRows.FirstOrDefault();
        if (otp is null || otp.expiresAt < DateTime.Now)
        {
            return BadRequest(new { error = "Doğrulama kodu bulunamadı veya süresi doldu. Lütfen yeni kod isteyin." });
        }

        if (otp.attemptCount >= 5)
        {
            await db.ExecuteNonQueryAsync(
                "AUTH-RST-LOCK",
                "UPDATE dbo.Email_Verification_Codes SET is_used = 1 WHERE verification_id = @vid;",
                [new SqlParameter("@vid", otp.verificationId)]);
            return BadRequest(new { error = "Çok fazla hatalı deneme yapıldı. Lütfen yeni bir sıfırlama kodu isteyin." });
        }

        string expectedHash = ComputeResetCodeHashHex(account.email.Trim().ToLowerInvariant(), codeTrim);
        bool matches = CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(expectedHash),
            Encoding.ASCII.GetBytes(otp.codeHash));

        if (!matches)
        {
            await db.ExecuteNonQueryAsync(
                "AUTH-RST-BAD",
                "UPDATE dbo.Email_Verification_Codes SET attempt_count = attempt_count + 1 WHERE verification_id = @vid;",
                [new SqlParameter("@vid", otp.verificationId)]);
            return BadRequest(new { error = "Doğrulama kodu hatalı. Lütfen e-postanızı kontrol edip tekrar deneyin." });
        }

        string newHash = PasswordHasher.HashPassword(req.NewPassword);
        const string applyResetSql = @"
UPDATE dbo.Users SET password_hash = @hash WHERE user_id = @uid;
UPDATE dbo.Email_Verification_Codes SET is_used = 1 WHERE verification_id = @vid;";

        await db.ExecuteNonQueryAsync(
            "AUTH-RST-APPLY",
            applyResetSql,
            [
                new SqlParameter("@hash", newHash),
                new SqlParameter("@uid", account.userId),
                new SqlParameter("@vid", otp.verificationId)
            ],
            userId: account.userId);

        return Ok(new { message = "Şifreniz başarıyla güncellendi. Şimdi yeni şifrenizle giriş yapabilirsiniz." });
    }
}
