using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Carelinked.Cases;

internal enum AccountLink { VerifyEmail, ResetPassword }

internal sealed class AccountLinks(IDataProtectionProvider protection)
{
    public string Create(ListAccount account, AccountLink purpose) =>
        Protector(purpose).Protect(FormattableString.Invariant($"{account.Id:D}:{account.SessionVersion}"),
            purpose == AccountLink.VerifyEmail ? TimeSpan.FromHours(24) : TimeSpan.FromMinutes(30));

    public (Guid AccountId, long Version)? Read(string? link, AccountLink purpose)
    {
        if (link is not { Length: > 0 and <= 512 }) return null;
        try
        {
            var values = Protector(purpose).Unprotect(link).Split(':', 2);
            if (values.Length == 2 && Guid.TryParse(values[0], out var id) && long.TryParse(values[1], out var version))
                return (id, version);
        }
        catch (System.Security.Cryptography.CryptographicException)
        {
            // The link is invalid or has expired.
        }
        catch (FormatException)
        {
            // The link has invalid encoding.
        }
        return null;
    }

    private ITimeLimitedDataProtector Protector(AccountLink purpose) =>
        protection.CreateProtector("Carelinked.MyList.AccountLink.v1", purpose.ToString()).ToTimeLimitedDataProtector();
}

internal sealed class AccountMail : BackgroundService
{
    private readonly Channel<(string EmailKey, AccountLink Purpose)> queue =
        Channel.CreateBounded<(string, AccountLink)>(100);
    private readonly MemoryCache recent = new(new MemoryCacheOptions { SizeLimit = 10000 });
    private readonly IServiceScopeFactory scopes;
    private readonly IHttpClientFactory clients;
    private readonly AccountLinks links;
    private readonly ILogger<AccountMail> logger;
    private readonly Uri? origin;
    private readonly string? sender;
    private readonly string? apiKey;
    private readonly string? outbox;

    public AccountMail(IServiceScopeFactory scopes, IHttpClientFactory clients, AccountLinks links,
        ILogger<AccountMail> logger, IConfiguration configuration, IWebHostEnvironment environment)
    {
        this.scopes = scopes;
        this.clients = clients;
        this.links = links;
        this.logger = logger;
        var settings = configuration.GetSection("AccountMail");
        sender = settings["From"];
        apiKey = settings["ResendApiKey"];
        outbox = environment.IsDevelopment() ? settings["DevelopmentOutbox"] : null;
        if (Uri.TryCreate(settings["PublicOrigin"], UriKind.Absolute, out var parsed)
            && (parsed.Scheme == Uri.UriSchemeHttps
                || (environment.IsDevelopment() && parsed.IsLoopback && parsed.Scheme == Uri.UriSchemeHttp))
            && parsed.AbsolutePath == "/" && parsed.Query == "" && parsed.Fragment == "" && parsed.UserInfo == "")
            origin = parsed;
    }

    public bool IsConfigured => origin is not null && (!string.IsNullOrWhiteSpace(outbox)
        || (!string.IsNullOrWhiteSpace(sender) && !string.IsNullOrWhiteSpace(apiKey)));

    public bool Enqueue(string emailKey, AccountLink purpose) => IsConfigured && queue.Writer.TryWrite((emailKey, purpose));

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var (emailKey, purpose) in queue.Reader.ReadAllAsync(stoppingToken))
        {
            var key = (emailKey, purpose);
            if (recent.TryGetValue(key, out _)) continue;
            try
            {
                var account = await FindRecipient(emailKey, stoppingToken);
                if (account is null || account.EmailVerified != (purpose == AccountLink.ResetPassword)) continue;
                recent.Set(key, true, new MemoryCacheEntryOptions().SetSize(1).SetAbsoluteExpiration(TimeSpan.FromMinutes(2)));
                await Send(account, purpose, stoppingToken);
            }
            catch (Exception error) when (!stoppingToken.IsCancellationRequested)
            {
                recent.Remove(key);
                // Provider responses and exceptions can contain private addresses or account links.
                logger.LogWarning("Could not send a My List account email ({ErrorType}).", error.GetType().Name);
            }
        }
    }

    private async Task<ListAccount?> FindRecipient(string emailKey, CancellationToken token)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<CaseDatabase>();
        return await db.Accounts.AsNoTracking().SingleOrDefaultAsync(account => account.EmailKey == emailKey, token);
    }

    private async Task Send(ListAccount account, AccountLink purpose, CancellationToken token)
    {
        var verifying = purpose == AccountLink.VerifyEmail;
        var subject = verifying ? "Verify your CareLinked email" : "Reset your CareLinked password";
        var path = verifying ? "/my-list/verify-email" : "/my-list/reset-password";
        var link = new UriBuilder(new Uri(origin!, path)) { Fragment = $"token={links.Create(account, purpose)}" }.Uri;
        var text = $"{subject} using this link:\n{link.AbsoluteUri}\n\nIf you did not request this, ignore this email.";
        if (!string.IsNullOrWhiteSpace(outbox))
        {
            Directory.CreateDirectory(outbox);
            await File.WriteAllTextAsync(Path.Combine(outbox, $"{Guid.NewGuid():N}.txt"),
                $"To: {account.Email}\nSubject: {subject}\n\n{text}", token);
            return;
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
        request.Content = JsonContent.Create(new { from = sender, to = new[] { account.Email }, subject, text });
        using var response = await clients.CreateClient("account-mail").SendAsync(request, token);
        response.EnsureSuccessStatusCode();
    }

    public override void Dispose()
    {
        recent.Dispose();
        base.Dispose();
    }
}
