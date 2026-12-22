using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using EcommerceBackend.Data;
using System.Globalization;
using Microsoft.AspNetCore.Identity;
using EcommerceBackend.Entities;
using EcommerceBackend.DTOs;
using EcommerceBackend.Services;
namespace EcommerceBackend.Controllers;
// أضيفي: using EcommerceBackend.Services;
[ApiController]
[Route("api/admin/orders")]
[Authorize(Roles = "Admin")]
public class AdminOrdersController : ControllerBase
{
    private readonly IOrderService _orderService;

    public AdminOrdersController(IOrderService orderService)
        => _orderService = orderService;

    [HttpGet]
    public async Task<IActionResult> GetAll()
        => Ok(await _orderService.GetAllOrdersAsync());

    [HttpPut("{id:guid}/status")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] UpdateOrderStatusDto dto)
    {
        if (!Enum.TryParse<OrderStatus>(dto.Status, true, out var newStatus)
            || !Enum.IsDefined(newStatus))
            return BadRequest("Invalid status value.");

        try
        {
            var found = await _orderService.UpdateStatusAsync(id, newStatus);
            return found ? NoContent() : NotFound();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }
}