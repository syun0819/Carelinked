using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualBasic.FileIO;

namespace Carelinked.Cases;

public sealed record SearchArea(int Id, string Suburb, string State, string Postcode, double Latitude, double Longitude)
{
    public string Label => $"{Suburb}, {State} {Postcode}";
}

public sealed record FacilityProfile(Facility Facility, string Address, string Provider, string OrganisationType,
    int? ResidentialPlaces, decimal? GovernmentFunding);

public sealed class FacilityCatalog
{
    public int DefaultAreaId { get; }
    public string[] CareTypes { get; }
    public IReadOnlyDictionary<int, SearchArea> Areas { get; }
    public IReadOnlyDictionary<Guid, FacilityProfile> Profiles { get; }

    public FacilityCatalog(string directory)
    {
        Areas = ReadRows(Path.Combine(directory, "location_geo.csv"))
            .Where(row => HasCoordinates(row, out _, out _))
            .Select(row => new SearchArea(
                int.Parse(row["id"], CultureInfo.InvariantCulture), row["suburb"], row["state"],
                row["postcode"].PadLeft(4, '0'), ParseCoordinate(row["latitude"]), ParseCoordinate(row["longitude"])))
            .ToDictionary(area => area.Id);
        DefaultAreaId = Areas.Values.Single(area =>
            area is { Suburb: "Box Hill", State: "VIC", Postcode: "3128" }).Id;

        Profiles = ReadRows(Path.Combine(directory, "aged_care_services.csv"))
            .Where(row => HasCoordinates(row, out _, out _))
            .Select(row => new FacilityProfile(new Facility
            {
                Id = Guid.Parse(row["id"]),
                Name = row["service_name"],
                Suburb = row["physical_suburb"],
                State = row["physical_state"],
                Postcode = row["physical_post_code"],
                CareType = row["care_type"],
                Latitude = ParseCoordinate(row["latitude"]),
                Longitude = ParseCoordinate(row["longitude"])
            }, row["physical_address"], row["provider_name"], row["organisation_type"],
                int.TryParse(row["residential_places"], CultureInfo.InvariantCulture, out var places) ? places : null,
                decimal.TryParse(row["australian_government_funding_2024_25"], CultureInfo.InvariantCulture, out var funding) ? funding : null))
            .ToDictionary(profile => profile.Facility.Id);
        CareTypes = Profiles.Values.Select(profile => profile.Facility.CareType).Where(type => type.Length > 0)
            .Distinct().Order().ToArray();
    }

    public async Task InitializeAsync(CaseDatabase db)
    {
        if (!await db.Facilities.AnyAsync())
        {
            db.Facilities.AddRange(Profiles.Values.Select(profile => profile.Facility));
            await db.SaveChangesAsync();
        }
    }

    public static double DistanceKm(SearchArea area, Facility facility)
    {
        const double radians = Math.PI / 180;
        var latitude = Math.Sin((facility.Latitude - area.Latitude) * radians / 2);
        var longitude = Math.Sin((facility.Longitude - area.Longitude) * radians / 2);
        var a = latitude * latitude + Math.Cos(area.Latitude * radians)
            * Math.Cos(facility.Latitude * radians) * longitude * longitude;
        return 12742 * Math.Asin(Math.Sqrt(Math.Clamp(a, 0, 1)));
    }

    private static double ParseCoordinate(string value) => double.Parse(value, CultureInfo.InvariantCulture);

    private static bool HasCoordinates(Dictionary<string, string> row, out double latitude, out double longitude)
    {
        var latitudeValid = double.TryParse(row["latitude"], CultureInfo.InvariantCulture, out latitude);
        var longitudeValid = double.TryParse(row["longitude"], CultureInfo.InvariantCulture, out longitude);
        return latitudeValid && longitudeValid && latitude is >= -90 and <= 90 && longitude is >= -180 and <= 180
            && (latitude != 0 || longitude != 0);
    }

    private static IEnumerable<Dictionary<string, string>> ReadRows(string path)
    {
        using var parser = new TextFieldParser(path);
        parser.SetDelimiters(",");
        var headers = parser.ReadFields() ?? throw new InvalidDataException($"Missing CSV header in {path}.");
        while (!parser.EndOfData)
        {
            var values = parser.ReadFields() ?? [];
            if (values.Length != headers.Length)
                throw new InvalidDataException($"Invalid CSV row in {path}.");
            yield return headers.Zip(values).ToDictionary(field => field.First, field => field.Second);
        }
    }
}
