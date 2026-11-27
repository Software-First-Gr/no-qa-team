namespace Bookshop.Core;

public enum Role { Customer, Staff, Admin }

public sealed record User(string UserName, string DisplayName, Role Role);

public sealed record Book(int Id, string Title, string Author, decimal Price);

public sealed record OrderLine(int BookId, string Title, int Quantity, decimal UnitPrice)
{
    public decimal Total => Quantity * UnitPrice;
}

public enum OrderStatus { Placed, Shipped, Cancelled }

public sealed class Order
{
    /// <summary>Orders of this size or more get <see cref="DiscountRate"/> off.</summary>
    public const decimal DiscountThreshold = 50m;
    public const decimal DiscountRate = 0.10m;

    public Order(int id, string customer, IEnumerable<OrderLine> lines, DateOnly placedOn)
    {
        var list = lines.ToList();
        if (list.Count == 0) throw new ArgumentException("An order needs at least one line.", nameof(lines));
        if (list.Any(l => l.Quantity <= 0)) throw new ArgumentException("Quantities must be positive.", nameof(lines));
        Id = id;
        Customer = customer;
        Lines = list;
        PlacedOn = placedOn;
    }

    public int Id { get; }
    public string Customer { get; }
    public IReadOnlyList<OrderLine> Lines { get; }
    public DateOnly PlacedOn { get; }
    public OrderStatus Status { get; private set; } = OrderStatus.Placed;

    public decimal Subtotal => Lines.Sum(l => l.Total);
    public decimal Discount => Subtotal >= DiscountThreshold ? Math.Round(Subtotal * DiscountRate, 2) : 0m;
    public decimal Total => Subtotal - Discount;

    public void Ship()
    {
        if (Status != OrderStatus.Placed) throw new InvalidOperationException($"Only placed orders can ship; this one is {Status}.");
        Status = OrderStatus.Shipped;
    }

    public void Cancel()
    {
        if (Status != OrderStatus.Placed) throw new InvalidOperationException($"Only placed orders can be cancelled; this one is {Status}.");
        Status = OrderStatus.Cancelled;
    }
}
