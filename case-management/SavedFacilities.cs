using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

namespace Carelinked.Cases;

internal static class SavedFacilities
{
    public static void MapSavedFacilities(this WebApplication app)
    {
        var routes = app.MapGroup("/case-api/my-list").RequireAuthorization();
        routes.MapGet("", Get);
        routes.MapPost("", Save);
        routes.MapPatch("/{id:guid}", UpdateContact);
        routes.MapDelete("/{id:guid}", Remove);
        routes.AddEndpointFilter(async (context, next) =>
        {
            try
            {
                return await next(context);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Results.Problem("This entry changed. Reload your list and try again.", statusCode: 409);
            }
        });
    }

    private static async Task<IResult> Get(ClaimsPrincipal user, CaseDatabase db, CancellationToken token)
    {
        var owner = user.AccountId();
        var items = await db.SavedFacilities.AsNoTracking().Where(item => item.OwnerId == owner)
            .OrderByDescending(item => item.UpdatedAt).Include(item => item.Contacts).ToListAsync(token);
        return Results.Ok(items.Select(item => new
        {
            item.Id, item.FacilityKey, item.Name, item.Address, item.CareType,
            item.ContactStatus, item.LatestNote, item.FollowUpOn, item.Version, item.UpdatedAt,
            Contacts = item.Contacts.OrderByDescending(contact => contact.OccurredAt)
                .Select(contact => new { contact.Id, contact.Status, contact.Note, contact.FollowUpOn, contact.OccurredAt })
        }));
    }

    private static async Task<IResult> Save(SaveInput input, ClaimsPrincipal user, CaseDatabase db, CancellationToken token)
    {
        var name = input.Name?.Trim();
        if (input.FacilityKey is not { Length: > 0 and <= 80 }
            || !input.FacilityKey.All(character => char.IsAsciiLetterOrDigit(character) || character is '-' or '_')
            || name is not { Length: > 0 and <= 250 }
            || input.Address is { Length: > 400 } || input.CareType is { Length: > 120 })
            return Results.Problem("This facility cannot be saved.", statusCode: 400);

        var owner = user.AccountId();
        var item = new SavedFacility
        {
            OwnerId = owner,
            FacilityKey = input.FacilityKey,
            Name = name,
            Address = input.Address?.Trim() ?? "",
            CareType = input.CareType?.Trim() ?? ""
        };
        db.SavedFacilities.Add(item);
        try
        {
            await db.SaveChangesAsync(token);
        }
        catch (DbUpdateException error) when (UniqueConstraint.IsViolation(error, "IX_SavedFacilities_OwnerId_FacilityKey"))
        {
            // Repeated saves retain the contact status and history of the existing entry.
        }
        return Results.NoContent();
    }

    private static async Task<IResult> UpdateContact(Guid id, ContactInput input, ClaimsPrincipal user,
        CaseDatabase db, CancellationToken token)
    {
        var note = input.Note?.Trim() ?? "";
        var item = await FindOwned(id, user, db, token);
        if (item is null)
            return Missing();
        if (item.Version != input.Version)
            return Results.Problem("This entry changed. Reload your list and try again.", statusCode: 409);
        if (!CaseEndpoints.ValidContactUpdate(input.Status, note, requireReplyNote: item.ContactStatus != input.Status))
            return CaseEndpoints.InvalidContactUpdate();

        var followUp = input.IncludesFollowUpOn ? input.FollowUpOn : item.FollowUpOn;
        if (item.ContactStatus == input.Status && note.Length == 0 && followUp == item.FollowUpOn)
            return Results.NoContent();

        item.ContactStatus = input.Status!;
        item.FollowUpOn = followUp;
        if (note.Length > 0)
            item.LatestNote = note;
        item.UpdatedAt = DateTime.UtcNow;
        item.Version++;
        db.SavedContacts.Add(new SavedContact
        {
            SavedFacilityId = item.Id, Status = item.ContactStatus, FollowUpOn = followUp,
            Note = note.Length == 0 ? null : note
        });
        await db.SaveChangesAsync(token);
        return Results.NoContent();
    }

    private static async Task<IResult> Remove(Guid id, ClaimsPrincipal user, CaseDatabase db, CancellationToken token)
    {
        var item = await FindOwned(id, user, db, token);
        if (item is null)
            return Missing();
        db.SavedFacilities.Remove(item);
        await db.SaveChangesAsync(token);
        return Results.NoContent();
    }

    private static Task<SavedFacility?> FindOwned(Guid id, ClaimsPrincipal user, CaseDatabase db, CancellationToken token)
    {
        var owner = user.AccountId();
        return db.SavedFacilities.SingleOrDefaultAsync(item => item.Id == id && item.OwnerId == owner, token);
    }

    private static IResult Missing() => Results.Problem("Saved facility not found.", statusCode: 404);

    private sealed record SaveInput(string? FacilityKey, string? Name, string? Address, string? CareType);
    private sealed record ContactInput(string? Status, string? Note, int Version)
    {
        private DateOnly? followUpOn;

        public DateOnly? FollowUpOn
        {
            get => followUpOn;
            init
            {
                followUpOn = value;
                IncludesFollowUpOn = true;
            }
        }

        public bool IncludesFollowUpOn { get; private set; }
    }
}
