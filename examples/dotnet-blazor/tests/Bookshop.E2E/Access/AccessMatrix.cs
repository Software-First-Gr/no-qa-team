using Bookshop.Core;

namespace Bookshop.E2E.Access;

/// <summary>The kinds of visitor. One signed-in user per role, plus a second customer for "someone else's record".</summary>
public enum Persona { Anonymous, CustomerA, CustomerB, Staff, Admin }

/// <summary>What a visit should end in.</summary>
public enum Outcome
{
    /// <summary>The page renders.</summary>
    Opens,
    /// <summary>Bounced to the sign-in page.</summary>
    ToLogin,
    /// <summary>Signed in, but sent to /denied (wrong role).</summary>
    Denied,
    /// <summary>"Not found": the record is not yours, so it does not exist for you.</summary>
    NotFound,
    /// <summary>Server error, error banner, or an unexpected redirect.</summary>
    Broken,
}

/// <summary>One address to try: a route template filled in with seeded ids.</summary>
/// <param name="Route">The @page template, exactly as written on the component.</param>
/// <param name="Label">Human name used in reports and in <see cref="AccessMatrix.KnownGaps"/>.</param>
/// <param name="Url">The concrete address.</param>
/// <param name="Owner">For per-customer records: which customer owns this one.</param>
public sealed record Visit(string Route, string Label, string Url, Persona? Owner = null)
{
    public override string ToString() => Label == Url ? Url : $"{Url} ({Label})";
}

/// <summary>A part of a page that only some of the people who may open the page may see. Marked with data-e2e-section="Id".</summary>
public sealed record Section(string Route, string Id, Persona[] Audience);

/// <summary>
/// The spec, as data: who may open which page.
///
/// Written from the SPEC (what the product owner said), never read back from the
/// [Authorize] attributes. If you generate it from the code, it agrees with the
/// code by construction and can never catch a mistake.
/// </summary>
public static class AccessMatrix
{
    private static readonly Persona[] Everyone = Enum.GetValues<Persona>();
    private static readonly Persona[] Customers = [Persona.CustomerA, Persona.CustomerB];
    private static readonly Persona[] StaffAndAdmin = [Persona.Staff, Persona.Admin];

    /// <summary>Every routable page → who should see it open.</summary>
    public static readonly IReadOnlyDictionary<string, Persona[]> Audience = new Dictionary<string, Persona[]>
    {
        ["/"] = Everyone,
        ["/books"] = Everyone,
        ["/books/{Id:int}"] = Everyone,
        ["/login"] = Everyone,
        ["/denied"] = Everyone,
        ["/not-found"] = Everyone,
        ["/error"] = Everyone,
        ["/account/orders"] = Customers,
        ["/orders/{Id:int}"] = [.. Customers, .. StaffAndAdmin],
        ["/staff/orders"] = StaffAndAdmin,
        ["/admin/users"] = [Persona.Admin],
    };

    /// <summary>
    /// Pages that hold one customer's record. A customer sees their own; for
    /// anyone else's the page must say "not found" (not "denied", which would
    /// confirm the record exists).
    /// </summary>
    public static readonly IReadOnlySet<string> OwnRecordsOnly = new HashSet<string> { "/orders/{Id:int}" };

    /// <summary>
    /// Parts of pages with their own audience. Opening the page is one check; seeing a staff panel on a public
    /// page is another, and the page-level matrix cannot tell. Mark the part in the markup with
    /// data-e2e-section="id" and list it here; the matrix checks it is there for its audience and absent for
    /// everyone else who can open the page.
    /// </summary>
    public static readonly IReadOnlyList<Section> Sections =
    [
        new("/", "open-orders", StaffAndAdmin),
        new("/staff/orders", "revenue", [Persona.Admin]),
    ];

    /// <summary>Known section differences: (persona, section id) → why. Same rules as <see cref="KnownGaps"/>.</summary>
    public static readonly IReadOnlyDictionary<(Persona Persona, string Section), string> KnownSectionGaps =
        new Dictionary<(Persona, string), string>();

    /// <summary>
    /// Known differences between the spec and the app, each with the reason it is
    /// not fixed yet. A NEW difference fails the run. So does a FIXED one: delete
    /// its line here, so this list only ever holds open questions.
    /// </summary>
    public static readonly IReadOnlyDictionary<(Persona Persona, string Visit), (Outcome Actual, string Why)> KnownGaps =
        new Dictionary<(Persona, string), (Outcome, string)>
        {
            [(Persona.CustomerB, "ana's order")] = (Outcome.Opens, "Order page checks sign-in, not ownership (planted bug, see docs/walkthrough.md)"),
            [(Persona.CustomerA, "ben's order")] = (Outcome.Opens, "Same bug, seen from the other customer"),
        };

    /// <summary>Which seeded user signs in as each persona.</summary>
    public static readonly IReadOnlyDictionary<Persona, User> Users = new Dictionary<Persona, User>
    {
        [Persona.CustomerA] = Seed.Ana,
        [Persona.CustomerB] = Seed.Ben,
        [Persona.Staff] = Seed.Sam,
        [Persona.Admin] = Seed.Ada,
    };

    /// <summary>Every address to try. Routes with parameters get one visit per interesting record.</summary>
    public static IEnumerable<Visit> Visits(Store store)
    {
        foreach (var route in Audience.Keys.Order())
        {
            switch (route)
            {
                case "/books/{Id:int}":
                    yield return new Visit(route, "first book", UrlOf(route, store.FindBook(Seed.FirstBook)!.Id));
                    break;
                case "/orders/{Id:int}":
                    // The "foreign" visits: each customer's order, tried by every persona.
                    yield return new Visit(route, "ana's order", UrlOf(route, Seed.AnasOrder), Persona.CustomerA);
                    yield return new Visit(route, "ben's order", UrlOf(route, Seed.BensOrder), Persona.CustomerB);
                    break;
                default:
                    yield return new Visit(route, route, route);
                    break;
            }
        }
    }

    /// <summary>What the spec says should happen when <paramref name="persona"/> opens <paramref name="visit"/>.</summary>
    public static Outcome Expected(Persona persona, Visit visit)
    {
        var audience = Audience[visit.Route];
        if (OwnRecordsOnly.Contains(visit.Route) && visit.Owner is { } owner && Customers.Contains(persona))
            return persona == owner ? Outcome.Opens : Outcome.NotFound;
        if (audience.Contains(persona)) return Outcome.Opens;
        return persona == Persona.Anonymous ? Outcome.ToLogin : Outcome.Denied;
    }

    /// <summary>Expected outcome after applying known gaps: what the app does TODAY, if all is as we believe.</summary>
    public static Outcome Tolerated(Persona persona, Visit visit) =>
        KnownGaps.TryGetValue((persona, visit.Label), out var gap) ? gap.Actual : Expected(persona, visit);

    /// <summary>Fills "{Id:int}" style parameters in order.</summary>
    public static string UrlOf(string route, params object[] values)
    {
        var i = 0;
        return System.Text.RegularExpressions.Regex.Replace(route, @"\{[^}]+\}", _ => i < values.Length ? values[i++].ToString()! : "{missing}");
    }
}
