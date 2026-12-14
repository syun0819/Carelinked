using Carelinked.Cases;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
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
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
{
    options.Cookie.Name = "Carelinked.MyList";
    options.Cookie.Path = "/case-api";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.Cookie.SecurePolicy = online && !builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddFixedWindowLimiter("account", limiter =>
    {
        limiter.PermitLimit = online ? 60 : 15;
        limiter.Window = TimeSpan.FromMinutes(1);
    });
});
builder.Services.AddProblemDetails();

var app = builder.Build();
if (importing)
{
    await using var importApp = app;
    await using var scope = importApp.Services.CreateAsyncScope();
    await LegacyMyListImport.RunAsync(args[1], scope.ServiceProvider.GetRequiredService<OnlineCaseDatabase>());
    return;
}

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
