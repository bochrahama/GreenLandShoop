using EcommerceBackend.DTOs;
using EcommerceBackend.Data;
using EcommerceBackend.Entities;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using Microsoft.AspNetCore.Components.Forms;
namespace EcommerceBackend.Services

{
    public class OrderService : IOrderService
    {
        private readonly AppDbContext _context;
        public OrderService(AppDbContext context)
        {
            _context = context;
        }
        public async Task<OrderDto> CheckoutAsync(string userId, CheckoutDto checkoutDto)
        {
            var cart = await _context.Carts
                .Include(c => c.Items)
                .ThenInclude(ci => ci.Product)
                .FirstOrDefaultAsync(c => c.UserId == userId);
            if (cart == null || !cart.Items.Any())
            {
                throw new InvalidOperationException("Cart is empty or does not exist.");
            }
            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var oder = new Order
                {
                    UserId = userId,
                    ShippingAddress = checkoutDto.ShippingAddress,
                    Status = OrderStatus.Pending,
                };

                 decimal totalAmount = 0;
                foreach (var item in cart.Items)
                {
                    var product = item.Product!;
                    if (product.ProductQuantity < item.Quantity)
                    {
                        throw new InvalidOperationException("Insufficient stock for product.");
                    }
                    product.ProductQuantity -= item.Quantity;
                    var orderItem = new OrderItem
                    {
                        ProductId = product.ProductId,
                        Quantity = item.Quantity,
                        UnitPrice = product.ProductPrice
                    };
                    oder.Items.Add(orderItem);
                    totalAmount += orderItem.TotalPrice;
                }
                _context.Orders.Add(oder);
                _context.RemoveRange(cart.Items);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return MapToDto(oder);
             }
            catch (DbUpdateConcurrencyException)
            {
                await transaction.RollbackAsync();

                throw new InvalidOperationException(
                    "Stock changed while processing your order. Please try again."
                );
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }
        //Get all orders for a user
        //it works by querying the database for all orders associated with the specified user ID, including their related order items.
        //The retrieved orders are then mapped to OrderDto objects and returned as an IEnumerable<OrderDto>.
        public async Task<IEnumerable<OrderDto>> GetOrderForUserAsync(string userId)
        {
            var orders = await _context.Orders
                .Include(o => o.Items)
                .ThenInclude(oi => oi.Product)
                .Where(o => o.UserId == userId)
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();
            return orders.Select(MapToDto);
        }
        //it works by querying the databasefor a specific order associated
        //with the specified user ID and order ID, including its related order items.
        public async Task<OrderDto?> GetOrderByIdAsync(string userId, Guid orderId)
        {
           var order = await _context.Orders
                .Include(o => o.Items)
                .ThenInclude(oi => oi.Product)
                .FirstOrDefaultAsync(o => o.UserId == userId && o.Id == orderId);
          return order != null ? MapToDto(order) : null;
        }
        
        public async Task<bool> UpdateStatusAsync(Guid orderId, OrderStatus newStatus)
        {
            var order = await _context.Orders
                .Include(o => o.Items)
                .ThenInclude(oi => oi.Product)
                .FirstOrDefaultAsync(o => o.Id == orderId);
            if (order is null) return false;
            if (order.Status == newStatus) return true;
            if (order.Status == OrderStatus.Cancelled)
                throw new InvalidOperationException("A cancelled order cannot be changed.");

            if (newStatus == OrderStatus.Cancelled)
            {
                foreach (var item in order.Items)
                {
                    if (item.Product is not null)
                        item.Product.ProductQuantity = (item.Product.ProductQuantity ?? 0m) + item.Quantity;
                }
            }
            order.Status = newStatus;
            await _context.SaveChangesAsync();
            return true;
        }

       
        private static OrderDto MapToDto(Order order)
        => new OrderDto
        {
            OrderId = order.Id,
            OrderDate = order.CreatedAt.DateTime,
            Status = order.Status.ToString(),
            ShippingAddress = order.ShippingAddress,
            TotalAmount = order.Items.Sum(i => i.UnitPrice * i.Quantity)
                   .ToString("0.00", System.Globalization.CultureInfo.InvariantCulture),
            Items = order.Items.Select(oi => new OrderItemDto
            {
                ProductId = oi.ProductId,
                ProductName = oi.Product?.ProductName ?? "(removed product)",
                Quantity = oi.Quantity,
                UnitPrice = oi.UnitPrice
            }).ToList(),
            
        };
        public async Task<IEnumerable<AdminOrderDto>> GetAllOrdersAsync()
        {
            var orders = await _context.Orders
                .AsNoTracking()               
                .Include(o => o.AppUser)     
                .Include(o => o.Items)
                    .ThenInclude(i => i.Product)
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();

            return orders.Select(o => new AdminOrderDto
            {
                OrderId = o.Id,
                OrderDate = o.CreatedAt.UtcDateTime,
                Status = o.Status.ToString(),
                ShippingAddress = o.ShippingAddress,
                TotalAmount = o.TotalAmount.ToString("0.00", CultureInfo.InvariantCulture),
                CustomerName = o.AppUser?.FullName ?? string.Empty,
                CustomerEmail = o.AppUser?.Email ?? string.Empty,
                Items = o.Items.Select(i => new OrderItemDto
                {
                    ProductId = i.ProductId,
                    ProductName = i.Product?.ProductName ?? "(removed product)",
                    Quantity = i.Quantity,
                    UnitPrice = i.UnitPrice
                }).ToList()
            }).ToList();
        }
    }
}
