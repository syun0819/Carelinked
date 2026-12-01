using System.Security.Claims;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Carelinked.Cases;

public static class CaseEndpoints
{
    public static void MapCaseEndpoints(this WebApplication app)
    {
        app.MapGet("/case-api/facilities/{id:guid}", GetFacilityProfile);
        var routes = app.MapGroup("/case-api").RequireAuthorization();
        routes.AddEndpointFilter(async (context, next) =>
        {
            try
            {
                return await next(context);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict("This case changed. Reload it before making another update.");
            }
        });
        routes.MapGet("/options", (FacilityCatalog catalog) =>
            new { catalog.CareTypes, DefaultArea = ToAreaOption(catalog.Areas[catalog.DefaultAreaId]) });
        routes.MapGet("/areas", (string? q, FacilityCatalog catalog) =>
        {
            var query = q?.Trim();
            if (string.IsNullOrEmpty(query) || query.Length < 2)
                return Enumerable.Empty<object>();
            return catalog.Areas.Values.Where(area =>
                    area.Label.Contains(query, StringComparison.OrdinalIgnoreCase) || area.Postcode.StartsWith(query))
                .OrderByDescending(area => area.Suburb.Equals(query, StringComparison.OrdinalIgnoreCase))
                .ThenBy(area => area.Suburb).ThenBy(area => area.State)
                .Take(12).Select(ToAreaOption);
        });
        routes.MapGet("/cases", async (CaseDatabase db, ClaimsPrincipal user, CancellationToken token) =>
            await db.Cases.AsNoTracking().Where(item => item.OwnerId == user.AccountId()).OrderByDescending(item => item.UpdatedAt)
                .Select(item => new
                {
                    item.Id, item.AreaLabel, item.CareType, item.RadiusKm, item.Status, item.UpdatedAt,
                    CandidateCount = item.Facilities.Count
                }).ToListAsync(token));
        routes.MapGet("/cases/{id:guid}", GetCase);
        routes.MapPost("/cases", CreateCase);
        routes.MapPut("/cases/{id:guid}", UpdateCase);
        routes.MapGet("/cases/{id:guid}/recommendations", FindCandidates);
        routes.MapPost("/cases/{id:guid}/facilities/{facilityId:guid}", AddFacility);
        routes.MapPatch("/cases/{id:guid}/facilities/{facilityId:guid}", UpdateContact);
    }

    private static IResult GetFacilityProfile(Guid id, FacilityCatalog catalog)
    {
        if (!catalog.Profiles.TryGetValue(id, out var profile))
            return Results.Problem("Facility not found.", statusCode: 404);

        var item = profile.Facility;
        return Results.Ok(new
        {
            item.Id, item.Latitude, item.Longitude,
            service_name = item.Name,
            physical_address = profile.Address,
            physical_suburb = item.Suburb,
            physical_state = item.State,
            physical_post_code = item.Postcode,
            care_type = item.CareType,
            provider_name = profile.Provider,
            organisation_type = profile.OrganisationType,
            residential_places = profile.ResidentialPlaces,
            australian_government_funding = profile.GovernmentFunding
        });
    }

    private static async Task<IResult> GetCase(Guid id, CaseDatabase db, ClaimsPrincipal user, CancellationToken token)
    {
        var item = await db.Cases.AsNoTracking().AsSplitQuery()
            .Include(row => row.Facilities).ThenInclude(row => row.Facility)
            .Include(row => row.Activities)
            .SingleOrDefaultAsync(row => row.Id == id && row.OwnerId == user.AccountId(), token);
        if (item is null)
            return MissingCase();
        return Results.Ok(new
        {
            item.Id, item.AreaId, item.AreaLabel, item.CareType, item.RadiusKm, item.Status, item.Version, item.UpdatedAt,
            Facilities = item.Facilities.OrderBy(row => row.DistanceKmAtSelection).ThenBy(row => row.Facility.Name)
                .Select(row => new
                {
                    row.FacilityId, row.Facility.Name, row.Facility.Suburb, row.Facility.Postcode, row.Facility.State,
                    row.Facility.CareType, row.DistanceKmAtSelection, row.ContactStatus, row.LatestNote
                }),
            Activities = item.Activities.OrderByDescending(row => row.OccurredAt).ThenByDescending(row => row.Id)
                .Select(row => new { row.Id, row.Actor, row.Action, row.Detail, row.OccurredAt })
        });
    }

