namespace Carelinked.Cases;

internal static class ContactUpdate
{
    internal static bool IsValid(string? status, string note, bool requireReplyNote = true) =>
        status is ("to_contact" or "awaiting_reply" or "replied") && note.Length <= 500
            && (!requireReplyNote || status != "replied" || note.Length > 0);

    internal static IResult Invalid() =>
        Results.Problem("Choose a contact status and enter a reply summary when marking a facility as replied. Notes may be up to 500 characters.", statusCode: 400);
}
