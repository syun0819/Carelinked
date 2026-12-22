using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Caching.Memory;

namespace Carelinked.Cases;

internal static class AccountRateLimits
{
    public static void Configure(RateLimiterOptions options)
    {
        options.RejectionStatusCode = 429;
        options.OnRejected = (rejection, token) =>
        {
            var delay = rejection.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry)
                ? retry : TimeSpan.FromMinutes(1);
            return new ValueTask(Reject(rejection.HttpContext, delay).ExecuteAsync(rejection.HttpContext));
        };
        AddPolicy("login", 30);
        AddPolicy("register", 10);
        AddPolicy("account-mail", 10);
        AddPolicy("password-change", 10);
        AddPolicy("password-reset", 10);

        void AddPolicy(string name, int limit) => options.AddPolicy(name, context =>
        {
            var ip = context.Connection.RemoteIpAddress;
            if (ip?.IsIPv4MappedToIPv6 == true) ip = ip.MapToIPv4();
            return RateLimitPartition.GetSlidingWindowLimiter($"{name}:{ip}", _ => new SlidingWindowRateLimiterOptions
            {
                PermitLimit = limit,
                Window = TimeSpan.FromMinutes(1),
                SegmentsPerWindow = 6
            });
        });
    }

    public static IResult Reject(HttpContext context, TimeSpan delay)
    {
        context.Response.Headers.RetryAfter = Math.Max(1, (int)Math.Ceiling(delay.TotalSeconds))
            .ToString(System.Globalization.CultureInfo.InvariantCulture);
        return Results.Problem("Too many attempts. Try again shortly.", statusCode: 429);
    }
}

internal sealed class LoginAttempts(IPasswordHasher<ListAccount> hasher) : IDisposable
{
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(5);
    private const int Limit = 8;
    private readonly MemoryCache accounts = new(new MemoryCacheOptions { SizeLimit = 10000 });
    private readonly object gate = new();
    private readonly ListAccount dummyAccount = new();
    private readonly string dummyHash = hasher.HashPassword(new ListAccount(), Guid.NewGuid().ToString("N"));

    internal sealed class AttemptWindow(DateTimeOffset expires)
    {
        public DateTimeOffset Expires { get; } = expires;
        public int Failed { get; set; }
        public int InProgress { get; set; }
    }

    public AttemptWindow? Start(string emailKey, out TimeSpan retry)
    {
        var now = DateTimeOffset.UtcNow;
        lock (gate)
        {
            if (!accounts.TryGetValue(emailKey, out AttemptWindow? window) || window is null)
            {
                window = new AttemptWindow(now + Window);
                accounts.Set(emailKey, window, new MemoryCacheEntryOptions().SetSize(1).SetAbsoluteExpiration(window.Expires));
                if (!accounts.TryGetValue(emailKey, out _))
                {
                    retry = TimeSpan.FromSeconds(10);
                    return null;
                }
            }
            retry = window.Failed >= Limit ? window.Expires - now : TimeSpan.FromSeconds(1);
            if (window.Failed + window.InProgress >= Limit) return null;
            window.InProgress++;
            return window;
        }
    }

    public void Complete(AttemptWindow window, bool? succeeded)
    {
        lock (gate)
        {
            window.InProgress--;
            if (succeeded is true) window.Failed = 0;
            if (succeeded is false) window.Failed++;
        }
    }

    public PasswordVerificationResult Verify(ListAccount? account, string password) =>
        hasher.VerifyHashedPassword(account ?? dummyAccount, account?.PasswordHash ?? dummyHash, password);

    public void Dispose() => accounts.Dispose();
}
