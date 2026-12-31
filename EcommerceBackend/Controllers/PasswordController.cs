using System.Net;
using System.Net.Mail;
using System.Text;
using EcommerceBackend.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Caching.Memory;

namespace EcommerceBackend.Controllers;

public record ForgotDto(string Email);
public record ResetDto(string Email, string Token, string Password);

[ApiController]
[Route("api/password")]
public class PasswordController(
    UserManager<AppUser> users,
    IConfiguration config,
    IMemoryCache cache,
    ILogger<PasswordController> logger) : ControllerBase
{
    [HttpPost("forgot")]
    public async Task<IActionResult> Forgot(ForgotDto dto)
    {
        // Same answer whether the account exists or not.
        var answer = Ok(new { message = "If this email has an account, a link was sent." });

        var key = "reset:" + dto.Email.Trim().ToLowerInvariant();

        var count = cache.GetOrCreate(key, entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(1);
            return new int[1];     
        })!;

        if (Interlocked.Increment(ref count[0]) > 3) return answer;

        var user = await users.FindByEmailAsync(dto.Email.Trim());
        if (user is null) return answer;

        var token = await users.GeneratePasswordResetTokenAsync(user);
        var code = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
        var link = $"{config["App:BaseUrl"]}/reset-password.html#email={Uri.EscapeDataString(user.Email!)}&token={code}";

        try
        {
            using var smtp = new SmtpClient("smtp.gmail.com", 587)
            {
                EnableSsl = true,
                Credentials = new NetworkCredential(config["Smtp:User"], config["Smtp:Password"])
            };
            using var mail = new MailMessage(config["Smtp:User"]!, user.Email!,
                "Reset your GreenLand password",
                $"Open this link to choose a new password:\n{link}\n\nIf you did not ask for this, ignore this email.");
            await smtp.SendMailAsync(mail);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Reset email was not sent");
        }

        return answer;
    }

    [HttpPost("reset")]
    public async Task<IActionResult> Reset(ResetDto dto)
    {
        var user = await users.FindByEmailAsync(dto.Email);
        if (user is null) return BadRequest("The link is not valid.");

        string token;
        try { token = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(dto.Token)); }
        catch (FormatException) { return BadRequest("The link is not valid."); }

        var result = await users.ResetPasswordAsync(user, token, dto.Password);
        return result.Succeeded
            ? NoContent()
            : BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));
    }
}
