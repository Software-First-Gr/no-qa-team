# Lessons

Things we learned testing business apps with no QA team. Each one is built into the runner or the matrix.

**Test the build you ship.** Debug builds tend to collect shortcuts for convenience while developing, such as a sign-in that accepts any password. Every sign-in test passes against a build like that, and proves nothing. Build once, in Release, and run every suite against that build with `--no-build`. Bonus: it is faster than every test project building on its own.

**Write the spec from people, not from the code.** If the expected answer is read from the code under test, the test agrees with the code by construction. The access matrix is typed in from what the product owner said, and the tests compare.

**Report every difference at once.** A test that stops at the first failure turns one review into ten runs. Walk everything, collect, fail once with the full list. Patterns jump out: four roles failing on the same page is one missing attribute, not four bugs.

**Found a bug you cannot fix now? Pin it, do not hide it.** Mark the test as skipped with a reason (`[Fact(Skip = "Known bug: …")]`), or add a known gap, then decide with the people involved. Fix it, remove the pin. A failing test that everyone learns to ignore is worse than no test; a deleted one is worse still.

**A pin must fail when the bug is fixed.** Otherwise pins outlive their bugs and nobody can tell which are still true. The matrix fails on a fixed gap until you delete its line.

**Skipped is not failed, and failed is not skipped.** Docker not running is not a bug in your code: skip the suites that need it and say why. But in CI, where Docker *should* be there, run with `--strict` so a skip counts.

**A gate that stops measuring is no gate.** If the coverage report goes missing (a renamed assembly, a changed filter), the coverage gate fails instead of passing quietly. Same for a test filter that matches nothing: zero tests is a failure.

**A page that opens can still leak.** Checking who may open a page misses the staff panel on the page everyone may open. Give such parts their own audience and check them too. In Blazor, `[Authorize]` on a component without `@page` does nothing at all; the inventory refuses it.

**Not yours is "not found", not "denied".** "Denied" tells the visitor that order 1001 exists. "Not found" tells them nothing.

**Sign in through the front door.** Real form, real password, every run. Test-only login endpoints have a way of shipping.

**Make the failure easy to hand over.** The fastest fix starts with the full log tail in the right hands: a colleague, an issue, an AI assistant. The dashboard's *Copy failed logs* button exists for that.
