using System.Text.RegularExpressions;
using Bookshop.Core;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Components;
using Xunit.Abstractions;

namespace Bookshop.E2E.Access;

/// <summary>
/// Fast checks that the matrix itself is complete and honest. No browser.
/// These keep the matrix from rotting as pages come and go.
/// </summary>
[Trait("Category", "Inventory")]
public class AccessMatrixInventoryTests(ITestOutputHelper output)
{
    private readonly List<Visit> _visits = AccessMatrix.Visits(Seed.Create()).ToList();

    [Fact]
    public void EveryPage_HasAnAudience()
    {
        var missing = RouteInventory.All.Except(AccessMatrix.Audience.Keys).ToList();
        missing.ShouldBeEmpty($"New page(s) with no audience. Ask who should see them, then add them to AccessMatrix.Audience: {string.Join(", ", missing)}");
    }

    [Fact]
    public void Audience_HasNoStalePages()
    {
        var stale = AccessMatrix.Audience.Keys.Except(RouteInventory.All).ToList();
        stale.ShouldBeEmpty($"Audience lists page(s) the app no longer has: {string.Join(", ", stale)}");
    }

    [Fact]
    public void EveryPage_HasAtLeastOneVisit()
    {
        var unvisited = AccessMatrix.Audience.Keys.Except(_visits.Select(v => v.Route)).ToList();
        unvisited.ShouldBeEmpty($"No visit for: {string.Join(", ", unvisited)}. Add a case to AccessMatrix.Visits.");
    }

    [Fact]
    public void EveryVisit_HasAConcreteAddress()
    {
        foreach (var v in _visits)
        {
            v.Url.ShouldStartWith("/");
            v.Url.ShouldNotContain("{", customMessage: $"{v.Label} still has an unfilled route parameter");
        }
        _visits.Select(v => v.Label).ShouldBeUnique("Visit labels are the keys of KnownGaps, so they must be unique");
    }

    [Fact]
    public void EverySignedInPersona_HasAPageOnlySignedInUsersSee()
    {
        var personas = Enum.GetValues<Persona>().Where(p => p != Persona.Anonymous);
        foreach (var p in personas)
        {
            AccessMatrix.Audience.Values
                .Any(a => a.Contains(p) && !a.Contains(Persona.Anonymous))
                .ShouldBeTrue($"{p} is never needed: drop it, or give it the pages it exists for");
            AccessMatrix.Users.ShouldContainKey(p);
        }
    }

    [Fact]
    public void OwnRecordPages_HaveAVisitPerOwner()
    {
        foreach (var route in AccessMatrix.OwnRecordsOnly)
        {
            AccessMatrix.Audience.ShouldContainKey(route);
            var owners = _visits.Where(v => v.Route == route).Select(v => v.Owner).ToList();
            owners.ShouldContain(Persona.CustomerA);
            owners.ShouldContain(Persona.CustomerB);
        }
    }

    [Fact]
    public void KnownGaps_AreRealAndExplained()
    {
        foreach (var ((persona, label), (actual, why)) in AccessMatrix.KnownGaps)
        {
            var visit = _visits.SingleOrDefault(v => v.Label == label);
            visit.ShouldNotBeNull($"Known gap for \"{label}\", but no visit has that label");
            actual.ShouldNotBe(AccessMatrix.Expected(persona, visit), $"Known gap ({persona}, {label}) matches the spec, so it is not a gap: delete it");
            why.Trim().Length.ShouldBeGreaterThan(10, $"Known gap ({persona}, {label}) needs a real reason");
        }
    }

    /// <summary>
    /// [Authorize] is only checked on pages the router reaches. On any other component it compiles, looks like a
    /// check, and does nothing: put that component on an open page and everyone sees it.
    /// </summary>
    [Fact]
    public void AuthorizeAttribute_IsOnlyOnPages()
    {
        var ignored = typeof(Program).Assembly.GetTypes()
            .Where(t => typeof(IComponent).IsAssignableFrom(t) && !t.IsAbstract)
            .Where(t => t.IsDefined(typeof(AuthorizeAttribute), inherit: true) && !t.IsDefined(typeof(RouteAttribute), inherit: false))
            .Select(t => t.Name)
            .ToList();

        ignored.ShouldBeEmpty(
            $"[Authorize] on component(s) without @page does nothing, so they show to everyone: {string.Join(", ", ignored)}. " +
            "Wrap their content in <AuthorizeView> instead, and add it to AccessMatrix.Sections.");
    }

    [Fact]
    public void Sections_AreOnPagesTheirAudienceCanOpen()
    {
        foreach (var section in AccessMatrix.Sections)
        {
            AccessMatrix.Audience.ShouldContainKey(section.Route, $"Section '{section.Id}' is on {section.Route}, which has no audience");
            section.Audience.Except(AccessMatrix.Audience[section.Route]).ShouldBeEmpty(
                $"Section '{section.Id}' lists people who cannot open {section.Route}, so they can never see it");
        }
        AccessMatrix.Sections.Select(s => s.Id).ShouldBeUnique();
    }

    /// <summary>Every data-e2e-section in the markup is in the spec, and every section in the spec is in the markup.</summary>
    [Fact]
    public void MarkedSections_MatchTheSpec()
    {
        var src = Path.Combine(SolutionDirectory(), "src");
        var marked = Directory.EnumerateFiles(src, "*.razor", SearchOption.AllDirectories)
            .SelectMany(f => Regex.Matches(File.ReadAllText(f), "data-e2e-section=\"([^\"]+)\"").Select(m => m.Groups[1].Value))
            .ToHashSet();
        var spec = AccessMatrix.Sections.Select(s => s.Id).ToHashSet();

        marked.Except(spec).ShouldBeEmpty("Marked section(s) with no audience. Ask who should see them, then add them to AccessMatrix.Sections");
        spec.Except(marked).ShouldBeEmpty("AccessMatrix.Sections lists section(s) no page marks any more");
    }

    [Fact]
    public void KnownSectionGaps_AreRealAndExplained()
    {
        foreach (var ((_, id), why) in AccessMatrix.KnownSectionGaps)
        {
            AccessMatrix.Sections.ShouldContain(s => s.Id == id, $"Known section gap for '{id}', but no such section");
            why.Trim().Length.ShouldBeGreaterThan(10);
        }
    }

    private static string SolutionDirectory()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !dir.EnumerateFiles("*.slnx").Any()) dir = dir.Parent;
        return dir?.FullName ?? throw new InvalidOperationException("No .slnx above " + AppContext.BaseDirectory);
    }

    [Fact]
    public void Matrix_PrintsAsTable()
    {
        var personas = Enum.GetValues<Persona>();
        output.WriteLine($"{"visit",-28}" + string.Concat(personas.Select(p => $"{p,-11}")));
        foreach (var v in _visits)
        {
            output.WriteLine($"{v.Label,-28}" + string.Concat(personas.Select(p =>
            {
                var e = AccessMatrix.Expected(p, v).ToString();
                return AccessMatrix.KnownGaps.ContainsKey((p, v.Label)) ? $"{e + "*",-11}" : $"{e,-11}";
            })));
        }
        output.WriteLine("* = known gap");
    }
}
