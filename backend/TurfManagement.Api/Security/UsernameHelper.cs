using System.Text.RegularExpressions;

namespace TurfManagement.Api.Security;

public static partial class UsernameHelper
{
    [GeneratedRegex("^[a-z0-9_.]{3,32}$", RegexOptions.CultureInvariant)]
    private static partial Regex ValidUsernameRegex();

    public static string NormalizeCandidate(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;

        string s = raw.Trim().TrimStart('@')
            .Replace('ğ', 'g').Replace('Ğ', 'g')
            .Replace('ü', 'u').Replace('Ü', 'u')
            .Replace('ş', 's').Replace('Ş', 's')
            .Replace('ı', 'i').Replace('İ', 'i')
            .Replace('ö', 'o').Replace('Ö', 'o')
            .Replace('ç', 'c').Replace('Ç', 'c')
            .ToLowerInvariant();

        return s;
    }

    public static bool TryNormalize(string? raw, out string normalized, out string error)
    {
        normalized = NormalizeCandidate(raw);
        if (string.IsNullOrWhiteSpace(normalized))
        {
            error = "Kullanıcı adı zorunludur.";
            return false;
        }

        if (!ValidUsernameRegex().IsMatch(normalized))
        {
            error = "Kullanıcı adı 3–32 karakter olmalı ve yalnızca küçük harf, rakam, nokta (.) veya alt çizgi (_) içermelidir.";
            return false;
        }

        error = string.Empty;
        return true;
    }

    public static int ComputeSelfBaseOvr(byte pace, byte shooting, byte passing, byte dribbling, byte defending, byte physical)
        => (int)Math.Clamp((int)Math.Round((pace + shooting + passing + dribbling + defending + physical) / 6.0), 1, 99);

    public static int ComputeOvrDelta(byte overallRating, int selfBaseOvr)
        => Math.Clamp(overallRating - selfBaseOvr, -2, 2);
}
