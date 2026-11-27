namespace Bookshop.Core;

/// <summary>Who may see and handle an order. One place, unit-tested.</summary>
public static class OrderAccess
{
    /// <summary>Staff and admins see every order; a customer sees only their own.</summary>
    public static bool CanView(User? user, Order order) =>
        user is not null && (user.Role is Role.Staff or Role.Admin || user.UserName == order.Customer);

    /// <summary>Staff and admins ship orders that are still placed.</summary>
    public static bool CanShip(User? user, Order order) =>
        user?.Role is Role.Staff or Role.Admin && order.Status == OrderStatus.Placed;
}
