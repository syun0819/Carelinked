using System.Net.Mail;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Carelinked.Cases;

internal static class ListAccounts
{
    public static void MapListAccounts(this WebApplication app)
    {
        var routes = app.MapGroup("/case-api/account");
        routes.MapGet("/session", (ClaimsPrincipal user) => Results.Ok(new { email = user.Identity!.Name }))
            .RequireAuthorization();
        routes.MapPost("/register", Register).RequireRateLimiting("account");
        routes.MapPost("/login", Login).RequireRateLimiting("account");
        routes.MapPost("/logout", async (HttpContext context) =>
        {
            await context.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.NoContent();
        });
    }

    public static Guid AccountId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private static async Task<IResult> Register(AccountInput input, HttpContext context, CaseDatabase db,
        IPasswordHasher<ListAccount> hasher, CaseDeployment deployment, CancellationToken token)
    {
        var email = input.Email?.Trim();
        if (email is not { Length: <= 254 } || !MailAddress.TryCreate(email, out var parsed)
            || parsed.Address != email || input.Password is not { Length: >= 10 and <= 128 })
            return Results.Problem("Enter a valid email and a password of 10 to 128 characters.", statusCode: 400);

        var emailKey = email.ToUpperInvariant();
        var account = new ListAccount { Email = email, EmailKey = emailKey };
        account.PasswordHash = hasher.HashPassword(account, input.Password);
        if (deployment.Online)
        {
            db.Accounts.Add(account);
            try
            {
                await db.SaveChangesAsync(token);
            }
            catch (DbUpdateException error) when (UniqueConstraint.IsViolation(error, "IX_Accounts_EmailKey"))
            {
                return DuplicateAccount();
            }
            return await SignIn(context, account);
        }

        await using var transaction = await db.Database.BeginTransactionAsync(token);
        if (await db.Accounts.AnyAsync(existing => existing.EmailKey == emailKey, token))
            return DuplicateAccount();

        var firstAccount = !await db.Accounts.AnyAsync(token);
        db.Accounts.Add(account);
        await db.SaveChangesAsync(token);
        if (firstAccount)
        {
            await db.Cases.Where(item => item.OwnerId == null)
                .ExecuteUpdateAsync(setters => setters.SetProperty(item => item.OwnerId, account.Id), token);
        }
        await transaction.CommitAsync(token);
        return await SignIn(context, account);
    }

    private static async Task<IResult> Login(AccountInput input, HttpContext context, CaseDatabase db,
        IPasswordHasher<ListAccount> hasher, CancellationToken token)
    {
        var emailKey = input.Email?.Trim().ToUpperInvariant();
        if (emailKey is not { Length: > 0 and <= 254 } || input.Password is not { Length: > 0 and <= 128 })
            return InvalidLogin();

        var account = await db.Accounts.SingleOrDefaultAsync(item => item.EmailKey == emailKey, token);
        if (account is null)
            return InvalidLogin();
        var result = hasher.VerifyHashedPassword(account, account.PasswordHash, input.Password);
        if (result == PasswordVerificationResult.Failed)
            return InvalidLogin();
        if (result == PasswordVerificationResult.SuccessRehashNeeded)
        {
            account.PasswordHash = hasher.HashPassword(account, input.Password);
            await db.SaveChangesAsync(token);
        }
        return await SignIn(context, account);
    }

    private static async Task<IResult> SignIn(HttpContext context, ListAccount account)
    {
        const string scheme = CookieAuthenticationDefaults.AuthenticationScheme;
        var identity = new ClaimsIdentity([
            new Claim(ClaimTypes.NameIdentifier, account.Id.ToString()),
            new Claim(ClaimTypes.Name, account.Email)
        ], scheme);
        await context.SignInAsync(scheme, new ClaimsPrincipal(identity));
        return Results.Ok(new { email = account.Email });
    }

    private static IResult InvalidLogin() =>
        Results.Problem("The email or password is incorrect.", statusCode: 401);

    private static IResult DuplicateAccount() =>
        Results.Problem("This account already exists. Sign in instead.", statusCode: 409);

    private sealed record AccountInput(string? Email, string? Password);
}
