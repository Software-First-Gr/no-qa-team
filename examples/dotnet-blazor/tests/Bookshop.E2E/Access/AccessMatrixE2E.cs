using Bookshop.Core;
using Microsoft.Playwright;

namespace Bookshop.E2E.Access;

/// <summary>
/// One test per persona. Each signs in through the real form with the real
/// password, walks EVERY visit, and reports ALL mismatches at once, so one run
/// shows the whole picture instead of the first failure.
/// </summary>
[Trait("Category", "E2E")]
public class AccessMatrixE2E(BookshopApp app) : IClassFixture<BookshopApp>
{
    /// <summary>Pages that ARE the login/denied/error/not-found screens: opening them directly is "Opens".</summary>
    private static readonly HashSet<string> StatusPages = ["/login", "/denied", "/error", "/not-found"];

    public static TheoryData<Persona> Personas => new(Enum.GetValues<Persona>());

    [Theory]
    [MemberData(nameof(Personas))]
    public async Task EveryPage_MatchesTheSpec(Persona persona)
    {
        await using var context = await app.Browser.NewContextAsync();
        var page = await context.NewPageAsync();
        var scriptErrors = new List<string>();
        page.PageError += (_, e) => scriptErrors.Add(e);

        if (persona != Persona.Anonymous) await SignIn(page, AccessMatrix.Users[persona]);

        var problems = new List<string>();
        foreach (var visit in AccessMatrix.Visits(app.Store))
        {
            scriptErrors.Clear();
            var (actual, detail) = await Judge(page, visit, scriptErrors);
            var expected = AccessMatrix.Expected(persona, visit);
            var said = $"{visit}: expected {expected}, got {actual}{(detail is null ? "" : $" ({detail})")}";

            if (AccessMatrix.KnownGaps.TryGetValue((persona, visit.Label), out var gap))
            {
                if (actual == expected) problems.Add($"FIXED  {visit} now matches the spec ({actual}). Delete its line from KnownGaps.");
                else if (actual != gap.Actual) problems.Add($"CHANGED {said}; the known gap said {gap.Actual}");
            }
            else if (actual != expected)
            {
                problems.Add($"NEW    {said}");
            }

            if (actual == Outcome.Opens) await CheckSections(page, persona, visit, problems);
        }

        Assert.True(problems.Count == 0, $"{persona}: {problems.Count} difference(s) from the spec\n  " + string.Join("\n  ", problems));
    }

    private async Task SignIn(IPage page, User user)
    {
        await page.GotoAsync(app.BaseUrl + "/login");
        await page.FillAsync("#username", user.UserName);
        await page.FillAsync("#password", Seed.DemoPassword);
        // Start waiting before the click, so a fast redirect cannot slip past the wait.
        var leftLogin = page.WaitForURLAsync(url => new Uri(url).AbsolutePath != "/login", new() { Timeout = 15_000, WaitUntil = WaitUntilState.Commit });
        await page.ClickAsync("main button[type=submit]");
        try { await leftLogin; }
        catch (TimeoutException) { }
        new Uri(page.Url).AbsolutePath.ShouldNotBe("/login", $"Sign-in as {user.UserName} failed");
    }

    /// <summary>On a page that opened: is every section there for its audience, and absent for everyone else?</summary>
    private static async Task CheckSections(IPage page, Persona persona, Visit visit, List<string> problems)
    {
        foreach (var section in AccessMatrix.Sections.Where(s => s.Route == visit.Route))
        {
            var visible = await page.Locator($"[data-e2e-section='{section.Id}']").CountAsync() > 0;
            var expected = section.Audience.Contains(persona);
            var said = $"{visit} section '{section.Id}': {(visible ? "visible" : "hidden")}, spec says {(expected ? "visible" : "hidden")} (audience: {string.Join(", ", section.Audience)})";

            if (AccessMatrix.KnownSectionGaps.ContainsKey((persona, section.Id)))
            {
                if (visible == expected) problems.Add($"FIXED  {visit} section '{section.Id}' now matches the spec. Delete its line from KnownSectionGaps.");
            }
            else if (visible != expected)
            {
                problems.Add($"NEW    {said}");
            }
        }
    }

    private async Task<(Outcome, string?)> Judge(IPage page, Visit visit, List<string> scriptErrors)
    {
        var response = await page.GotoAsync(app.BaseUrl + visit.Url);
        var status = response?.Status ?? 0;
        var path = new Uri(page.Url).AbsolutePath;
        var isStatusPage = StatusPages.Contains(visit.Url) && path == visit.Url;

        if (status >= 500) return (Outcome.Broken, $"HTTP {status}");
        if (scriptErrors.Count > 0) return (Outcome.Broken, $"script error: {scriptErrors[0]}");
        if (!isStatusPage && await page.Locator(".e2e-error").CountAsync() > 0) return (Outcome.Broken, "error banner");
        if (isStatusPage) return (Outcome.Opens, null);
        if (path == "/login") return (Outcome.ToLogin, null);
        if (path == "/denied") return (Outcome.Denied, null);
        if (status == 404 || await page.Locator(".e2e-not-found").CountAsync() > 0) return (Outcome.NotFound, null);
        if (path != visit.Url) return (Outcome.Broken, $"redirected to {path}");
        return (Outcome.Opens, null);
    }
}
