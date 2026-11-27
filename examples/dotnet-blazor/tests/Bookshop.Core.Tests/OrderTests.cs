using Bookshop.Core;

namespace Bookshop.Core.Tests;

public class OrderTests
{
    private static Order OrderOf(params decimal[] prices) =>
        new(1, "ana", prices.Select((p, i) => new OrderLine(i, $"Book {i}", 1, p)), new DateOnly(2026, 1, 1));

    [Fact]
    public void Total_UnderThreshold_HasNoDiscount()
    {
        var order = OrderOf(20m, 29.99m);
        order.Discount.ShouldBe(0m);
        order.Total.ShouldBe(49.99m);
    }

    [Fact]
    public void Total_AtThreshold_TakesTenPercentOff()
    {
        var order = OrderOf(25m, 25m);
        order.Discount.ShouldBe(5m);
        order.Total.ShouldBe(45m);
    }

    [Fact]
    public void Total_MultipliesQuantity()
    {
        var order = new Order(1, "ana", [new OrderLine(1, "A", 3, 10m)], new DateOnly(2026, 1, 1));
        order.Subtotal.ShouldBe(30m);
    }

    [Fact]
    public void Constructor_NoLines_Throws() =>
        Should.Throw<ArgumentException>(() => new Order(1, "ana", [], new DateOnly(2026, 1, 1)));

    [Fact]
    public void Constructor_ZeroQuantity_Throws() =>
        Should.Throw<ArgumentException>(() => new Order(1, "ana", [new OrderLine(1, "A", 0, 10m)], new DateOnly(2026, 1, 1)));

    [Fact]
    public void Ship_Placed_BecomesShipped()
    {
        var order = OrderOf(10m);
        order.Ship();
        order.Status.ShouldBe(OrderStatus.Shipped);
    }

    [Fact]
    public void Ship_Twice_Throws()
    {
        var order = OrderOf(10m);
        order.Ship();
        Should.Throw<InvalidOperationException>(order.Ship);
    }

    [Fact]
    public void Cancel_Shipped_Throws()
    {
        var order = OrderOf(10m);
        order.Ship();
        Should.Throw<InvalidOperationException>(order.Cancel);
    }

    [Fact]
    public void Cancel_Placed_BecomesCancelled()
    {
        var order = OrderOf(10m);
        order.Cancel();
        order.Status.ShouldBe(OrderStatus.Cancelled);
    }
}