    private static async Task<IResult> CreateCase(CaseInput input, FacilityCatalog catalog, CaseDatabase db,
        ClaimsPrincipal user, CancellationToken token)
    {
        if (!TryGetArea(input, catalog, out var area) || input.Status != "active")
            return InvalidRequirements();

        var item = new CareCase
        {
            AreaId = area.Id, AreaLabel = area.Label, CareType = input.CareType, RadiusKm = input.RadiusKm, OwnerId = user.AccountId()
        };
        db.Cases.Add(item);
        RecordActivity(db, item, "Case created", DescribeRequirements(item), user.Identity!.Name!);
        await db.SaveChangesAsync(token);
        return Results.Created($"/case-api/cases/{item.Id}", new { item.Id });
    }

    private static async Task<IResult> UpdateCase(Guid id, CaseInput input, FacilityCatalog catalog, CaseDatabase db,
        ClaimsPrincipal user, CancellationToken token)
    {
        if (!TryGetArea(input, catalog, out var area) || input.Status is not ("active" or "closed"))
            return InvalidRequirements();

        var item = await FindOwnedCase(db, id, user, token);
        if (item is null)
            return MissingCase();
        if (input.Version != item.Version)
            return Conflict("This case changed. Reload it before making another update.");

        var requirementsChanged = item.AreaId != area.Id || item.CareType != input.CareType || item.RadiusKm != input.RadiusKm;
        if (requirementsChanged && (item.Status == "closed" || input.Status == "closed"))
            return Conflict("Search requirements can only be changed on an open case.");
        if (requirementsChanged)
        {
            item.AreaId = area.Id;
            item.AreaLabel = area.Label;
            item.CareType = input.CareType;
            item.RadiusKm = input.RadiusKm;
            RecordActivity(db, item, "Search requirements updated", DescribeRequirements(item), user.Identity!.Name!);
        }
        if (item.Status != input.Status)
        {
            item.Status = input.Status;
            RecordActivity(db, item, input.Status == "closed" ? "Case closed" : "Case reopened", item.AreaLabel, user.Identity!.Name!);
        }
        await db.SaveChangesAsync(token);
        return Results.NoContent();
    }

    private static async Task<IResult> FindCandidates(Guid id, FacilityCatalog catalog, CaseDatabase db,
        ClaimsPrincipal user, CancellationToken token)
    {
        var item = await db.Cases.AsNoTracking().Include(row => row.Facilities)
            .SingleOrDefaultAsync(row => row.Id == id && row.OwnerId == user.AccountId(), token);
        if (item is null)
            return MissingCase();

        var area = catalog.Areas[item.AreaId];
        var selected = item.Facilities.Select(row => row.FacilityId).ToHashSet();
        var facilities = await db.Facilities.AsNoTracking().Where(row => row.CareType == item.CareType).ToListAsync(token);
        var matches = facilities.Select(row => new { Facility = row, Distance = FacilityCatalog.DistanceKm(area, row) })
            .Where(row => row.Distance <= item.RadiusKm)
            .OrderBy(row => row.Distance).ThenBy(row => row.Facility.Name).ThenBy(row => row.Facility.Id)
            .Select(row => new
            {
                row.Facility.Id, row.Facility.Name, row.Facility.Suburb, row.Facility.Postcode, row.Facility.State,
                row.Facility.CareType, DistanceKm = Math.Round(row.Distance, 2), Shortlisted = selected.Contains(row.Facility.Id)
            }).ToList();
        return Results.Ok(new { Total = matches.Count, Results = matches });
    }

    private static async Task<IResult> AddFacility(Guid id, Guid facilityId, VersionInput input, FacilityCatalog catalog, CaseDatabase db,
        ClaimsPrincipal user, CancellationToken token)
    {
        var item = await FindOwnedCase(db, id, user, token);
        if (item is null)
            return MissingCase();
        if (item.Status == "closed")
            return Conflict("Reopen this case before adding candidates.");
        if (await db.CaseFacilities.AnyAsync(row => row.CaseId == id && row.FacilityId == facilityId, token))
            return Conflict("This facility is already on the shortlist.");
        if (item.Version != input.Version)
            return Conflict("This case changed. Reload it before making another update.");

        var facility = await db.Facilities.FindAsync([facilityId], token);
        if (facility is null)
            return Results.Problem("Facility not found.", statusCode: 404);
        var distance = FacilityCatalog.DistanceKm(catalog.Areas[item.AreaId], facility);
        if (facility.CareType != item.CareType || distance > item.RadiusKm)
            return Results.Problem("This facility does not match the current search requirements.", statusCode: 400);

        db.CaseFacilities.Add(new CaseFacility
        {
            CaseId = id, FacilityId = facilityId, DistanceKmAtSelection = Math.Round(distance, 2)
        });
        RecordActivity(db, item, "Facility shortlisted", facility.Name, user.Identity!.Name!);
        try
        {
            await db.SaveChangesAsync(token);
        }
        catch (DbUpdateException error) when (error.InnerException is SqliteException { SqliteExtendedErrorCode: 1555 })
        {
            return Conflict("This facility is already on the shortlist.");
        }
        return Results.NoContent();
    }

