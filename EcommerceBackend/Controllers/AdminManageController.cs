using EcommerceBackend.Data;
using EcommerceBackend.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EcommerceBackend.Controllers;

public record EditProductDto(string Name, decimal Price, int Stock);

[ApiController]
[Route("api/admin/manage")]
[Authorize(Roles = "Admin")]
public class AdminManageController(AppDbContext db, IWebHostEnvironment env) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll() => Ok(await db.Products
        .AsNoTracking()
        .OrderBy(p => p.ProductName)
        .Select(p => new
        {
            id = p.ProductId,
            name = p.ProductName,
            price = p.ProductPrice,
            stock = p.ProductQuantity,
            images = p.ProductImages
                .OrderByDescending(i => i.IsPrimary)
                .Select(i => new { i.Id, i.Url })
                .ToList()
        })
        .ToListAsync());

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Edit(int id, EditProductDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name) || dto.Price < 0 || dto.Stock < 0)
            return BadRequest("Check the name, price and stock.");

        var product = await db.Products.FindAsync(id);
        if (product is null) return NotFound();

        product.ProductName = dto.Name.Trim();
        product.ProductPrice = dto.Price;
        product.ProductQuantity = dto.Stock;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:int}/images")]
    public async Task<IActionResult> AddImages(int id, List<IFormFile> files)
    {
        if (await db.Products.FindAsync(id) is null) return NotFound();

        string[] allowed = [".jpg", ".jpeg", ".png", ".webp"];
        if (files.Count == 0 || files.Any(f => f.Length > 2_000_000 ||
                !allowed.Contains(Path.GetExtension(f.FileName).ToLowerInvariant())))
            return BadRequest("Use jpg, png or webp, under 2 MB each.");

        var folder = Path.Combine(env.ContentRootPath, "wwwroot", "images", "products");
        Directory.CreateDirectory(folder);
        // the newly uploaded picture becomes the main one
        var oldImages = await db.ProductImages.Where(i => i.ProductId == id).ToListAsync();
        foreach (var o in oldImages) o.IsPrimary = false;
        var hasPrimary = false;

        foreach (var file in files)
        {
            var name = $"{Guid.NewGuid()}{Path.GetExtension(file.FileName).ToLowerInvariant()}";
            await using (var stream = System.IO.File.Create(Path.Combine(folder, name)))
                await file.CopyToAsync(stream);

            db.ProductImages.Add(new ProductImage
            {
                ProductId = id,
                Url = $"/images/products/{name}",
                IsPrimary = !hasPrimary
            });
            hasPrimary = true;
        }

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("images/{imageId:guid}/primary")]
    public async Task<IActionResult> SetPrimary(Guid imageId)
    {
        var image = await db.ProductImages.FindAsync(imageId);
        if (image is null) return NotFound();

        var all = await db.ProductImages.Where(i => i.ProductId == image.ProductId).ToListAsync();
        foreach (var i in all) i.IsPrimary = i.Id == imageId;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("images/{imageId:guid}")]
    public async Task<IActionResult> DeleteImage(Guid imageId)
    {
        var image = await db.ProductImages.FindAsync(imageId);
        if (image is null) return NotFound();

        db.ProductImages.Remove(image);
        if (image.IsPrimary)
        {
            var next = await db.ProductImages
                .FirstOrDefaultAsync(i => i.ProductId == image.ProductId && i.Id != imageId);
            if (next is not null) next.IsPrimary = true;
        }
        await db.SaveChangesAsync();
        return NoContent();
    }
}
