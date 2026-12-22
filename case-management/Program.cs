using System.Net;
using System.Net.Http.Headers;
using Carelinked.Cases;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var importing = args.FirstOrDefault() == "import-sqlite";
if (importing && (args.Length != 2 || !File.Exists(args[1])))
    throw new ArgumentException("Usage: import-sqlite <path to an existing SQLite database>");

var builder = WebApplication.CreateBuilder(importing ? [] : args);
var mode = builder.Configuration["CaseManagement:Mode"];
if (mode is not (null or "Local" or "Online"))
    throw new InvalidOperationException("CaseManagement:Mode must be Local or Online.");
var online = mode != "Local";
if (importing && !online)
    throw new InvalidOperationException("Import requires a PostgreSQL destination.");
var port = builder.Configuration.GetValue<int?>("PORT");
builder.WebHost.UseUrls(builder.Configuration["CaseManagement:ListenUrl"]
    ?? (online && port.HasValue ? $"http://0.0.0.0:{port}" : "http://127.0.0.1:5080"));
builder.Logging.AddFilter("Microsoft.EntityFrameworkCore.Database.Command", LogLevel.Warning);
builder.Services.AddSingleton(new CaseDeployment(online));
if (online)
{
    var connection = OnlineCaseDatabase.ConnectionString(builder.Configuration);
    builder.Services.AddDbContext<OnlineCaseDatabase>(options => options.UseNpgsql(connection));
    builder.Services.AddScoped<CaseDatabase>(services => services.GetRequiredService<OnlineCaseDatabase>());
    builder.Services.AddDataProtection()
        .SetApplicationName("Carelinked.MyList.Online")
        .PersistKeysToDbContext<OnlineCaseDatabase>();
}
else
{
    var databasePath = builder.Configuration["CaseManagement:DatabasePath"]
        ?? Path.Combine(builder.Environment.ContentRootPath, "case-data", "carelinked.db");
    Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(databasePath))!);
    var connection = new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder
    {
        DataSource = databasePath,
        ForeignKeys = true
    };
    builder.Services.AddDbContext<CaseDatabase>(options => options.UseSqlite(connection.ToString()));
    builder.Services.AddSingleton(_ => new FacilityCatalog(Path.Combine(AppContext.BaseDirectory, "Catalog")));
}
builder.Services.AddSingleton<IPasswordHasher<ListAccount>, PasswordHasher<ListAccount>>();
builder.Services.AddSingleton<LoginAttempts>();
builder.Services.AddSingleton<AccountLinks>();
builder.Services.AddSingleton<AccountPasswords>();
builder.Services.AddSingleton<AccountMail>();
builder.Services.AddHostedService(services => services.GetRequiredService<AccountMail>());
builder.Services.AddHttpClient("account-mail", client => client.Timeout = TimeSpan.FromSeconds(10)).RemoveAllLoggers();
builder.Services.AddHttpClient("password-screening", client =>
{
    client.Timeout = TimeSpan.FromSeconds(5);
    client.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("Carelinked", "1.0"));
}).RemoveAllLoggers();
var proxySettings = builder.Configuration.GetSection("AccountSecurity:Forwarding");
var trustedProxies = proxySettings.GetSection("KnownProxies").Get<string[]>() ?? [];
var trustedNetworks = proxySettings.GetSection("KnownNetworks").Get<string[]>() ?? [];
var useForwarding = trustedProxies.Length + trustedNetworks.Length > 0;
if (useForwarding)
{
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor;
        options.ForwardLimit = Math.Max(1, proxySettings.GetValue("Limit", 1));
        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();
        foreach (var proxy in trustedProxies) options.KnownProxies.Add(IPAddress.Parse(proxy));
        foreach (var network in trustedNetworks) options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
    });
}
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
{
    options.Cookie.Name = "Carelinked.MyList";
    options.Cookie.Path = "/case-api";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.Cookie.SecurePolicy = online && !builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.Events.OnValidatePrincipal = ListAccounts.ValidateSession;
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(AccountRateLimits.Configure);
builder.Services.AddProblemDetails();

var app = builder.Build();
if (importing)
{
    await using var importApp = app;
    await using var scope = importApp.Services.CreateAsyncScope();
    await LegacyMyListImport.RunAsync(args[1], scope.ServiceProvider.GetRequiredService<OnlineCaseDatabase>());
    return;
}

if (useForwarding) app.UseForwardedHeaders();
app.UseExceptionHandler();
app.Use(async (context, next) =>
{
    var request = context.Request;
    if (request.Path.StartsWithSegments("/case-api"))
    {
        context.Response.Headers.CacheControl = "no-store";
        if ((HttpMethods.IsPost(request.Method) || HttpMethods.IsPut(request.Method)
                || HttpMethods.IsPatch(request.Method) || HttpMethods.IsDelete(request.Method))
            && request.Headers["X-Carelinked-Request"] != "my-list")
        {
            await Results.Problem("The request was rejected.", statusCode: 403).ExecuteAsync(context);
            return;
        }
    }
    await next(context);
});
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<CaseDatabase>();
    if (online)
        await db.Database.MigrateAsync();
    else
    {
        var catalog = scope.ServiceProvider.GetRequiredService<FacilityCatalog>();
        await LocalSchema.UpgradeAsync(db);
        await catalog.InitializeAsync(db);
        await CaseEndpoints.SeedAsync(db, catalog);
    }
}
app.MapGet("/healthz", async (CaseDatabase db, CancellationToken token) =>
    await db.Database.CanConnectAsync(token) ? Results.Ok() : Results.StatusCode(503));
if (!online)
    app.MapCaseEndpoints();
app.MapListAccounts();
app.MapSavedFacilities();
await app.RunAsync();