    private static async Task<IResult> UpdateContact(Guid id, Guid facilityId, ContactInput input, CaseDatabase db,
        ClaimsPrincipal user, CancellationToken token)
    {
        var note = input.Note?.Trim() ?? "";
        if (!ValidContactUpdate(input.Status, note))
            return InvalidContactUpdate();

        var item = await FindOwnedCase(db, id, user, token);
        if (item is null)
            return MissingCase();
        if (item.Status == "closed")
            return Conflict("Reopen this case before updating contact records.");
        if (item.Version != input.Version)
            return Conflict("This case changed. Reload it before making another update.");

        var candidate = await db.CaseFacilities.Include(row => row.Facility)
            .SingleOrDefaultAsync(row => row.CaseId == id && row.FacilityId == facilityId, token);
        if (candidate is null)
            return Results.Problem("This facility is not on the shortlist.", statusCode: 404);
        if (candidate.ContactStatus == input.Status && note.Length == 0)
            return Results.NoContent();

        candidate.ContactStatus = input.Status;
        if (note.Length > 0)
            candidate.LatestNote = note;
        var detail = $"{candidate.Facility.Name} · {ContactLabel(input.Status)}";
        RecordActivity(db, item, "Contact updated", note.Length > 0 ? $"{detail}: {note}" : detail, user.Identity!.Name!);
        await db.SaveChangesAsync(token);
        return Results.NoContent();
    }

    public static async Task SeedAsync(CaseDatabase db, FacilityCatalog catalog)
    {
        if (await db.Cases.AnyAsync())
            return;
        foreach (var (suburb, radius) in new[] { ("Box Hill", 5), ("Clayton", 8), ("Doncaster", 10), ("Ringwood", 5), ("Glen Waverley", 10) })
        {
            var area = catalog.Areas.Values.Where(area => area.State == "VIC" && area.Suburb == suburb)
                .OrderBy(area => area.Postcode).First();
            var item = new CareCase
            {
                AreaId = area.Id, AreaLabel = area.Label, CareType = "Residential", RadiusKm = radius
            };
            db.Cases.Add(item);
            RecordActivity(db, item, "Demo case created", DescribeRequirements(item), "Demo setup");
        }
        await db.SaveChangesAsync();
    }

    private static bool TryGetArea(CaseInput input, FacilityCatalog catalog, out SearchArea area) =>
        catalog.Areas.TryGetValue(input.AreaId, out area!)
            && catalog.CareTypes.Contains(input.CareType)
            && input.RadiusKm is >= 1 and <= 100;

    private static object ToAreaOption(SearchArea area) => new { area.Id, area.Label };

    private static Task<CareCase?> FindOwnedCase(CaseDatabase db, Guid id, ClaimsPrincipal user, CancellationToken token) =>
        db.Cases.SingleOrDefaultAsync(item => item.Id == id && item.OwnerId == user.AccountId(), token);

    private static void RecordActivity(CaseDatabase db, CareCase item, string action, string detail, string actor)
    {
        item.UpdatedAt = DateTime.UtcNow;
        item.Version++;
        db.Activities.Add(new CaseActivity { CaseId = item.Id, Action = action, Detail = detail, Actor = actor });
    }

    private static string DescribeRequirements(CareCase item) =>
        FormattableString.Invariant($"{item.AreaLabel} · {item.CareType} · {item.RadiusKm:0.##} km");

    private static string ContactLabel(string status) => status switch
    {
        "awaiting_reply" => "Awaiting reply",
        "replied" => "Replied",
        _ => "To contact"
    };

    private static IResult MissingCase() => Results.Problem("Case not found.", statusCode: 404);
    private static IResult Conflict(string detail) => Results.Problem(detail, statusCode: 409);
    private static IResult InvalidRequirements() =>
        Results.Problem("Choose an area, a supported care type, a radius from 1 to 100 km and a valid case status.", statusCode: 400);

    internal static bool ValidContactUpdate(string? status, string note, bool requireReplyNote = true) =>
        status is ("to_contact" or "awaiting_reply" or "replied") && note.Length <= 500
            && (!requireReplyNote || status != "replied" || note.Length > 0);

    internal static IResult InvalidContactUpdate() =>
        Results.Problem("Choose a contact status and enter a reply summary when marking a facility as replied. Notes may be up to 500 characters.", statusCode: 400);

    private sealed record CaseInput(int AreaId, string CareType, double RadiusKm, string Status, int? Version);
    private sealed record ContactInput(string Status, string? Note, int Version);
    private sealed record VersionInput(int Version);
}
