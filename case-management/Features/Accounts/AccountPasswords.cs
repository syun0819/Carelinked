using System.Security.Cryptography;
using System.Text;

namespace Carelinked.Cases;

internal sealed class AccountPasswords(IHttpClientFactory clients, IConfiguration configuration, ILogger<AccountPasswords> logger)
{
    private static readonly HashSet<string> CommonPasswords = new(StringComparer.OrdinalIgnoreCase)
    {
        "passwordpassword", "password12345678", "123456789012345", "1234567890123456",
        "qwertyuiopasdfgh", "letmeinletmeinletmein", "carelinkedpassword", "carelinked123456"
    };

    public async Task<IResult?> Check(string? password, string email, CancellationToken token)
    {
        if (password is not { Length: >= 15 and <= 128 } || password.EnumerateRunes().Count() < 15)
            return Results.Problem("Use a password of 15 to 128 characters.", statusCode: 400);
        if (CommonPasswords.Contains(password) || string.Equals(password, email, StringComparison.OrdinalIgnoreCase))
            return Blocked();
        if (!configuration.GetValue("AccountSecurity:CheckBreachedPasswords", true)) return null;

        // Pwned Passwords uses SHA-1 as lookup format. Account passwords are stored using ASP.NET Core Identity.
        var hash = Convert.ToHexString(SHA1.HashData(Encoding.UTF8.GetBytes(password)));
        using var request = new HttpRequestMessage(HttpMethod.Get, $"https://api.pwnedpasswords.com/range/{hash[..5]}");
        request.Headers.Add("Add-Padding", "true");
        try
        {
            using var response = await clients.CreateClient("password-screening").SendAsync(request, token);
            response.EnsureSuccessStatusCode();
            var results = await response.Content.ReadAsStringAsync(token);
            using var reader = new StringReader(results);
            var count = 0;
            while (reader.ReadLine() is { } line)
            {
                if (line.Length < 37 || line[35] != ':' || !long.TryParse(line.AsSpan(36), out var occurrences))
                    continue;
                count++;
                if (occurrences > 0 && line.AsSpan(0, 35).Equals(hash.AsSpan(5), StringComparison.OrdinalIgnoreCase))
                    return Blocked();
            }
            if (count > 0) return null;
        }
        catch (Exception error) when (!token.IsCancellationRequested && error is HttpRequestException or OperationCanceledException)
        {
            logger.LogWarning("The My List password screening service is unavailable.");
        }
        return Results.Problem("Password screening is temporarily unavailable. Try again shortly.", statusCode: 503);
    }

    private static IResult Blocked() =>
        Results.Problem("Choose a different password. This one is commonly used or has appeared in a data breach.", statusCode: 400);
}
