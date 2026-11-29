# Walkthrough: the bug every unit test missed

Ten minutes with the .NET example. You need the .NET 10 SDK and Node 18+.

## 1. Run it: all green

```bash
cd examples/dotnet-blazor
node ../../runner/bin/cli.mjs run
```

```
✓ Build (Release) · 2.9s
✓ Access matrix: inventory 8 passed · 0.9s
✓ Unit tests 25 passed · cov 90.8/92.1 · 1.2s
✓ Access matrix: every persona × every page 5 passed · 3.1s

All good: 4 passed in 8.1s
```

(The first run downloads Chromium for Playwright.)

Green, but look at the matrix itself, in `tests/Bookshop.E2E/Access/AccessMatrix.cs`:

```csharp
public static readonly IReadOnlyDictionary<(Persona Persona, string Visit), (Outcome Actual, string Why)> KnownGaps =
    new Dictionary<(Persona, string), (Outcome, string)>
    {
        [(Persona.CustomerB, "ana's order")] = (Outcome.Opens, "Order page checks sign-in, not ownership (planted bug, see docs/walkthrough.md)"),
        [(Persona.CustomerA, "ben's order")] = (Outcome.Opens, "Same bug, seen from the other customer"),
    };
```

Two known gaps: Ben can open Ana's order, and Ana can open Ben's. The spec says they should get "not found".

## 2. See it in the app

```bash
dotnet run --project src/Bookshop.Web
```

Open http://localhost:5180, sign in as `ben` (password `bookshop-demo`), and go to http://localhost:5180/orders/1001. That is Ana's order, with her books and her total.

## 3. Why the unit tests did not catch it

`src/Bookshop.Core/OrderAccess.cs` has the rule, and it is right:

```csharp
public static bool CanView(User? user, Order order) =>
    user is not null && (user.Role is Role.Staff or Role.Admin || user.UserName == order.Customer);
```

`tests/Bookshop.Core.Tests/OrderAccessTests.cs` proves it: `CanView_OtherCustomer_IsRefused` passes. But `src/Bookshop.Web/Components/Pages/OrderDetail.razor` only has `@attribute [Authorize]` ("signed in") and never calls `CanView`. The rule is tested; its *use* is not. That is the gap the matrix closes.

## 4. Take the known gaps away: the matrix fails

Delete both `KnownGaps` lines and run again:

```
✗ Access matrix: every persona × every page 3 passed, 2 failed · 3.2s  2 test(s) failed
```

```bash
cat .noqa/logs/matrix-e2e.log | grep -A2 "difference"
```

```
CustomerB: 1 difference(s) from the spec
  NEW    /orders/1001 (ana's order): expected NotFound, got Opens
CustomerA: 1 difference(s) from the spec
  NEW    /orders/1002 (ben's order): expected NotFound, got Opens
```

(Or open the dashboard with `node ../../runner/bin/cli.mjs`, click the failed suite, and press **Copy failed logs**.)

Put the two lines back. This is what `KnownGaps` is for: the bug is real, it is written down with its reason, and the run stays green while it is open.

## 5. Fix the page: the matrix tells you to clean up

In `OrderDetail.razor`, replace the `@code` block:

```razor
@code {
    [Parameter] public int Id { get; set; }
    [CascadingParameter] private Task<AuthenticationState> Auth { get; set; } = default!;
    private Order? order;

    protected override async Task OnParametersSetAsync()
    {
        var found = Store.FindOrder(Id);
        var user = Store.FindUser((await Auth).User.Identity?.Name ?? "");
        // Not yours = does not exist, for you.
        order = found is not null && OrderAccess.CanView(user, found) ? found : null;
    }
}
```

Run again:

```
CustomerB: 1 difference(s) from the spec
  FIXED  /orders/1001 (ana's order) now matches the spec (NotFound). Delete its line from KnownGaps.
CustomerA: 1 difference(s) from the spec
  FIXED  /orders/1002 (ben's order) now matches the spec (NotFound). Delete its line from KnownGaps.
```

A fixed gap fails the run on purpose: otherwise the list would fill up with entries nobody dares to delete. Delete both lines; everything is green, and now it means what it says.

## 6. Try breaking something else

- Remove `@attribute [Authorize(Roles = "Admin")]` from `AdminUsers.razor`. Four personas fail at once, each with `NEW /admin/users: expected …, got Opens`.
- Add a page, `@page "/reports"`, with no matrix entry. The inventory fails before any browser starts: *New page(s) with no audience. Ask who should see them.*
- In `Components/OpenOrdersPanel.razor`, replace `<AuthorizeView Roles="Staff,Admin">` with `@attribute [Authorize(Roles = "Staff,Admin")]` (and drop the closing tag). It looks just as protected. The inventory fails at once (*[Authorize] on component(s) without @page does nothing*), and the browser test shows the panel on the home page for Anonymous and both customers.
- Change `Audience` so Staff may open `/admin/users`, *without* changing the app. Now the matrix and the app disagree, and the run says so. Which one is right is a question for whoever owns the spec, not for whoever is making the build green.
