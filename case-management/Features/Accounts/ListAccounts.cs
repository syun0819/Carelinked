using System.Net.Mail;
using System.Security.Claims;
using System.Globalization;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Carelinked.Cases;

internal static class ListAccounts
{
    private const string Scheme = CookieAuthenticationDefaults.AuthenticationScheme;
    private const string VersionClaim = "carelinked:session-version";

    public static void MapListAccounts(this WebApplication app)
    {
        var routes = app.MapGroup("/case-api/account");
        routes.MapGet("/session", (HttpContext context, AccountMail mail) =>
            Session((ListAccount)context.Items[typeof(ListAccount)]!, mail)).RequireAuthorization();
        routes.MapPost("/register", Register).RequireRateLimiting("register");
        routes.MapPost("/login", Login).RequireRateLimiting("login");
        routes.MapPost("/change-password", ChangePassword).RequireAuthorization().RequireRateLimiting("password-change");
        routes.MapPost("/forgot-password", ForgotPassword).RequireRateLimiting("account-mail");
        routes.MapPost("/reset-password", ResetPassword).RequireRateLimiting("password-reset");
        routes.MapPost("/send-verification", SendVerification).RequireAuthorization().RequireRateLimiting("account-mail");
        routes.MapPost("/verify-email", VerifyEmail).RequireAuthorization().RequireRateLimiting("password-reset");
        routes.MapPost("/logout", async (HttpContext context) =>
        {
            await context.SignOutAsync(Scheme);
            return Results.NoContent();
        });
    }

    public static Guid AccountId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public static async Task ValidateSession(CookieValidatePrincipalContext context)
    {
        if (!Guid.TryParse(context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier), out var accountId)
            || !long.TryParse(context.Principal?.FindFirstValue(VersionClaim) ?? "0", out var version))
        {
            context.RejectPrincipal();
            return;
        }

