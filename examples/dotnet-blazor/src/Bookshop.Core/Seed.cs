namespace Bookshop.Core;

/// <summary>
/// The demo shop. Every user's password is <see cref="DemoPassword"/>.
/// Tests read ids from here instead of hard-coding them.
/// </summary>
public static class Seed
{
    public const string DemoPassword = "bookshop-demo";

    public static readonly User Ana = new("ana", "Ana (customer)", Role.Customer);
    public static readonly User Ben = new("ben", "Ben (customer)", Role.Customer);
    public static readonly User Sam = new("sam", "Sam (staff)", Role.Staff);
    public static readonly User Ada = new("ada", "Ada (admin)", Role.Admin);

    public const int AnasOrder = 1001;
    public const int BensOrder = 1002;
    public const int FirstBook = 1;

    public static Store Create()
    {
        var store = new Store();
        foreach (var u in new[] { Ana, Ben, Sam, Ada }) store.AddUser(u, DemoPassword);

        Book[] books =
        [
            new(1, "The Pragmatic Tester", "R. Lane", 32.00m),
            new(2, "Matrices for Mortals", "K. Ito", 24.50m),
            new(3, "Release, Not Debug", "M. Okafor", 18.00m),
            new(4, "Who May See This?", "J. Varga", 41.00m),
        ];
        foreach (var b in books) store.AddBook(b);

        store.AddOrder(new Order(AnasOrder, Ana.UserName, [Line(books[0], 1), Line(books[3], 1)], new DateOnly(2026, 11, 2)));
        store.AddOrder(new Order(BensOrder, Ben.UserName, [Line(books[2], 2)], new DateOnly(2026, 11, 9)));
        return store;
    }

    private static OrderLine Line(Book b, int qty) => new(b.Id, b.Title, qty, b.Price);
}
