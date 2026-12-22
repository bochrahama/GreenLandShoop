using EcommerceBackend.DTOs;
using EcommerceBackend.Entities;
namespace EcommerceBackend.Services
{
    public interface IOrderService
    {
        //Checkount method crea
        Task<OrderDto> CheckoutAsync(string userId, CheckoutDto checkoutDto);
        Task<IEnumerable<OrderDto>> GetOrderForUserAsync(string userId);
        Task<OrderDto?> GetOrderByIdAsync(string userId, Guid orderId);
        Task<IEnumerable<AdminOrderDto>> GetAllOrdersAsync();// Admin method to get all orders
        Task<bool> UpdateStatusAsync(Guid orderId, OrderStatus newStatus);
    }
}
