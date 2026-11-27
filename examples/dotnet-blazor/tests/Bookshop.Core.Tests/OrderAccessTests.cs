using Bookshop.Core;

namespace Bookshop.Core.Tests;

/// <summary>
/// These all pass, and the order page still leaks other customers' orders,
/// because the page never calls CanView. Unit tests prove the rule; only the
/// access matrix proves the rule is used. See docs/walkthrough.md.
/// </summary>
public class OrderAccessTests
{
    private readonly Store _store = Seed.Create();
    private Order AnasOrder => _store.FindOrder(Seed.AnasOrder)!;

    [Fact]
    public void CanView_Owner_IsAllowed() => OrderAccess.CanView(Seed.Ana, AnasOrder).ShouldBeTrue();

    [Fact]
    public void CanView_OtherCustomer_IsRefused() => OrderAccess.CanView(Seed.Ben, AnasOrder).ShouldBeFalse();

    [Theory]
    [InlineData(Role.Staff)]
    [InlineData(Role.Admin)]
    public void CanView_StaffAndAdmin_SeeEveryOrder(Role role) =>
        OrderAccess.CanView(new User("x", "X", role), AnasOrder).ShouldBeTrue();

    [Fact]
    public void CanView_Anonymous_IsRefused() => OrderAccess.CanView(null, AnasOrder).ShouldBeFalse();

    [Fact]
    public void CanShip_Staff_PlacedOrder_IsAllowed() => OrderAccess.CanShip(Seed.Sam, AnasOrder).ShouldBeTrue();

    [Fact]
    public void CanShip_Customer_IsRefused() => OrderAccess.CanShip(Seed.Ana, AnasOrder).ShouldBeFalse();

    [Fact]
    public void CanShip_ShippedOrder_IsRefused()
    {
        var order = AnasOrder;
        order.Ship();
        OrderAccess.CanShip(Seed.Ada, order).ShouldBeFalse();
    }
}
