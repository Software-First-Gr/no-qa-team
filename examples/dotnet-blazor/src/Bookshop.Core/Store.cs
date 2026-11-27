using System.Security.Cryptography;
using System.Text;

namespace Bookshop.Core;

/// <summary>
/// An in-memory shop with fixed seed data, so tests can name records by id.
/// A real app would use a database; the access matrix does not care.
/// </summary>
public sealed class Store
{
    private readonly Dictionary<string, (User User, byte[] Hash)> _users = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<Book> _books = [];
    private readonly List<Order> _orders = [];

    public IReadOnlyList<Book> Books => _books;
    public IReadOnlyList<Order> Orders => _orders;
    public IEnumerable<User> Users => _users.Values.Select(u => u.User);

    public void AddUser(User user, string password) => _users[user.UserName] = (user, Hash(user.UserName, password));
    public void AddBook(Book book) => _books.Add(book);
    public void AddOrder(Order order) => _orders.Add(order);

    public Book? FindBook(int id) => _books.FirstOrDefault(b => b.Id == id);
    public Order? FindOrder(int id) => _orders.FirstOrDefault(o => o.Id == id);
    public User? FindUser(string userName) => _users.TryGetValue(userName, out var u) ? u.User : null;
    public IEnumerable<Order> OrdersOf(string userName) => _orders.Where(o => o.Customer.Equals(userName, StringComparison.OrdinalIgnoreCase));

    /// <summary>The signed-in user, or null when the name or password is wrong.</summary>
    public User? SignIn(string userName, string password)
    {
        if (!_users.TryGetValue(userName ?? "", out var u)) return null;
        return CryptographicOperations.FixedTimeEquals(u.Hash, Hash(u.User.UserName, password ?? "")) ? u.User : null;
    }

    private static byte[] Hash(string userName, string password) =>
        SHA256.HashData(Encoding.UTF8.GetBytes($"{userName.ToLowerInvariant()}\n{password}"));
}