        var db = context.HttpContext.RequestServices.GetRequiredService<CaseDatabase>();
        var account = await db.Accounts.AsNoTracking().SingleOrDefaultAsync(
            account => account.Id == accountId, context.HttpContext.RequestAborted);
        if (account is null || account.SessionVersion != version)
        {
            context.RejectPrincipal();
            await context.HttpContext.SignOutAsync(Scheme);
            return;
        }
        context.HttpContext.Items[typeof(ListAccount)] = account;
    }

    private static async Task<IResult> Register(AccountInput input, HttpContext context, CaseDatabase db,
        IPasswordHasher<ListAccount> hasher, AccountPasswords passwords, CaseDeployment deployment,
        AccountMail mail, CancellationToken token)
    {
        var email = input.Email?.Trim();
        if (email is not { Length: <= 254 } || !MailAddress.TryCreate(email, out var parsed) || parsed.Address != email)
            return Results.Problem("Enter a valid email address.", statusCode: 400);
        if (await passwords.Check(input.Password, email, token) is { } problem) return problem;

        var emailKey = email.ToUpperInvariant();
        var account = new ListAccount { Email = email, EmailKey = emailKey };
        account.PasswordHash = hasher.HashPassword(account, input.Password!);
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
            return await SignIn(context, account, mail);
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
        return await SignIn(context, account, mail);
    }

    private static async Task<IResult> Login(AccountInput input, HttpContext context, CaseDatabase db,
        IPasswordHasher<ListAccount> hasher, LoginAttempts attempts, AccountMail mail, CancellationToken token)
    {
        var emailKey = input.Email?.Trim().ToUpperInvariant();
        if (emailKey is not { Length: > 0 and <= 254 } || input.Password is not { Length: > 0 and <= 128 })
            return InvalidLogin();

        var window = attempts.Start(emailKey, out var retry);
        if (window is null) return AccountRateLimits.Reject(context, retry);
        bool? succeeded = null;
        try
        {
            var account = await db.Accounts.AsNoTracking().SingleOrDefaultAsync(item => item.EmailKey == emailKey, token);
            var result = attempts.Verify(account, input.Password);
            succeeded = account is not null && result != PasswordVerificationResult.Failed;
            if (account is null || succeeded == false) return InvalidLogin();
            if (result == PasswordVerificationResult.SuccessRehashNeeded)
            {
                var newHash = hasher.HashPassword(account, input.Password);
                await db.Accounts.Where(item => item.Id == account.Id && item.SessionVersion == account.SessionVersion
                        && item.PasswordHash == account.PasswordHash)
                    .ExecuteUpdateAsync(update => update.SetProperty(item => item.PasswordHash, newHash), token);
            }
            return await SignIn(context, account, mail);
        }
        finally
        {
            attempts.Complete(window, succeeded);
        }
    }

    private static async Task<IResult> ChangePassword(PasswordChange input, HttpContext context, CaseDatabase db,
        IPasswordHasher<ListAccount> hasher, AccountPasswords passwords, CancellationToken token)
    {
        var account = (ListAccount)context.Items[typeof(ListAccount)]!;
        if (input.CurrentPassword is not { Length: > 0 and <= 128 }
            || hasher.VerifyHashedPassword(account, account.PasswordHash, input.CurrentPassword) == PasswordVerificationResult.Failed)
            return Results.Problem("The current password is incorrect.", statusCode: 400);
        return await ReplacePassword(input.NewPassword, account, context, db, hasher, passwords, token);
    }

    private static IResult ForgotPassword(EmailInput input, AccountMail mail)
    {
        if (!mail.IsConfigured) return MailUnavailable();
        var email = input.Email?.Trim();
        if (email is not { Length: > 0 and <= 254 }) return Results.Accepted();
        return mail.Enqueue(email.ToUpperInvariant(), AccountLink.ResetPassword) ? Results.Accepted() : MailUnavailable();
    }

    private static async Task<IResult> ResetPassword(PasswordReset input, HttpContext context, CaseDatabase db,
        IPasswordHasher<ListAccount> hasher, AccountPasswords passwords, AccountLinks links, CancellationToken token)
    {
        if (links.Read(input.Token, AccountLink.ResetPassword) is not { } link) return InvalidLink();
        var account = await db.Accounts.AsNoTracking().SingleOrDefaultAsync(item =>
            item.Id == link.AccountId && item.SessionVersion == link.Version && item.EmailVerified, token);
        if (account is null) return InvalidLink();
        return await ReplacePassword(input.NewPassword, account, context, db, hasher, passwords, token);
    }

    private static async Task<IResult> ReplacePassword(string? password, ListAccount account,
        HttpContext context, CaseDatabase db, IPasswordHasher<ListAccount> hasher, AccountPasswords passwords,
        CancellationToken token)
    {
        if (await passwords.Check(password, account.Email, token) is { } problem) return problem;
        if (hasher.VerifyHashedPassword(account, account.PasswordHash, password!) != PasswordVerificationResult.Failed)
            return Results.Problem("Choose a password different from your current one.", statusCode: 400);
        var hash = hasher.HashPassword(account, password!);
        var updated = await db.Accounts.Where(item => item.Id == account.Id && item.SessionVersion == account.SessionVersion)
            .ExecuteUpdateAsync(update => update.SetProperty(item => item.PasswordHash, hash)
                .SetProperty(item => item.SessionVersion, item => item.SessionVersion + 1), token);
        if (updated == 0)
            return Results.Problem("Your account changed. Sign in again or request a new reset link.", statusCode: 409);

        await context.SignOutAsync(Scheme);
        return Results.NoContent();
    }

    private static IResult SendVerification(HttpContext context, AccountMail mail)
    {
        var account = (ListAccount)context.Items[typeof(ListAccount)]!;
        if (account.EmailVerified) return Results.Accepted();
        return mail.Enqueue(account.EmailKey, AccountLink.VerifyEmail) ? Results.Accepted() : MailUnavailable();
    }

    private static async Task<IResult> VerifyEmail(LinkInput input, HttpContext context, CaseDatabase db,
        AccountLinks links, CancellationToken token)
    {
        var account = (ListAccount)context.Items[typeof(ListAccount)]!;
        if (links.Read(input.Token, AccountLink.VerifyEmail) is not { } link || account.Id != link.AccountId
            || account.SessionVersion != link.Version) return InvalidLink();
        var updated = await db.Accounts.Where(item =>
                item.Id == link.AccountId && item.SessionVersion == link.Version && !item.EmailVerified)
            .ExecuteUpdateAsync(update => update.SetProperty(item => item.EmailVerified, true), token);
        return updated == 1 ? Results.NoContent() : InvalidLink();
    }

    private static async Task<IResult> SignIn(HttpContext context, ListAccount account, AccountMail mail)
    {
        var identity = new ClaimsIdentity([
            new Claim(ClaimTypes.NameIdentifier, account.Id.ToString()),
            new Claim(ClaimTypes.Name, account.Email),
            new Claim(VersionClaim, account.SessionVersion.ToString(CultureInfo.InvariantCulture))
        ], Scheme);
        await context.SignInAsync(Scheme, new ClaimsPrincipal(identity));
        return Session(account, mail);
    }

    private static IResult Session(ListAccount account, AccountMail mail) =>
        Results.Ok(new { email = account.Email, emailVerified = account.EmailVerified, emailAvailable = mail.IsConfigured });

    private static IResult InvalidLink() =>
        Results.Problem("This link is invalid, expired or already used. Request a new link from your account.", statusCode: 400);

    private static IResult MailUnavailable() =>
        Results.Problem("Account email is temporarily unavailable. Please try again later.", statusCode: 503);

    private static IResult InvalidLogin() =>
        Results.Problem("The email or password is incorrect.", statusCode: 401);

    private static IResult DuplicateAccount() =>
        Results.Problem("This account already exists. Sign in instead.", statusCode: 409);

    private sealed record AccountInput(string? Email, string? Password);
    private sealed record PasswordChange(string? CurrentPassword, string? NewPassword);
    private sealed record PasswordReset(string? Token, string? NewPassword);
    private sealed record EmailInput(string? Email);
    private sealed record LinkInput(string? Token);
}
