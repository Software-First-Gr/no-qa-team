using Bookshop.Core;

namespace Bookshop.Core.Tests;

public class StoreTests
{
    private readonly Store _store = Seed.Create();

    [Fact]
    public void SignIn_RightPassword_ReturnsUser() => _store.SignIn("ana", Seed.DemoPassword).ShouldBe(Seed.Ana);

    [Fact]
    public void SignIn_IgnoresUserNameCase() => _store.SignIn("ANA", Seed.DemoPassword).ShouldBe(Seed.Ana);

    [Theory]
    [InlineData("ana", "wrong")]
    [InlineData("ana", "")]
    [InlineData("nobody", "bookshop-demo")]
    public void SignIn_Wrong_ReturnsNull(string user, string password) => _store.SignIn(user, password).ShouldBeNull();

    [Fact]
    public void OrdersOf_ReturnsOnlyThatCustomersOrders() =>
        _store.OrdersOf("ben").Select(o => o.Id).ShouldBe([Seed.BensOrder]);

    [Fact]
    public void Find_Missing_ReturnsNull()
    {
        _store.FindBook(999).ShouldBeNull();
        _store.FindOrder(999).ShouldBeNull();
        _store.FindUser("nobody").ShouldBeNull();
    }

    [Fact]
    public void FindUser_Known_ReturnsUser() => _store.FindUser("sam").ShouldBe(Seed.Sam);
}
