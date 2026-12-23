using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace TurfManagement.Api.Security;

/// <summary>
/// Handwritten stateless HMAC-SHA256 bearer token generator and validator.
/// </summary>
public static class TokenService
{
    private const string DefaultDevSecret = "SahaMerkezi_TurfManagement_2026_Secret_Key_!#";

    private static byte[] _signingKey =
        SHA256.HashData(Encoding.UTF8.GetBytes(DefaultDevSecret));

    public static bool IsUsingDefaultSecret { get; private set; } = true;

    public static void Configure(IConfiguration configuration)
    {
        string? secret = Environment.GetEnvironmentVariable("SAHAMERKEZI_TOKEN_SECRET");
        if (string.IsNullOrWhiteSpace(secret))
        {
            secret = configuration["Security:TokenSecret"];
        }

        if (!string.IsNullOrWhiteSpace(secret) && secret.Trim().Length >= 32)
        {
            _signingKey = SHA256.HashData(Encoding.UTF8.GetBytes(secret.Trim()));
            IsUsingDefaultSecret = false;
        }
        else
        {
            _signingKey = SHA256.HashData(Encoding.UTF8.GetBytes(DefaultDevSecret));
            IsUsingDefaultSecret = true;
        }
    }

    private sealed record TokenPayload(int UserId, string Role, long ExpUnix);

    public static string CreateToken(int userId, string role, int validDays = 7)
    {
        var payload = new TokenPayload(userId, role, DateTimeOffset.UtcNow.AddDays(validDays).ToUnixTimeSeconds());
        byte[] payloadBytes = JsonSerializer.SerializeToUtf8Bytes(payload);
        string payloadB64 = Base64UrlEncode(payloadBytes);
        byte[] sig = ComputeSignature(payloadB64);
        return $"{payloadB64}.{Base64UrlEncode(sig)}";
    }

    public static bool TryValidate(HttpRequest request, out int userId, out string role)
    {
        userId = 0;
        role = string.Empty;

        if (!request.Headers.TryGetValue("Authorization", out var headerValues))
            return false;

        string? auth = headerValues.FirstOrDefault();
        if (string.IsNullOrWhiteSpace(auth) || !auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return false;

        string token = auth["Bearer ".Length..].Trim();
        var parts = token.Split('.');
        if (parts.Length != 2)
            return false;

        try
        {
            byte[] expectedSig = ComputeSignature(parts[0]);
            byte[] providedSig = Base64UrlDecode(parts[1]);
            if (!CryptographicOperations.FixedTimeEquals(expectedSig, providedSig))
                return false;

            byte[] payloadBytes = Base64UrlDecode(parts[0]);
            var payload = JsonSerializer.Deserialize<TokenPayload>(payloadBytes);
            if (payload is null || payload.ExpUnix < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                return false;

            userId = payload.UserId;
            role = payload.Role;
            return userId > 0;
        }
        catch
        {
            return false;
        }
    }

    private static byte[] ComputeSignature(string payloadB64)
    {
        using var hmac = new HMACSHA256(_signingKey);
        return hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64));
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        string padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }
}
